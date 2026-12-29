# The iPhone and Android apps

The apps are the same web app, wrapped with [Capacitor](https://capacitorjs.com). The web app is
bundled inside, so there is one codebase for web, iOS and Android. The native code is a handful of small
plugins. The first one plays the alarm sounds so that other apps' audio (Spotify...) is **ducked** (lowered
and restored) instead of paused (it also plays the small happy cue sounds, without ducking). The others are the
lock screen timer (`SessionNoticePlugin`: a Live Activity on iPhone, a notification on Android), the alerts that
ring like an alarm (`AlarmAlertsPlugin` and `AlarmChannels`, Android), help with battery limits (`DeviceHelpPlugin`,
Android), and the iPhone's `SessionWidget` extension that draws the Live Activity. The sections below say more about
each. The iPhone app is on the App Store; the Android app is distributed from the website and GitHub.

## Device checks

- **Android 8 (API 26) or newer**, with WebView 111 or newer. The APK and Play build use the same minimum.
  Update Android System WebView and Chrome on older phones. Stock emulator images often include an older engine.
  Capacitor's `android.minWebViewVersion` and `server.errorPath` load `static/compatibility.html` locally before
  starting the timer. The web entry also checks the APIs needed for saved schedules and session IDs.
- **iPhone, iOS 16.0 or newer**. Live Activities need 16.2. The widget is a separate target. Keep `vite.config.ts`
  in step with the oldest supported WebKit and Android engine. Transpilation doesn't provide missing browser APIs.
- **Before shipping**, run `npm run scenarios:check` (also runs in CI). This includes the unsupported browser path,
  320×568 and 568×320 layouts, and 150% text on representative screens. These are Chrome checks, not native emulation.
- On clean devices, use `npm run apk:debug` and `npm run ios:check`. Cover Android 8, 10, 12, 14 and 16, and the oldest
  available iOS 16 and current iOS. Record OS and engine versions. Check initial launch, setup, a short custom session,
  background alerts and reopening History. Check light/dark, landscape, large text and reduced motion. When the engine
  is too old, verify the help page rather than counting it as a working timer. Test a WebView update without uninstalling.
  Note unavailable runtimes and any checks still needed on hardware in the release report.

## What lives where

| Thing                        | Where                                                                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| The app (Svelte)             | `src/`                                                                                                                 |
| Alarm sound definitions      | `src/lib/sounds.ts` (notes, one source of truth)                                                                       |
| Alarm WAV files for the apps | `static/sounds/*.wav` (made by `npm run sounds:render`)                                                                |
| JS side of the native plugin | `src/lib/nativeAudio.ts` (+ `alarm.ts`)                                                                                |
| iOS plugin (Swift)           | `ios/App/App/AudioDuckingPlugin.swift`, registered in `MyViewController.swift`                                         |
| Android plugin (Java)        | `android/app/src/main/java/com/simonekittenz/dilationtimer/AudioDuckingPlugin.java`, registered in `MainActivity.java` |
| App id / name                | `capacitor.config.ts` (`com.simonekittenz.dilationtimer`)                                                              |
| Icon + launch screen art     | `assets/` (made by `npm run icons`)                                                                                    |

In a browser the alarm is played live with Web Audio. Inside an app it is played natively from the
WAV files. If the native plugin ever fails, the app falls back to Web Audio instead of going silent.

## Commands

```bash
npm run ios            # build for the app, copy into the iOS project, open Xcode
npm run android        # same for Android, opens Android Studio
npm run cap:sync       # build + copy into both projects without opening anything
npm run sounds:render  # re-make the WAV files after changing src/lib/sounds.ts (needs Chrome)
npm run icons          # re-make the app icons + launch screens from the bunny
```

Run `npm run ios` / `npm run android` again after **every** change to the web app: the apps carry
their own copy of it, and only `cap:sync` refreshes that copy.

## iPhone (your own phone, free)

You need a Mac, Xcode (free from the Mac App Store, big download), and a USB cable.

1. Open Xcode once so it finishes installing. Then **Xcode → Settings → Accounts → +** and sign in
   with your Apple ID.
2. `npm run ios`. Xcode opens the project.
3. Click **App** (blue icon, top of the left sidebar) → target **App** → **Signing & Capabilities**.
   Tick _Automatically manage signing_ and choose your **Team** (your name, "Personal Team").
   If it says the bundle identifier is not available, add something to the end of it
   (e.g. `com.simonekittenz.dilationtimer2`).
4. Plug in the iPhone, unlock it, tap **Trust**. On the phone turn on
   **Settings → Privacy & Security → Developer Mode** (it restarts the phone).
5. At the top of Xcode pick your iPhone and press **▶ Run**. The first build takes a few minutes.
6. First time only, on the phone: **Settings → General → VPN & Device Management** → your Apple ID →
   **Trust**. Then open the app.

With a free Apple ID the app **stops opening after 7 days**. Plug in and press ▶ again to renew it
(your data is kept). A paid developer account ($99/year) lasts a year and allows TestFlight; the steps for
that, and for the App Store, are in [`app-store.md`](app-store.md).

`npm run ios:check` builds the app for the iOS simulator without any account, which is the quickest way to
see that a change did not break it.

## Android: first-time setup notes

Things that tripped us up, so they don't again:

- **Install Android Studio properly.** Drag _Android Studio_ from the downloaded `.dmg` into
  _Applications_ **in Finder**, then eject the `.dmg`. Opening it from the disk image gives
  "The application cannot be started right from a DMG file". (The "Android Developers" app in
  `~/Applications/Chrome Apps` is only a Chrome shortcut to the website.)
- **The Android SDK is a separate download** that Android Studio's first-run setup installs. If you
  are asked to "Select SDKs" with just a path box, the SDK is missing: use
  **Android Studio → Settings → Languages & Frameworks → Android SDK** and install
  _Android 17 (API 37)_, or point it at `~/Library/Android/sdk` once it exists.
- **Use Java 21 for Gradle.** The project compiles for Java 21 and Gradle 9.8 (Capacitor 9's version). Newer
  Android Studios bundle a newer Java. In Android Studio:
  **Settings → Build, Execution, Deployment → Build Tools → Gradle → Gradle JDK**, pick a 21 (use
  _Download JDK…_ if none is listed). Android Studio 2026.1.4 or newer is needed for Capacitor 9.
- **Building without Android Studio** (needs a JDK 21 and the SDK at `~/Library/Android/sdk`):

  ```bash
  cd android
  JAVA_HOME=<path to a JDK 21> ./gradlew assembleDebug
  # the app is android/app/build/outputs/apk/debug/app-debug.apk
  ```

## Android (give it to a friend, free)

Send her the download link from the website (see "Offering the Android app on the website" below), or
the file itself from the newest [GitHub release](https://github.com/simonekittenz/dilation-timer/releases/latest)
(WhatsApp, Telegram, Drive, email, USB; AirDrop does not work). That file is the release-signed app that
`npm run apk` makes.

On her phone: tap the file. Android asks to allow _Install unknown apps_ for the app she opened it
from. Allow it, then **Install**. If Play Protect says it does not recognise the app, tap
**More details → Install anyway**.

To update her: she is told inside the app when a newer version is published ("New version
available"); she taps Download and installs over the old one, and her data stays. Any computer that
has the signing folder can make that build (see "Signing").

Building by hand in Android Studio (`npm run android`, then **Build → Build APK(s)**) gives a **debug**
build, which is only for testing: don't hand it to people.

## Testing Android without a phone

Android Studio's _Device Manager_ can create a virtual phone. From the command line, with the SDK
installed: `sdkmanager emulator "system-images;android-35;google_apis;arm64-v8a"`, create it with
`avdmanager create avd -n dilation-test -k "system-images;android-35;google_apis;arm64-v8a"`, boot it
with `emulator -avd dilation-test`, build the testing version with `npm run apk:debug`, then
`adb install -r android/app/build/outputs/signing/Dilation-timer-test.apk` (it installs over a release
build, no uninstall needed). `adb shell dumpsys audio`
shows whether the app holds audio focus ("may duck") while a sound plays.

## The alarm with the screen off

An app's own timers and sounds cannot be trusted once the screen is off: a real phone puts the web
page to sleep within seconds, and Android refuses the audio-focus request, so music is not ducked. So
the apps hand the job to the phone's alarm clock instead (`@capacitor/local-notifications`,
`src/lib/notifications.ts`, `src/lib/backgroundAlerts.ts`).

- When the app goes to the background, `planBackgroundAlerts` works out from the saved session what
  should happen (an alert at the exact end of the timer, then a reminder a minute apart, up to 8, once
  the switch window has passed; the last dilator gets a single "All done" alert). They are scheduled
  with `allowWhileIdle`, so they fire even in deep sleep.
- When the app comes back to the front they are all cancelled, and the app takes over again. While
  it is in the background its own sounds are silenced, so nothing rings twice.
- Android uses one notification channel per sound (`bg_ping`, `bg_nudge`, `bg_done`, copied into
  `res/raw` by `npm run sounds:render`), plus a silent channel for volume 0. Android fixes a channel's
  sound once it exists, so bump the `-v1` suffix in `notifications.ts` whenever a sound changes.
- Permissions: `POST_NOTIFICATIONS` is asked for the first time a session starts (or with "Turn on" in
  Settings, which also has "Send a test", fired 10 seconds later so the phone can be locked).
  `USE_EXACT_ALARM` is declared so timing is exact without a settings detour.
- A notification sound does not duck other audio the way the in-app alarm does; that is Android's
  normal behaviour for notifications.
- **Ring like an alarm (Android, on by default; Settings → Sound & alerts).** A notification sound follows
  the ringer switch, so on _vibrate_ the alerts only buzzed (reported by a tester with a Samsung phone). The
  alerts (timer ended, still waiting, all done; not the daily reminders) can instead use channels whose
  sound has the _alarm_ usage, which plays on the alarm volume like a clock. Two parts, both needed:
  1. `AlarmChannels.java` makes the channels when the app starts (`dt-switch-alarm-v1`, `dt-nudge-alarm-v1`,
     `dt-done-alarm-v1`), because the notifications plugin cannot set a sound's usage.
  2. **From Android 16 a notification may only keep the alarm usage when its category is "alarm"**
     (otherwise the system quietly turns the sound back into a normal notification sound: the log says
     `shouldNotificationSoundPlay false: muted stream:5`). The notifications plugin cannot set a category, so
     with the switch on these alerts are scheduled by our own `AlarmAlertsPlugin.java` (the phone's alarm clock,
     `setExactAndAllowWhileIdle`) and posted by `AlertReceiver.java` with `CATEGORY_ALARM`. If that plugin is
     missing or fails, `notifications.ts` falls back to the notifications plugin so an alert is never lost.
     Checked on the emulators with the ringer on vibrate: Android 15 (plain channel: no sound; alarm channel: an
     alarm-usage player; also on silent) and Android 16.1 (alert posted with category alarm, and a `USAGE_ALARM`
     player started one second after the timer ended). **Not checked on a Samsung phone** (it adds its own sound
     rules, and the alarm volume must be up). The volume setting 0 still means silent.

### The timer on the lock screen (Android)

While a session runs and you leave the app or lock the phone, the app also puts up one quiet **ongoing
notification** with the session's timer (`SessionNoticePlugin.java`, `src/lib/sessionNotice.ts`): the
dilator, "1 of 3", what comes next, and a clock that Android itself counts down. It makes no sound; the
alerts above still do that. It is taken down when the app comes back, and by itself (`setTimeoutAfter`) just
after the timer ends, which is when the "Time to switch" alert takes over. While paused or waiting to switch
it shows the time left, or counts up, and goes by itself after 3 hours at most. It has its own channel
(`dt-session-v1`, low importance) and id (40900, away from the alerts' 41000 and up).

It follows the iPhone's Live Activity: your bunny or kitty as the picture (six PNGs in `res/drawable-nodpi`,
drawn from `SessionMascot.swift`, a different face for waiting to switch and for all done), and when a
countdown ends the words change by themselves, to "Time to switch ♡ / Swap to ..." with the clock counting up
since then, or "All done! 🎉". The app cannot do that while it is away, so `SessionNoticePlugin` has the phone's
alarm clock wake `NoticeAfterReceiver` at that moment. (A progress bar was left out: Android's bar does not
move by itself, only the clock does, and the iPhone card has none now either.)

On **Android 16 and newer** it also asks to be promoted to a Live Update (`POST_PROMOTED_NOTIFICATIONS`,
`android.requestPromotedOngoing`): a chip in the status bar plus a card on the lock screen. On **Samsung**
(One UI 8 and newer) the same request is what puts it in the Now Bar, but Samsung only lets apps it has not
listed do that after turning on Settings → Developer options → _Live notifications for all apps_; on One UI 7 and
older third-party apps cannot use the Now Bar at all. Older Android versions just show the notification. A switch under Settings → Sound & alerts turns it off. Checked on the Android 15
emulator (it appears when the app is left, ticks, and hands over to the alert). On the Android 16.1 emulator the
system accepts it as a Live Update (`PROMOTED_ONGOING`): a card at the top of the shade and a chip in the status bar
("Swap!" once a timer has ended). **Not checked on a Samsung phone** (the Now Bar).

### The timer on the lock screen (iPhone)

On the iPhone the same idea is a **Live Activity**: the session's timer on the lock screen and in the
Dynamic Island (iPhone 14 Pro and newer), with the clock ticking by itself. iOS 16.2 and newer; older
iPhones simply don't get it. It is made of three parts:

- `ios/App/SessionWidget/`: a **widget extension** (its own target, bundle id
  `com.simonekittenz.dilationtimer.SessionWidget`) that draws the lock screen card and the Dynamic Island.
- `ios/App/Shared/SessionActivityAttributes.swift`: the data the app hands to it, compiled into both the app
  and the extension. Everything in it is an absolute time, so the phone can keep the clock running.
- `ios/App/App/SessionNoticePlugin.swift`: starts, updates and ends the activity. It has the same plugin name
  and methods as the Android one, so `src/lib/sessionNotice.ts` serves both.

iOS only lets an app **start** a Live Activity while it is in front, so unlike Android the app keeps it up to
date all through the session (every change goes through `Store.save()` -> `syncLiveNotice()`), and the phone
ticks the clock once the app is away. The app cannot change what it shows while it is asleep, so a countdown
carries the words for after it (`afterTitle`/`afterText`) and iOS swaps them in when the activity goes stale at
the timer's end ("Time to switch"). It stays up until the app is opened again, which takes it down; iOS also
ends one by itself after several hours at most. The "Time to switch" alert is still the local notification.

The card shows your friend, the bunny or the kitty you picked in Settings, on the lock screen and in the
Dynamic Island (`SessionMascot.swift` redraws `Mascot.svelte` with the same shapes and numbers, since the
extension can't use the web drawing). Its face follows the moment: happy while timing, wide eyes when it is time
to switch, stars at the very end. The three new fields (`mascot`, `mood`, `afterMood`) are optional, so a Live
Activity left on the lock screen by an older build still opens after an update.

The card is a deep rose with plain white writing (about 6:1), so it is readable over any wallpaper, light or
dark. The first version had pink on pale pink and the clock nearly vanished (feedback from a tester), and the
count-up clock stretched across the row and cut the title short. The Dynamic Island keeps the pink on black. The clock has a box of its own with a set width (92 points) and the words give way (they wrap onto a second line,
then shorten), because on a narrower phone such as an iPhone 12, long dilator names used to squeeze the clock out
completely (feedback from a tester; in 1.16 the words had layout priority and the clock a maximum width, which
still lost). Checked on the Mac with "Mister Fluffy Pants" names at 390, 375 and 340 points wide.

**Keep this card as it is.** 1.17 tried a roomier card (your friend and the words on top, a big clock under them
with `fixedSize`, and a system progress bar, `ProgressView(timerInterval:)`). On a real iPhone that card was
empty on the lock screen, and the Dynamic Island went black after unlocking (the widget most likely crashed while
drawing the card, which takes the island down with it). It could not be reproduced: the Mac preview cannot draw
`ProgressView`, and the simulator's lock screen cannot be driven from a script. So 1.18 went back to the card from
1.16. Do not change the lock screen card again without seeing it on a real iPhone first (TestFlight). The data
still carries `from`, when the countdown began, unused.

The extension needs its own App ID and profile. They are made on the first signed export by
`-allowProvisioningUpdates`, like the app's own. The Settings switch "Timer on the lock screen" turns it off,
and so can the person in iOS Settings. Checked in the simulator: the activity starts, the extension is
loaded and draws it without a crash. The lock screen and Dynamic Island have been seen on real iPhones, through
testers' screenshots (that is how the 1.17 problem above was found), and the simulator cannot show them.

Verified on an Android 15 virtual phone with the screen off and Doze forced on: the alert arrived within
2 seconds of the timer ending, the reminder followed, the right sound was on each channel, and opening
the app cleared them. This was first checked on an emulator; testers have used it on real Android phones and iPhones since (Samsung phones in particular, see below). Some makers (Samsung, Xiaomi,
Oppo) kill background apps harder than stock Android; if alerts are late there, turn off battery
optimisation for the app. The app now says so itself (feedback from a Samsung S25 Ultra and A17, where the
alarm didn't ring and alerts didn't arrive in the background): `DeviceHelpPlugin.java` reads the maker and
whether the system leaves the app out of its battery limits (`isIgnoringBatteryOptimizations`) and opens the
app's own page in the system settings (no special permission, and not `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`,
which Play restricts). `src/lib/deviceHelp.ts` has the steps in each maker's words (Samsung, Xiaomi/Redmi/Poco,
Oppo/Realme/OnePlus, Huawei/Honor, Vivo/iQOO). They show under Settings → Sound & alerts → Battery and
alerts, and as a one-time dismissible note on Today for those makers while the limits are still on. Samsung's
"Sleeping apps" list can't be read by an app, so that step stays a written hint.

On an iPhone there are no channels: a notification is **silent unless it names a sound file**. So every
alert and reminder also gets `sound: 'public/sounds/….wav'` (the app's own alarm WAVs, which sit inside
the app in its `public` folder; see `IOS_SOUNDS` in `notifications.ts`), and none when the alarm volume
is off. The phone's ringer switch and Focus modes still mute it, as for any notification.

### "I had to tap I switched five times" (iPhone, reported by a tester)

Not reproduced (a browser handles every tap, even with the processor slowed twenty times), so these are the
things that could cost taps while the alarm rings in overtime, and what was done about each:

- **Audio work on the app's main thread** (the thread that also hands taps to the web view). Until 1.13,
  `AudioDuckingPlugin` called `AVAudioSession.setActive` there on every alarm repeat, which can block for a
  while when other audio plays (Xcode's "AVAudioSession Hang Risk"). Moved to its own queue in 1.14.
- **A stop stuck in line.** On that queue, "stop" waited behind a repeat that was still waiting for the audio
  session, so the alarm kept ringing after the tap, and a repeat already queued could even start after it.
  Now `stop` counts first (`stopEverythingAskedSoFar`), and anything asked before that is skipped.
- **Heavy animation while the alarm is on:** the page background, the card's shadow and the button's filter and
  shadow all animated at once, each repainting a large area. Now only opacity and transform change (an overlay
  fades instead), so old iPhones do not have to repaint every frame. The overlays have `pointer-events: none`.

If it still happens, ask for the app version (bottom of Settings), the iPhone model, and whether music was playing.

### "I have to press +1 min twice" (Android, reported by a tester)

Reproduced on the Android emulator with real touches (`adb shell input tap`, 40 taps in a row on the switch
screen): about 1 tap in 4 got its touch events (down and up reached the page) but **no click**. Nothing was
wrong in the app's logic or its DOM. What mattered was **animation**: with every animation and transition off,
0 to 1 taps in 40 were lost, and even a plain page with one looping animation lost a few. Looping animations
(the mascot's sway, the "I switched" button breathing, the alarm button scaling) and the 0.9 second pop after
each tap (the clock scaling and the sparkle) kept the page producing frames, and a tap that lands in the middle
of that can lose its click.

What was done: the movers (mascot sway, wiggle and hop, the button's breathing) now repeat a few times and then
**rest**; what repeats for ever only changes opacity (a test checks this: `iosRelease.spec.ts`); the alarm
button no longer scales (its ring still pulses); the pop after a tap changes colour and glow only. Result in the
same test: 1 to 3 lost taps in 40 instead of 5 to 11, and the rest is noise on the emulator, which draws
everything in software. A real phone should do better. If a tester still loses taps, ask for the phone model and
Android version, and look for new looping animations before anything else.

**One exception, on purpose (December 2026):** on the swap screen two small dilators trade places so it is not mistaken for the
running timer (`trade-a` and `trade-b` in `Timer.svelte`). They move for about 5 seconds of every 10 and rest for the other 5, and
they start again (and restart) when the screen turns urgent or after "Chill out". The cause of the lost taps was never pinned down
(the mascot's ears also sat over the button then), so this was allowed. If testers lose taps on the swap screen again, this is the
first thing to switch off: set `animation: none` for `.trade .pill`.

## Signing

Android only lets an update replace an installed app if both were signed with the same key. The app is
signed with one release key. Everything lives in one folder **outside the project**:
`~/.dilation-timer-signing` (or wherever `DILATION_SIGNING_DIR` points):

| file                                      | what it is                                                   |
| ----------------------------------------- | ------------------------------------------------------------ |
| `release.keystore` + `password.txt`       | the release key and its password (alias `dilation-timer`)    |
| `upload.keystore` + `upload-password.txt` | the Google Play upload key and its password (alias `upload`) |

**Keep a copy of that whole folder somewhere safe and off this computer** (password manager file
storage, or an encrypted USB stick). If it is lost, nobody can update the app any more: everyone has to
uninstall (losing their data) and install again. It must never be committed (`.gitignore` and a test
guard against that) or shared. The release key's public fingerprint (SHA-256) is recorded in
`appRelease.json` as `signer`. The key's owner name is `CN=Dilation timer, O=simone`, and that is public:
it is readable in every APK.

How `npm run apk` signs: it builds the release app (`assembleRelease`), aligns it, then runs
`apksigner` with the release key (schemes v2 and v3). It then refuses to publish unless the signature
verifies, the app is not marked debuggable, and the signer matches the previous release.

Things to remember:

- A release build can't be inspected with the Chrome debugging connection that the emulator tests use.
  For tests, `npm run apk:debug` builds the identical app with debugging on, signed the same way
  (`adb install -r android/app/build/outputs/signing/Dilation-timer-test.apk`).
- To start over with a new key, everybody must uninstall once. Don't, unless the key is compromised.
- **Builds before 1.7 used another app id** and another key, so they are a different app to Android.
  Version 1.7 installs next to the old one instead of replacing it. To move over: in the old app
  **Settings → Save backup**, install the new app, **Settings → Restore backup**, then uninstall the
  old one.

## Google Play

The same app can go on Google Play. `npm run aab` builds the bundle Play wants (signed with a separate
**upload key**, with the app's real signing key handed to Google once so both channels stay compatible)
and leaves out the "new version" notice, because Play does the updating. The account setup, the exact
form answers and the listing text are in [`play-store.md`](play-store.md).

## Offering the Android app on the website

The website's "Get the app" page (`/get`) is where visitors choose between downloading the Android app, the iPhone app
and using the web version, and where the limits of the web version are explained. The front page (`/`) has one button
to it (or, for people with saved data, one to open the app). The Android and iPhone apps and the installed web app are
opened on `/app` instead and never see the website, and Settings has a link to `/get`. See [`website.md`](website.md).

To publish a new version of the Android app:

```bash
npm run apk          # builds and signs the app, and updates src/lib/appRelease.json + build.gradle
git add -A && git commit -m "Release 1.9: ..." && git push
npm run apk:publish  # creates the GitHub release (tag v1.9) with the app file attached
```

The app file is **never committed**: it lives only as an asset of the release, so the repository stays
small. `npm run apk:publish` refuses to run unless the built file is exactly the one `appRelease.json`
describes, the commit is already pushed (the tag goes on it), and that version has no release yet. The
release notes come from `docs/release-notes/<version>.md` (write it before `npm run apk`: a short list of what
really mattered in this release, grouped by what a person would notice, not one line per commit, and the same
text is a good start for the App Store's "What's new"). Without that file they are the commit titles since the
previous release.

The website links to the newest release: `/downloads/Dilation-timer.apk` forwards (see `vercel.json`) to
`https://github.com/simonekittenz/dilation-timer/releases/latest/download/Dilation-timer.apk`. That
address is what earlier shared links, the start page and the apps' "Download" button all use, so none
of them changes when a new version comes out. `appRelease.json` (version, size, date, SHA-256) is
still shown on the start page, and a test checks it agrees with `build.gradle`. Do this after any change
to the web app that you want the Android app to have.

### Versions and update notices

The version goes up once per release, not once per build. `npm run apk` looks at what is on
`origin/main`: if the version in `android/app/build.gradle` is already published it raises it by one
(version code 2 is "1.1", 3 is "1.2", and so on); if it isn't published yet it reuses it, so any number
of test builds before a push share one version. `appRelease.json` and `build.gradle` are kept in step
(a test checks they agree). Flags: `npm run apk -- --keep` never changes the version, and
`npm run apk -- --bump` always raises it. If git can't tell what is published (offline), it raises it to
be safe.

The installed Android app carries its own version number. When it opens (and when it is switched back
to, at most every 30 minutes) it asks GitHub for the newest release
(`https://api.github.com/repos/simonekittenz/dilation-timer/releases/latest`; the tag `v1.9` is the
version, and the release must have an asset named `Dilation-timer.apk`). If that is newer than the
installed version it shows a "New version available" card on Today (never during a session) with a
Download button, and Settings mentions it next to the version line at the bottom. "Later" hides that
version; a still newer one shows it again. Versions are compared number by number (1.10 is newer than
1.9).

If GitHub can't be used (offline, an unexpected answer, or its limit of 60 requests an hour per
address), the app asks `https://dilation-timer.vercel.app/release.json` instead, which is just
`appRelease.json` published with the site. Offline, a bad answer, or a link that isn't the app file of
this project's own releases (or our `/downloads/` address, which forwards there) is ignored. The web
version and iPhone never check: the website updates itself, and iPhone has no downloadable file.

So a new version is announced **as soon as `npm run apk:publish` has created the release**, with no
website deploy needed. Apps older than 1.9 only know the website's `/release.json`, so they learn about
a release once the website has deployed the new `appRelease.json`: keep committing it. Updating over
the old app keeps its data when it is signed with the same key (see below).

Things to know:

- The published file is **release-signed** (see "Signing" below), so it can be built on any computer
  that has the signing folder. A debug build for testing is `npm run apk:debug`; it is never
  published; it is the same app signed with the same keys but with debugging on, so it installs over
  the release build and the release over it, with no uninstall in between.
- Up to and including 1.8 the app file was committed to git (`static/downloads/`), so the history still
  carries those few copies (about 5 MB each). Since then it only exists as a release asset.
- The web app's offline cache skips `/downloads/` and `/sounds/`, and the app's own build removes
  `build/downloads`, a leftover from when the file was part of the website.

## Moving your data from the web app to the app

The app is a separate "browser" from the web app, so it starts empty. In the web app use
**Settings → Save backup**, send the file to the phone (AirDrop / Files), then in the app use
**Settings → Restore backup**.

## Checking the ducking works (needs a real phone)

Play Spotify, open the app, **Settings → 🔔 Test**. Spotify should get quieter during each ping, then
return to normal in the quiet gaps. Please report back if it pauses instead, or is silent.

## Changing a sound

Edit the notes in `src/lib/sounds.ts`, run `npm run sounds:render`, commit the new WAVs, then
`npm run cap:sync`. The web app and the apps always share the same notes.

### The small happy sounds (`start`, `go`, `switched`)

Pressing **Start session**, **Go!** and **I switched** each play a short cue (`cueStart`, `cueGo`, `cueSwitched` in
`alarm.ts`). In the apps they do **not** go through the alarm player (which lowers other apps' music and rings
through the silent switch). They use the plugin's own `cue` call: on iPhone a `.playback` audio session
with `.mixWithOthers` (plays through silent mode without lowering music), on Android the `USAGE_GAME` usage with no
audio focus request (plays on the media volume like the rest of the app's sounds; the first version used the
"system sounds" volume, which Samsung phones often keep turned down and which the vibrate mode mutes, so a tester heard
nothing). They follow the
volume setting and stay quiet while the app is away. The notes stay at C6 and below like every other sound.
Checked: the files are inside both apps; on the Android 15 emulator pressing the buttons in the app logged
`cue start`, `cue go` and `cue switched` (and the alarm was stopped before the last one); on the iPhone simulator
all three played from the app bundle in the ambient session. **Not heard on a real phone.**

## The page must not zoom or select text

A tester got the page zoomed in on her iPhone, after the double tap fix (`touch-action: manipulation`, 1.14) had gone
in. The other ways a phone zooms a page, all closed (`src/app.css`, `src/lib/noZoom.ts`):

- **A text box smaller than 16px.** An iPhone zooms the whole page in when you tap one, and does not zoom back. On a
  touch screen (`pointer: coarse`) every text box, select and text area is 16px.
- **A pinch, or a second finger while holding a button.** In the apps and the installed web app (`isNative() ||
isStandalonePwa()`) the viewport says `maximum-scale=1, user-scalable=no` and the iPhone's `gesturestart`,
  `gesturechange` and `gestureend` are cancelled. A normal browser tab keeps its zoom, for people who need it.
- **A turned phone making the text bigger:** `text-size-adjust: 100%`.

Holding a finger on the page used to select text (a hold on +1 min even more, now that holding does something).
`body` is `user-select: none` with `-webkit-touch-callout: none`; text boxes, `code` and `.selectable` can be
selected again. (An iPhone will not type into a text box inside `user-select: none` without that override.)
Checked in Chrome with touch events: holding on the clock selects nothing, text boxes are 16px, the viewport is locked
and a pinch is cancelled when the page believes it is the app. **Not tried on a real phone.**

**Rapid taps on + 1 min (the tester's own words: "tapping the + 1 min a lot").** The double-tap fix did not hold on her
phone, and these buttons are now also press-and-hold buttons. So the round timer buttons have `touch-action: none` (no
zoom, no pan from a touch that starts on them), on top of the viewport lock above. Checked in Chrome with simulated
touches: ten taps 90 ms apart add ten minutes, none lost, and the page scale stays 1.

## Sound packs (iPhone only)

The iPhone app has two optional packs of alarm sounds, "Cute noises" and "Meow", chosen under Settings → Sound & alerts ("Default" is the app's own sounds). They are
made by Hio uwu (credited in the app, `PACK_CREDIT` in `src/lib/soundPacks.ts`) and are meant to be sold, so **the files are not in this public repository**.

- The files live in `native-sounds/<pack>/<sound>.caf` on the Mac that makes the iPhone build, with four sounds per pack:
  `start`, `t10` (ten seconds left), `swap` (time to switch) and `finish`. The originals the friend sent are in
  `soundpacks/`. Both folders are in `.gitignore`. **Back them up somewhere private**: if the Mac is lost, so are they.
- Making them: `npm run packs:make` (`scripts/make-packs.mjs`) turns `soundpacks/<Pack> - <Sound>.m4a` (for instance
  `Meow - Swap Time.m4a`; the sounds are Start, T-10, Swap time and Finish) into `native-sounds/<pack>/<sound>.caf`. It also
  **levels** them: recordings arrive far quieter than the app's own synthesized alarms (about -7 dB loudness, against -15 to
  -27 dB for the first set), with loud peaks over a quiet body. So it compresses lightly, raises each sound to a target
  loudness (alarms -10 dB, the small start sound -14 dB), and limits the peaks to -1 dBFS. It prints before and after, and
  rerunning it is safe. CAF with IMA4 plays in the app's audio plugin and is also a format an iPhone notification can name
  (an `.m4a` of Apple Lossless cannot be used there).
- **The packs are part of the iPhone app.** `npm run ios:archive` and `npm run ios:testflight` set `VITE_SOUND_PACKS=1` by themselves
  and stop if `native-sounds/` is missing. `VITE_SOUND_PACKS=0 npm run ios:testflight` makes a build without them (no pack files, no
  "Sound packs" section, a pack chosen earlier is ignored). The website, Android and `ios:check` never have them. The development
  server always shows the section.
- `npm run build:native` runs `scripts/add-packs.mjs`, which (with the switch on) copies them to `build/packs`. Without the folder it
  does nothing, so the project still builds for anyone else. The website build (`npm run build`) never has them.
- Android leaves them out of the app (`ignoreAssetsPattern` in `android/app/build.gradle`: `!packs`), and with the switch on
  `npm run ios:archive` / `ios:testflight` stop if the files are missing.
- `src/lib/soundPacks.ts` says which pack sound plays where. The plugin plays the pack's file when the app has it and the app's
  own sound otherwise; locked-screen notifications name the pack's file too.
- **The purchase is built** (below). Not done: packs on Android. The iPhone build has the packs locked
  until bought, so the three purchases must be approved with the app version that goes to the App Store.

### Syncing through iCloud Drive (iPhone)

See [`sync.md`](sync.md). It is part of every iPhone build and the person turns it on themselves; the app carries the iCloud Documents
entitlements (`ios/App/App/App.entitlements`).

### The purchase: iPhone only, as App Store in-app purchases

How it is built: `ios/App/App/PurchasesPlugin.swift` (StoreKit 2: products, owned, buy, restore) is called through
`src/lib/purchases.ts`; `src/lib/packOffers.ts` has the product ids, which packs a purchase unlocks and what is offered; the
store keeps `packsOwned` and only plays a pack that is owned (`usablePack`); the buttons are in Settings → Sound & alerts. In the
development server a pretend store stands in (nothing is bought). The product ids are `com.simonekittenz.dilationtimer.pack.cute`,
`.meow` and `.both`, made in App Store Connect and never to be changed. Try it in TestFlight with a sandbox tester.

Three one-time purchases ("non-consumable", so they can be restored on a new phone), prices as chosen on 18 December 2026:

| Purchase    | Price   | Unlocks                 |
| ----------- | ------- | ----------------------- |
| Cute noises | US$2.99 | the Cute noises pack    |
| Meow        | US$2.99 | the Meow pack           |
| Both packs  | US$4.99 | both (a saving of US$1) |

- A pack is unlocked by its own purchase **or** by "Both packs". The store says the real local price; the app shows what
  StoreKit returns and never writes a price itself.
- Apple gives no credit for a pack already bought, so someone who owns one pack and then buys "Both packs" would pay
  US$4.99 for the second one too. The screen avoids it: when one pack is owned, the offer is just "the other pack, US$2.99".
- Needs in App Store Connect: the Paid Applications Agreement with bank and tax details, then the three purchases (each with a
  name, a description, a price and a screenshot for review). "Restore purchases" is required by Apple and must be visible.
- Checked on the device with StoreKit 2: no server, no account, and nothing about the person is collected.
