import Capacitor
import UIKit

@objc(SaveCsvPlugin)
public class SaveCsvPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    public let identifier = "SaveCsvPlugin"
    public let jsName = "SaveCsv"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise)
    ]
    private var pending: CAPPluginCall?
    private var folder: URL?

    @objc func save(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let controller = self.bridge?.viewController, controller.presentedViewController == nil,
                  self.pending == nil, let name = call.getString("name"),
                  name == (name as NSString).lastPathComponent, name.hasSuffix(".csv"),
                  let text = call.getString("text") else {
                call.reject("Cannot open Files")
                return
            }
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            let file = folder.appendingPathComponent(name)
            do {
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
                try text.write(to: file, atomically: true, encoding: .utf8)
            } catch {
                try? FileManager.default.removeItem(at: folder)
                call.reject("Could not prepare CSV")
                return
            }
            self.pending = call
            self.folder = folder
            let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
            picker.delegate = self
            controller.present(picker, animated: true)
        }
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finish(saved: false)
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        finish(saved: !urls.isEmpty)
    }

    private func finish(saved: Bool) {
        if let folder { try? FileManager.default.removeItem(at: folder) }
        folder = nil
        pending?.resolve(["saved": saved])
        pending = nil
    }
}
