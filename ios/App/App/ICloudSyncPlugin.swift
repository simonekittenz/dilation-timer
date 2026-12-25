import Capacitor
import CloudKit
import Foundation

/// Keeps one small file per phone in the app's iCloud container, so the person's history and schedule can follow them
/// between their own phones (see docs/sync.md). The app only lists and writes the files; what is in them is the web app's
/// business. Nothing is sent anywhere else: iCloud Drive carries the files between the person's own devices.
///
/// Apple's rules for iCloud documents are followed: every read and write goes through a file coordinator, the other phones'
/// files are found with a metadata query (a file from another phone is not in the folder until iCloud has told us about it)
/// and downloaded before they are read, and a version conflict is settled by keeping the version iCloud picked and removing
/// the others, so no old versions pile up in the person's iCloud storage.
///
/// The files live in the data scope of the container (not in a "Documents" folder), so they stay out of the Files app.
@objc(ICloudSyncPlugin)
public class ICloudSyncPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ICloudSyncPlugin"
    public let jsName = "ICloudSync"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "problem", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "list", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listRecords", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "writeRecord", returnType: CAPPluginReturnPromise)
    ]

    private let queue = DispatchQueue(label: "com.simonekittenz.dilationtimer.icloud", qos: .utility)
    private let prefix = "dilation-timer-sync-"
    private let suffix = ".json"
    /// How long to wait for iCloud to say what files there are, and to hand over the ones that are not here yet.
    private let gatherSeconds = 10.0
    private let readSeconds = 20.0
    /// Only touched on the main thread.
    private var query: NSMetadataQuery?

    // CloudKit JS can't open Drive documents. The private database holds the same per-device
    // JSON as an asset so long histories aren't subject to the record's inline size limit.
    @objc func listRecords(_ call: CAPPluginCall) {
        Task {
            do {
                let db = CKContainer.default().privateCloudDatabase
                let query = CKQuery(recordType: "TimerSync", predicate: NSPredicate(value: true))
                var page = try await db.records(matching: query)
                var files: [String] = []
                while true {
                    for (_, result) in page.matchResults {
                        let record = try result.get()
                        guard let asset = record["payload"] as? CKAsset, let url = asset.fileURL else {
                            return call.reject("Missing iCloud data")
                        }
                        files.append(try String(contentsOf: url, encoding: .utf8))
                    }
                    guard let cursor = page.queryCursor else { break }
                    page = try await db.records(continuingMatchFrom: cursor)
                }
                call.resolve(["files": files])
            } catch {
                call.reject("Could not read private iCloud records")
            }
        }
    }

    @objc func writeRecord(_ call: CAPPluginCall) {
        guard let id = call.getString("deviceId"), let text = call.getString("text"),
              id.range(of: "^[A-Za-z0-9-]{1,64}$", options: .regularExpression) != nil else {
            return call.reject("Invalid iCloud record")
        }
        Task {
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            defer { try? FileManager.default.removeItem(at: url) }
            do {
                try text.write(to: url, atomically: true, encoding: .utf8)
                let record = CKRecord(recordType: "TimerSync", recordID: CKRecord.ID(recordName: id))
                record["payload"] = CKAsset(fileURL: url)
                let db = CKContainer.default().privateCloudDatabase
                let result = try await db.modifyRecords(saving: [record], deleting: [], savePolicy: .allKeys, atomically: false)
                guard let saved = result.saveResults[record.recordID] else { return call.reject("Missing save result") }
                _ = try saved.get()
                call.resolve()
            } catch {
                call.reject("Could not save private iCloud record")
            }
        }
    }

    /// The folder for the files, or nil when iCloud cannot be used. Asking for the container can block for a moment, so
    /// this is never called on the main thread.
    private func folder() -> URL? {
        guard FileManager.default.ubiquityIdentityToken != nil,
              let container = FileManager.default.url(forUbiquityContainerIdentifier: nil) else { return nil }
        let dir = container.appendingPathComponent("Sync", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    /// What is in the way of syncing, in words for the person, or an empty text when nothing is.
    @objc func problem(_ call: CAPPluginCall) {
        queue.async {
            if FileManager.default.ubiquityIdentityToken == nil {
                return call.resolve(["problem": "Sign in to iCloud in your iPhone's Settings first ♡"])
            }
            if self.folder() == nil {
                return call.resolve([
                    "problem": "Turn on iCloud Drive for Dilation timer in your iPhone's Settings (Apple Account → iCloud) first ♡"
                ])
            }
            call.resolve(["problem": ""])
        }
    }

    /// The text of every file there is, this phone's own included. A file that cannot be had in time is left out; the next
    /// round gets it.
    @objc func list(_ call: CAPPluginCall) {
        queue.async {
            guard self.folder() != nil else { return call.reject("iCloud is not available", "NO_ICLOUD") }
            DispatchQueue.main.async {
                self.gather { urls in
                    self.queue.async {
                        call.resolve(["files": self.read(urls)])
                    }
                }
            }
        }
    }

    /// Writes (or replaces) this phone's own file.
    @objc func write(_ call: CAPPluginCall) {
        guard let id = call.getString("deviceId"), let text = call.getString("text"),
              id.range(of: "^[A-Za-z0-9-]{1,64}$", options: .regularExpression) != nil,
              let data = text.data(using: .utf8) else {
            return call.reject("That file can't be written")
        }
        queue.async {
            guard let dir = self.folder() else { return call.reject("iCloud is not available", "NO_ICLOUD") }
            let url = dir.appendingPathComponent("\(self.prefix)\(id)\(self.suffix)")
            var coordination: NSError?
            var failure: Error?
            NSFileCoordinator().coordinate(writingItemAt: url, options: .forReplacing, error: &coordination) { target in
                do {
                    try data.write(to: target, options: .atomic)
                } catch {
                    failure = error
                }
            }
            self.settle(url)
            if let problem = coordination ?? failure {
                call.reject("Couldn't write to iCloud", nil, problem)
            } else {
                call.resolve()
            }
        }
    }

    /// Finds the sync files, the ones from other phones included, with a metadata query (the only sure way to learn about
    /// files that iCloud has not downloaded yet). Calls `done` on the main thread, at the latest after `gatherSeconds`.
    private func gather(done: @escaping ([URL]) -> Void) {
        let found = NSMetadataQuery()
        found.searchScopes = [NSMetadataQueryUbiquitousDataScope]
        found.predicate = NSPredicate(format: "%K BEGINSWITH %@", NSMetadataItemFSNameKey, prefix)
        var finished = false
        var observer: NSObjectProtocol?
        let finish = { [weak self] in
            guard !finished else { return }
            finished = true
            found.disableUpdates()
            let urls = found.results.compactMap {
                ($0 as? NSMetadataItem)?.value(forAttribute: NSMetadataItemURLKey) as? URL
            }
            found.stop()
            if let observer = observer { NotificationCenter.default.removeObserver(observer) }
            self?.query = nil
            done(urls)
        }
        observer = NotificationCenter.default.addObserver(
            forName: .NSMetadataQueryDidFinishGathering, object: found, queue: .main
        ) { _ in finish() }
        query = found
        found.start()
        DispatchQueue.main.asyncAfter(deadline: .now() + gatherSeconds) { finish() }
    }

    private final class Texts {
        private let lock = NSLock()
        private var all: [String] = []
        func add(_ text: String) {
            lock.lock()
            all.append(text)
            lock.unlock()
        }
        var snapshot: [String] {
            lock.lock()
            defer { lock.unlock() }
            return all
        }
    }

    private func read(_ urls: [URL]) -> [String] {
        let texts = Texts()
        let group = DispatchGroup()
        for url in urls where url.lastPathComponent.hasSuffix(suffix) {
            group.enter()
            DispatchQueue.global(qos: .utility).async {
                defer { group.leave() }
                self.settle(url)
                try? FileManager.default.startDownloadingUbiquitousItem(at: url)
                var coordination: NSError?
                // a coordinated read waits for a file that is still being downloaded
                NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &coordination) { source in
                    if let text = try? String(contentsOf: source, encoding: .utf8) {
                        texts.add(text)
                    }
                }
            }
        }
        _ = group.wait(timeout: .now() + readSeconds)
        return texts.snapshot
    }

    /// Settles a version conflict (the same phone name on two phones, for instance after a restore from a backup): the
    /// version iCloud picked stays and the others are removed, so they do not keep using the person's iCloud storage.
    private func settle(_ url: URL) {
        guard let conflicts = NSFileVersion.unresolvedConflictVersionsOfItem(at: url), !conflicts.isEmpty else { return }
        for version in conflicts {
            version.isResolved = true
        }
        try? NSFileVersion.removeOtherVersionsOfItem(at: url)
    }
}
