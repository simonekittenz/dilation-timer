# Dilation timer 🎀

A cute, pink timer for dilation sessions. It knows the WIH International Hospital schedule,
shows today's routine from your surgery date, counts each dilator down, and tells you when it's time
to switch to the next one.

> This is a personal tool, not medical advice. Always follow the instructions of your own clinic.

**Use it:** <https://dilation.site> (in the browser, or added to your home screen; the app itself is at <https://dilation.site/app>)

**iPhone app:** [get it on the App Store](https://apps.apple.com/app/id6828830828). Requires iOS 16 or later.

**Android app:** Android 8 or later with Android System WebView 111 or newer. Download it from <https://dilation.site>, or from the
[GitHub releases](https://github.com/simonekittenz/dilation-timer/releases). It installs over the previous
version and keeps your data, and installed apps offer each new version themselves. You can also [join the Google Play closed test](https://dilation.site/testers).

**Browser:** use a current Safari, Chrome, Edge or Firefox with JavaScript and local storage enabled. Keep the timer
visible and the screen awake for web alerts. See [device checks](docs/native-apps.md#device-checks) for the test matrix.

## What it does

- **Follows your schedule.** Day 1 is your surgery date. Today shows the routine for that day, the
  rest week, and your sessions. Tap a session in the schedule to choose it, then press **Start**.
  You can skip a session or undo a skip right in the list. Two ready-made programs, **WIH standard** and **WIH
  with size 5**, and everything in them (phases, days, dilators, minutes) can be edited.
- **First-run setup.** Pick your surgery date (past or future), schedule and dilators, then choose whether
  to show your streak. Test the alarm and adjust its volume before checking the plan.
- **Session timer.** The preparation screen shows which dilator to bring in first. Press **Go!** to start
  the dilation timer. In **Settings → Session start & finish**, you can hide the preparation timer and still
  record preparation time, or turn off the preparation screen to start right away. Pause, add or remove a minute, or skip ahead
  to the next dilator. A soft chime warns you 10 seconds before the end.
- **A gentle switch.** When a timer ends there's a quiet window to swap dilators. If you haven't
  pressed "I switched" by then, a soft nudge repeats. **+ 1 min** gives you a little longer for that
  one switch, and **Chill out, I'm on it!** quiets the nudging for another window.
- **A timer on your lock screen.** While a session runs, the apps keep its timer where you can see it
  without opening the app: an ongoing notification on Android (a Live Update chip on Android 16) and a Live
  Activity with the Dynamic Island on iPhone. Settings can turn it off.
- **A smart timer.** The nudge waits as long as you usually take to swap to that dilator (never less than
  the gentle window), worked out per dilator from your own history: the swap that three out of four were
  quicker than, leaving out first swaps and ones you forgot. Settings → Swapping → Smart timer
  shows what it is doing for each dilator and why, lets you set your own swap time for one (it starts
  from that, ignores the history before the day you set it, and learns from the swaps after), and has a
  switch to turn it off.
- **Stay longer on the last one.** A switch in Settings → Session start & finish, **Keep timing the last
  dilator**: when the last timer reaches zero, the clock does not stop, it counts up as extra time (with a
  soft ping and a gentle notice) until you press **Finish**. The extra time is part of the logged session.
- **The last dilator needs no nagging.** A fanfare plays and the "all done" screen stays up until you tap
  it away. It shows the session in numbers (time with the dilators, how long you took to be Ready, each
  swap) and kind notes when you were quicker than usual. **More statistics** (also at the top of History)
  shows how long you stay with each dilator, your sessions day by day (the last two weeks as bars, the
  last twelve as a calendar of squares, and how many planned sessions you did), your current and longest
  streak, and your shortest, longest and typical swap times, overall and per dilator, and time to Ready.
- **Streak savers, and putting a session in afterwards.** The day streak is forgiving: every seven days with
  everything done earns a streak saver (up to two), and one is used by itself to cover a day with a missed or
  skipped session, so the streak keeps going. History has **I did one that isn't here** for a session that was
  done but never logged (a flight, a dead phone): pick the day, the part of the day and the time, and it is
  added from that day's schedule, marked "added by hand", and left out of the finish times and gaps in Statistics.
- **Custom session.** Short on time? Pick a length with a slider (or **1 hour** / **2 hours**) and the
  dilators to use. Today's routine is stretched or squeezed to fit, in blocks of 5 minutes (dilators
  already at 5 minutes stay at 5), and you can edit it before you start.
- **History** shows finished and skipped sessions. Switch between **List** and **Calendar** to browse by month.
  Pick a date, then tap a session for its details. The view is remembered on this device. Tap **Select** to edit a
  check-in or delete entries together.
  There's also **backup and restore** to a file, and a bunny or kitty
  to keep you company.
- **Sounds that don't startle.** Rounded, old-school tones, a few soft pings and a fanfare, a volume slider
  that goes all the way to off. In the apps the alarm only _lowers_ other audio (like Spotify), it
  doesn't pause it.
- **Locked-screen alerts (apps only).** When the app is in the background or the phone is locked, the
  phone's own alarm clock shows a notification when a timer ends, then gentle reminders. Settings has a
  "Send a test". A web page can't do this, so the browser version needs the screen on during a session.
- **When you finish.** History shows each session as start – finish (like 08:05 – 08:52), and Statistics has a
  **When you finish** card: the time you usually finish for each part of the day, how early and late it gets, and a
  little chart of the latest ones.
- **Check-in (optional).** Settings → Check-in asks a few quick questions when a session ends: pain or discomfort
  (a 0–10 scale), bleeding, how insertion and removal went, and a note. Every question can be switched off, renamed,
  given another scale or other choices, and you can add your own. Answers are kept with the session (so they
  are in backups and sync, and can be added or edited later in History), Statistics draws them as trends, and
  **Statistics → Export sessions** saves or shares a CSV with a row for each completed session, including any check-in answers and notes. It is a personal record, not medical advice.
- **Rings like an alarm (Android).** The alerts for a timer ending use the alarm volume, so they still sound when
  the phone is on vibrate. The lock screen timer shows your bunny or kitty and changes to "Time to switch ♡"
  when a timer ends, like the iPhone's Live Activity, and can show in Samsung's Now Bar on One UI 8.
- **Little happy sounds.** Starting a session, pressing **Go!** and pressing **I switched** each play a short cute
  sound (and a tiny buzz on a phone). A session settles in softly: a sheen glides across the card, a few small
  stars twinkle round the bunny (or along the dial) and the dial draws itself in. The sounds follow the volume
  setting, and the motion is left out when reduced motion is on.
- **Hold for five minutes.** On the timer screen, tap + or − for a minute; hold it down and it steps by five
  minutes, and keeps going while you hold.
- **Your own sessions per day.** Each phase of the schedule can have no sessions (rest days), one a day, two, or
  three: two are morning & evening (the usual one), morning & afternoon, or afternoon & evening; three are morning,
  afternoon and evening. Settings → Schedule, where one choice at the top also sets the two parts of the day for
  every phase from now on that has two sessions a day.
- **Daily reminders (apps only).** Pick a time for each session (morning, afternoon, evening or once a day) and
  the phone reminds you on the days that have one. The reminder has buttons to start the session, be
  reminded again in 30 minutes, or turn that one off. Set up from a small button on Today, or in Settings.

## Privacy

There is no server and no account. Everything (settings, schedule, history, the running session) is
stored on your device, in the browser's local storage, under the key `dilation-timer:v1`. "Save backup"
writes it to a file you keep. The only thing the Android app ever asks the network for is whether a
newer version has been published (GitHub's "latest release", with the website's `/release.json` as a fallback), and, unless it is switched off in Settings → Your data, to send error messages (Sentry) and a few anonymous counts (TelemetryDeck): see [`docs/telemetry.md`](docs/telemetry.md). The website (not the apps) counts page views
anonymously with Vercel Web Analytics: no cookies, only the page, country, device and browser, and it
honours Do Not Track. It is set up in `src/lib/analytics.ts`, which never runs in the apps. See the
app's `/privacy` page for the wording users see.

## Running it

You need Node.js (a recent version) and npm.

```bash
npm install
npm run dev      # http://localhost:5273 is the website; the app is at http://localhost:5273/app
```

`npm run check` uses TypeScript 7. For linting, use `npm run lint` from the repo root or set your
editor's ESLint working directory to `scripts/lint`. The lint plugins still need TypeScript 6,
which npm installs in that workspace.

| Command                                   | What it does                                                                                                                                      |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                                | Unit tests (Vitest), and properties (fast-check) in `src/lib/properties.spec.ts`                                                                  |
| `npm run check`                           | Type and Svelte checks                                                                                                                            |
| `npm run lint`                            | ESLint, with banned patterns (see `eslint.config.js`)                                                                                             |
| `npm run coverage`                        | Tests with a coverage floor: fails if less of the logic is tested                                                                                 |
| `npm run size`                            | After a build: fails if the site grew past its size budget                                                                                        |
| `npm run knip`                            | Dead code: unused files, exports and dependencies (`knip.jsonc`)                                                                                  |
| `npm run boundaries`                      | Which files may import which, and no import cycles                                                                                                |
| `npm run secrets`                         | Looks for keys, tokens and passwords in the whole git history (gitleaks, `.gitleaks.toml`); `secrets:staged` checks what is about to be committed |
| `npm run deps:check`                      | Outdated packages, security findings, open update pull requests                                                                                   |
| `npm run scenarios:check`                 | Opens every scenario in Chrome and checks it shows what it says                                                                                   |
| `npm run format` / `npm run format:check` | Prettier                                                                                                                                          |
| `npm run build`                           | Production build of the website into `build/`                                                                                                     |
| `npm run sounds:render`                   | Re-make the alarm WAV files after changing `src/lib/sounds.ts`                                                                                    |
| `npm run icons`                           | Re-make the app icons and launch screens                                                                                                          |
| `npm run android` / `npm run ios`         | Build for the app and open Android Studio / Xcode                                                                                                 |
| `npm run cap:sync`                        | Build and copy the web app into both phone projects                                                                                               |
| `npm run ios:check`                       | Build the iPhone app for the simulator and look inside it                                                                                         |
| `npm run ios:archive`                     | Sign the iPhone app and write the file, without uploading it                                                                                      |
| `npm run ios:testflight`                  | Sign the iPhone app and upload it to App Store Connect                                                                                            |
| `npm run apk`                             | Build and sign the Android app, and raise its version (see below)                                                                                 |
| `npm run apk:publish`                     | Put the built Android app on GitHub Releases (see below)                                                                                          |
| `npm run aab`                             | The Google Play version of the app (see below)                                                                                                    |
| `npm run store:assets`                    | Pictures for the Play listing (icon, banner, screenshots)                                                                                         |
| `npm run store:assets:ios`                | Screenshots for the App Store listing                                                                                                             |
| `npm run apk:debug`                       | A debuggable test build of the Android app, for emulators                                                                                         |

## How it's built

[SvelteKit](https://svelte.dev/docs/kit) with Svelte 5, built as a static site and wrapped for iOS and
Android with [Capacitor](https://capacitorjs.com). One codebase serves the website, the installable web
app and both phone apps. The native code is a handful of small plugins: one plays the alarm and lowers other
apps' audio, one keeps the lock screen timer (a Live Activity on iPhone, a notification on Android), one
schedules the alerts that ring like an alarm on Android, and one helps with battery limits on Android. The
iPhone app also has a small widget extension that draws the Live Activity.

```
src/
  routes/(site)/     the website: front page (/), /get, /support, /privacy, /terms (its own frame: header, footer, text you can select)
  routes/app/        the app under /app: Today, History, Settings, Custom session (its own frame: menu, no text selecting)
  lib/site/          the pieces of the website only (header, footer, phone pictures)
  lib/legal/         the privacy and terms text, shared by the website and the app's Settings
  lib/
    session.ts       the timer's rules (pure, driven by saved timestamps)
    schedule.ts      which phase and which sessions a date has
    defaults.ts      the WIH programs
    customSession.ts stretching a routine to fit a chosen time
    store.svelte.ts  app state, saved to local storage
    sounds.ts        the alarm notes (one source for the web and the app sound files)
    notifications.ts locked-screen alerts and reminders; backgroundAlerts.ts and reminders.ts plan them
    sessionNotice.ts what the lock screen timer says (the Live Activity and the Android notification)
    switchHistory.ts the smart timer: how long you usually take to swap
    stats.ts         the numbers on the Statistics page
    checkin.ts       the optional check-in: its questions, answers and trends
    sessionCsv.ts    sessions and their check-in answers in one spreadsheet export
    syncMerge.ts     syncing between phones: merging the files (also syncEngine, syncController, syncMeta, syncProviders)
    yearInReview.ts  "Your 2026 in Bunny/Kitty Stretches": the look back on the year (December and January)
    update.ts        "is there a newer Android app?"
static/              icons and the alarm sounds
android/  ios/       the Capacitor projects, plus the native plugins (and the iPhone widget extension)
scripts/             sound, icon, and Android and iPhone build scripts
docs/                notes on the apps, the store listings, and the notes for each release
```

Timers are worked out from saved start times, not by counting seconds, so they stay right when the
page sleeps or the app is closed and reopened.

## Releasing

- **Website:** push to `main`; Vercel builds and deploys it.
- **Android app:** published as a [GitHub release](https://github.com/simonekittenz/dilation-timer/releases),
  never committed. `npm run apk` builds the release app, signs it and checks it, and updates
  `src/lib/appRelease.json` and the version in `android/app/build.gradle`. Commit those two and push,
  then `npm run apk:publish` creates the release with the app file attached. The version goes up once
  per release (the script works out whether the current one is already published). Direct installs offer
  the Google Play test first and the APK as an alternative. Play builds link to the store for updates.
- **iPhone app:** `npm run apk` first (it raises the version for both apps), then `npm run ios:testflight`
  signs the app, with the sound packs, and uploads it to App Store Connect. In App Store Connect, add the new version, pick the build,
  paste the "What's new" text and press **Add for Review**; the App Store does the updating. The account steps
  and the listing text are in [`docs/app-store.md`](docs/app-store.md).
- **Dependencies:** Dependabot opens a pull request a week for npm (minor and patch together, a major on its own) and one a
  month for GitHub Actions and Android. Run `npm run deps:check` before every release and deal with what it lists.
- **Release notes:** write `docs/release-notes/<version>.md` before building: a short list of what a person
  would notice, grouped by feature, not one line per commit. `npm run apk:publish` uses it for the GitHub release,
  and it is the start of the App Store's "What's new". Then run `npm run releases` and commit
  `static/site/releases.json` with it: the website's [What's new](https://dilation.site/whats-new) page and the app's
  Settings → About the App → What's new both read that file (`npm run coverage` fails when it is out of date).
- **Google Play (closed testing):** `npm run aab` builds the bundle to upload (copy it to `~/Desktop/Play-Store-assets/`), signed with a separate upload key. The
  account steps, form answers and listing text are in [`docs/play-store.md`](docs/play-store.md). The
  privacy policy the listing needs is the app's own `/privacy` page.
- **Signing key:** the release key lives **outside** this folder, in `~/.dilation-timer-signing`. Keep a
  backup of that whole folder: without it nobody can update the app. Details are in
  [`docs/native-apps.md`](docs/native-apps.md#signing).

More about the phone apps (setup, testing on an emulator, how the alarm and ducking work, the
screen-off findings) is in [`docs/native-apps.md`](docs/native-apps.md).

## Looking at a state of the app

`src/lib/scenarios.ts` has named states of the whole app: first run, a timer waiting for the switch, the end
screen, every settings page, and so on. Run `npm run dev` and open for instance
`http://localhost:5273/app?scenario=timer-switch-nudged`. The app starts in that state, with the clock at that
scenario's moment, and keeps nothing: it uses its own throwaway storage, so your own data in the same browser is
untouched. This only exists in development; the real builds contain none of it.

`http://localhost:5273/dev/flows` draws all of them as a map (`src/lib/flows.ts`): a live picture of each screen, and
arrows for what you tap to get from one to the next (dashed when nobody taps anything: time passes). Click a screen
to open it at full size, where you can tap through it; its arrows are drawn strongly and named. When a screen is
added or changed, `flows.ts` is where its place on the map and its arrows go (`npm test` checks that every scenario
is on the map).

**Notes on the map.** In the full-size phone, "Point at something" outlines whatever the mouse is over (nothing you
click gets pressed) and picks it; write what should change and save. "Note on the whole screen" does the same
without an element. A note is a small file in `flows/notes/` (deleted once it is done): the words, which scenario, a selector that
finds the element again, and the Svelte file and line it is written at. Screens with notes waiting show a 📝 badge on
the map. `npm run notes` lists what is waiting, and `npm run notes -- --shots` also makes a picture of each with its
element outlined (`flows/notes/<id>.png`, not kept in git) and says when an element is no longer on its screen. The
server that writes the notes only exists while developing, and only answers this computer.

For a small visual or wording change, use `npm run scenarios:focus -- history-calendar` (or pass several exact scenario IDs).
It checks the chosen screens in Chrome, including their usual phone layout checks, without opening the flow map. Add
`--with-taps` for the interactions that **start** on those screens. For flow notes use the IDs from `npm run notes`.

For behaviour changes, CI and releases, `npm run scenarios:check` opens all of them in Chrome, fails on any error on the page, and checks the page shows the
words the scenario says it shows (add `-- --shots` to also write a picture of each to `~/Desktop/scenarios`). A
new page needs a scenario, or `npm test` fails.

## Good to know

- `npm install` points git at `.githooks/`, so every `git push` first runs the same checks as CI (formatting, lint,
  types, tests). Skip it once with `git push --no-verify`.
- `npm run ios:check` builds the iPhone app for the simulator without any account, and is the quick way to see
  that it still builds. The simulator cannot show a Live Activity on the lock screen, so that part is checked on
  a real iPhone (TestFlight).
- No licence has been chosen for this project yet.
