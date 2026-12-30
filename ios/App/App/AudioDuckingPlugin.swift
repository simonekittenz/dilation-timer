import Capacitor
import AVFoundation
import UIKit

/// Plays the alarm sounds from files bundled with the web app and, while they play, makes other
/// apps' audio (Spotify, podcasts...) quieter instead of pausing it. When the alarm ends the other
/// audio comes back to full volume by itself.
///
/// The sound is played natively, not by the web view, because the web view manages its own audio
/// session and could undo the ducking.
///
/// Everything that touches the audio session or the player runs on one background queue
/// (`audioQueue`): activating the session can block for a moment, and doing that on the main thread
/// freezes the screen ("AVAudioSession Hang Risk"). Only the screen-lock setting needs the main thread.
@objc(AudioDuckingPlugin)
public class AudioDuckingPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AudioDuckingPlugin"
    public let jsName = "AudioDucking"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cue", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "loop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "keepAwake", returnType: CAPPluginReturnPromise)
    ]

    /// Owns `player` and `loopTimer`: only touch them from here.
    private let audioQueue = DispatchQueue(label: "com.simonekittenz.dilationtimer.audio")

    /// Goes up every time the alarm is stopped. A sound asked for before that is skipped, even if it was still
    /// waiting in line: the audio queue can be held up for a while by the phone handing over the audio session
    /// (for instance while music plays), and a tap on "I switched" must silence the alarm at once and for good.
    private let epochLock = NSLock()
    private var epoch = 0
    private func currentEpoch() -> Int {
        epochLock.lock()
        defer { epochLock.unlock() }
        return epoch
    }
    private func stopEverythingAskedSoFar() {
        epochLock.lock()
        epoch += 1
        epochLock.unlock()
    }
    private var player: AVAudioPlayer?
    /// The small cue sound, kept until it has played (a player that nothing holds on to stops at once).
    private var cuePlayer: AVAudioPlayer?
    private var loopTimer: DispatchSourceTimer?
    private lazy var finishObserver = FinishObserver { [weak self] in
        self?.audioQueue.async { [weak self] in self?.releaseAudioIfIdle() }
    }

    private struct Request {
        let url: URL
        let volume: Float
    }

    /// Plays a bundled sound once. Resolves as soon as it has started.
    @objc func play(_ call: CAPPluginCall) {
        guard let request = request(from: call) else { return }
        let asked = currentEpoch()
        audioQueue.async {
            guard asked == self.currentEpoch() else { return call.resolve() } // stopped in the meantime
            self.cancelLoop()
            do {
                try self.start(request, asked: asked)
                call.resolve()
            } catch {
                call.reject("Couldn't play the alarm sound", nil, error)
            }
        }
    }

    /// Plays a sound now and again every `intervalMs` until stop().
    @objc func loop(_ call: CAPPluginCall) {
        guard let request = request(from: call) else { return }
        let interval = max(0.5, Double(call.getInt("intervalMs") ?? 2500) / 1000.0)
        let asked = currentEpoch()
        audioQueue.async { [weak self] in
            guard let self = self else { return }
            guard asked == self.currentEpoch() else { return call.resolve() } // stopped in the meantime
            self.cancelLoop()
            do {
                try self.start(request, asked: asked)
                let timer = DispatchSource.makeTimerSource(queue: self.audioQueue)
                timer.schedule(deadline: .now() + interval, repeating: interval)
                timer.setEventHandler { [weak self] in
                    guard let self = self else { return }
                    guard asked == self.currentEpoch() else { return timer.cancel() } // stopped: no more repeats
                    _ = try? self.start(request, asked: asked)
                }
                timer.resume()
                self.loopTimer = timer
                call.resolve()
            } catch {
                call.reject("Couldn't play the alarm sound", nil, error)
            }
        }
    }

    /// Silences the sound at once, or with `fadeMs` turns it down to nothing first (the fanfare, when the finish button is pressed).
    @objc func stop(_ call: CAPPluginCall) {
        stopEverythingAskedSoFar() // at once, before this waits its turn on the audio queue
        let fade = Double(min(2000, max(0, call.getInt("fadeMs") ?? 0))) / 1000.0
        audioQueue.async {
            self.cancelLoop()
            guard fade > 0, let fading = self.player, fading.isPlaying else {
                self.player?.stop()
                self.player = nil
                self.releaseAudioIfIdle()
                return call.resolve()
            }
            fading.setVolume(0, fadeDuration: fade)
            self.audioQueue.asyncAfter(deadline: .now() + fade + 0.05) {
                fading.stop()
                if self.player === fading { self.player = nil }
                self.releaseAudioIfIdle() // does nothing if a newer sound has started since
            }
            call.resolve()
        }
    }

    /// Keeps the screen from locking itself while a session is running.
    @objc func keepAwake(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = on
            call.resolve()
        }
    }

    // MARK: - Helpers

    /// Checks the sound name (only simple names, so a bad value can't point at other files),
    /// finds the file, and rejects the call itself if something is wrong.
    ///
    /// With a sound pack (`pack` and `packSound`, also only simple names) the pack's file is played when the app has it.
    /// The pack files are not part of the open source project, so a build without them simply plays the app's own sound.
    private func request(from call: CAPPluginCall) -> Request? {
        let simple = "^[a-z0-9-]+$"
        guard let name = call.getString("sound"),
              name.range(of: simple, options: .regularExpression) != nil,
              let builtIn = Bundle.main.url(forResource: name, withExtension: "wav", subdirectory: "public/sounds")
        else {
            call.reject("Unknown alarm sound")
            return nil
        }
        var url = builtIn
        var volume = Float(min(1.0, max(0.0, call.getDouble("volume") ?? 1.0)))
        if let pack = call.getString("pack"), let packSound = call.getString("packSound"),
           pack.range(of: simple, options: .regularExpression) != nil,
           packSound.range(of: simple, options: .regularExpression) != nil,
           let inPack = Bundle.main.url(forResource: packSound, withExtension: "caf", subdirectory: "public/packs/\(pack)") {
            url = inPack
            // Match the roughly 2 dB reduction already rendered into the built-in fanfare.
            if name == "fanfare" { volume *= 0.8 }
        }
        return Request(url: url, volume: volume)
    }

    private func start(_ request: Request, asked: Int) throws {
        guard asked == currentEpoch() else { return }
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback, mode: .default, options: [.duckOthers])
        try session.setActive(true) // can take a while when other audio is playing
        guard asked == currentEpoch() else { // stopped while waiting for the session: hand it back, stay quiet
            try? session.setActive(false, options: [.notifyOthersOnDeactivation])
            return
        }

        let next = try AVAudioPlayer(contentsOf: request.url)
        next.volume = request.volume
        next.delegate = finishObserver
        next.prepareToPlay()
        player?.stop()
        player = next
        next.play()
    }

    /// Button sounds play through silent mode like Test sound, without lowering other apps' audio.
    @objc func cue(_ call: CAPPluginCall) {
        guard let request = request(from: call) else { return }
        audioQueue.async {
            do {
                try self.playCue(request)
                call.resolve()
            } catch {
                call.reject("Couldn't play the sound", nil, error)
            }
        }
    }

    /// Call it on `audioQueue`.
    private func playCue(_ request: Request) throws {
        let next = try AVAudioPlayer(contentsOf: request.url)
        next.volume = request.volume
        next.delegate = finishObserver
        let session = AVAudioSession.sharedInstance()
        // An alarm that is ringing keeps its own session until it finishes.
        if player?.isPlaying != true {
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
            try session.setActive(true)
        }
        guard next.prepareToPlay(), next.play() else {
            releaseAudioIfIdle()
            throw PlaybackError.cueFailed
        }
        cuePlayer = next
    }

    private enum PlaybackError: Error { case cueFailed }

    private func cancelLoop() {
        loopTimer?.cancel()
        loopTimer = nil
    }

    /// The swap alarm can finish while the “I switched” sound is playing. Restore music without cutting off the cue.
    private func releaseAudioIfIdle() {
        guard player?.isPlaying != true else { return }
        let session = AVAudioSession.sharedInstance()
        if cuePlayer?.isPlaying == true {
            try? session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        } else {
            try? session.setActive(false, options: [.notifyOthersOnDeactivation])
        }
    }
}

private final class FinishObserver: NSObject, AVAudioPlayerDelegate {
    private let onFinish: () -> Void

    init(onFinish: @escaping () -> Void) {
        self.onFinish = onFinish
    }

    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        onFinish()
    }
}
