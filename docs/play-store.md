# Dilation Timer on Google Play

**23 December 2026 — closed test published (Alpha, 178 countries/regions).** The Play bundle is **2.1 (32)**, package
`com.simonekittenz.dilationtimer`. The public download is still the [2.1 APK (31)](https://github.com/simonekittenz/dilation-timer/releases/tag/v2.1)
from [dilation.site/get](https://dilation.site/get). Both were built from `5f7d9c7`.

**Next:** [recruit testers](#closed-test-then-production). The 14 days start for each tester when they opt in on Play, not when they join the group.

Google's rules change, so where a button or form below looks different, trust the Play Console.
See [closed testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465) and
[Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756).

## Release files and links

| Thing                                              | Where                                                                                                           |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| The app bundle to upload                           | `npm run aab` makes `android/app/build/outputs/signing/Dilation-timer-play.aab`, signed with the **upload key** |
| The Play build leaves out the "new version" notice | automatic in `npm run aab` (Play does the updating)                                                             |
| Privacy policy page                                | https://dilation.site/privacy                                                                                   |
| Icon, feature graphic, 6 phone screenshots         | `npm run store:assets` writes them to `~/Desktop/Play-Store-assets` (start `npm run dev` first)                 |
| Listing text and form answers                      | below                                                                                                           |
| The `/get` page's "Get it on Google Play" button   | add `"playUrl"` to `src/lib/appRelease.json` only after the public production release                           |

## Account and signing — complete

The developer account is verified, the free app is registered and the first listing and declarations have been submitted.
Public support and tester feedback: **support@dilation.site**.

Play App Signing uses the **existing website APK signing key**, imported with Google's PEPK tool. A separate upload
certificate is registered. Both SHA-256 fingerprints in Play Console were checked against the local certificates on
23 December. No new signing setup is needed for later releases.

The keys are in `~/.dilation-timer-signing` (back it up; see [`native-apps.md`](native-apps.md#signing)):
`release.keystore` is the app's real signing key, `upload.keystore` is only the key that proves an
upload is from you.

## Android version codes

From 2.1 onwards the website APK uses an odd version code (31 for 2.1), and the Play bundle uses the next even code (32). Both show the same version name. That lets Play update an APK installed from the website, including the one inviting people to test. The next website release skips the reserved Play code.

The submitted bundle was copied to `~/Desktop/Play-Store-assets/Dilation-Timer-2.1-32.aab`.

The direct APK checks for a new version and offers `/testers` first, with the APK download still available.
The Play build skips that check, links Settings to the Play listing and hides recruitment notices. Once production
is open, replace the test invitation in the banner and Settings with the store listing and retire the feed invitation.

## The forms (App content)

Reference for future reviews, not a transcript of the submitted answers. Check the current build and Play Console before updating the forms.

| Form                                  | Answer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Privacy policy                        | https://dilation.site/privacy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| App access                            | No app login. Optional sync uses the user's Google account.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Ads                                   | No ads                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Target audience                       | **18 and over** only. Not designed for children or families                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Content rating (questionnaire)        | No violence, no sexual content or nudity, no user-generated content, no gambling, no purchases, no location sharing. It is a medical-type timer, so say so in the category question                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Data safety                           | History and settings are local by default. Optional sync writes to the user's own Google Drive. The app fetches public announcements from dilation.site without sending history or settings. The app sends error reports (Sentry) and anonymous counts (TelemetryDeck) unless the person turns that off in Settings → Your data: declare **App info and performance → Crash logs / Diagnostics** and **App activity → App interactions** and **Device or other IDs** (a random install number), all collected, not shared (service providers), encrypted in transit, optional (the person can turn it off), purposes Analytics and App functionality; see [telemetry](telemetry.md). No website analytics or APK update checks in the Play build. See [sync](sync.md) and the privacy policy. |
| Health apps                           | Personal timer for post-surgery aftercare. Review Medication and Treatment Management and Physical Therapy and Rehabilitation against the actual features. The app tracks a schedule; it does not diagnose or prescribe treatment.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Exact alarms                          | The Console will ask why the app uses `USE_EXACT_ALARM`: the app's core function is a **timer** that must alert at the exact second a dilator's time is up                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Category                              | **Health & Fitness** (Medical is also possible, but it brings stricter rules; the app is not a medical device)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Government / financial / news / COVID | No                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

Permissions the Play build asks for: notifications, exact alarms, wake lock, restart-reschedule, internet.

## Closed test, then production

- [x] Configure the [Google Group](https://groups.google.com/g/dilation-timer-testers) for Alpha. Keep membership private.
- [x] Confirm the [Play opt-in link](https://play.google.com/apps/testing/com.simonekittenz.dilationtimer) and
      [Play Store listing](https://play.google.com/store/apps/details?id=com.simonekittenz.dilationtimer) work for an eligible account.
- [x] Prepare `/testers` and replace `android-test-group` with `android-play-test-open` in the [announcement feed](website.md#posting-an-announcement-or-whats-new).
- [x] Deploy the website and verify the three links on `https://dilation.site/testers`.
- [ ] Post the link to the group and update the welcome message.
- [ ] Confirm an update from the website APK keeps the existing session history.
- [ ] Recruit **at least 12 testers** who stay opted in on Play for **14 consecutive days**. Ask them to use the app normally
      and report problems privately. Track eligibility in Play Console and keep notes on feedback and resulting changes.
- [ ] When eligible, go to **Dashboard → Apply for production**. Describe the test, feedback, changes and readiness for release.
      Once access is granted, submit the production release.

## After the public release

1. Retire the recruitment prompt. Replace the main Android testing invitation on `/get` by adding this to the `android` entry in `src/lib/appRelease.json`:
   `"playUrl": "https://play.google.com/store/apps/details?id=com.simonekittenz.dilationtimer"`. The page then shows
   **Get it on Google Play** first, with the file download as a quieter second choice.
   (`npm run apk` keeps that line.) Update the tester tap check and flow map link for the public release.
2. Later releases: raise the version with `npm run apk` (that also updates the downloadable file), then
   `npm run aab`, and upload the bundle to the **Production** track. Each upload must have a higher version
   code than the one before. Rebuilding the same version with `npm run aab` reuses its reserved Play code. Copy the bundle to
   `~/Desktop/Play-Store-assets/Dilation-Timer-<version>-<code>.aab`, as for the earlier releases.

## Listing text (copy and paste)

**App name** (max 30): `Dilation Timer`

**Short description** (max 80, 80 used):

```
A cute timer for dilation sessions, with your schedule and gentle switch alerts.
```

**Full description** (max 4000):

```
Dilation timer is a cute, calm timer for dilation sessions. It follows the schedule you choose (a ready-made WIH program, or your own), shows what is on for today, counts each dilator down, and gently tells you when it is time to switch.

🎀 YOUR SCHEDULE
• Enter your surgery date once and the app works out which day and phase you are in.
• Start from a ready-made WIH program (standard, or with size 5), or from your own schedule. Everything can be edited: phases, dilators and minutes, one, two or three sessions a day, and every day, every other day or chosen days of the week.
• Easy to build your own: copy a phase and change it, or make it a month longer.
• Choose the dilators you have: WIH, Soul Source or B-Arm, in any mix. Swap one for another, or add one before or after another, in every phase at once.
• A message when a new dilator appears, with the option to take more time.

⏱ SESSIONS THAT LOOK AFTER YOU
• You start each session yourself. Pause, add or remove a minute, or move on to the next dilator.
• A soft chime warns you shortly before a timer ends.
• Time to switch? There is a quiet window to swap dilators. If you have not yet, a gentle reminder repeats. "+ 1 min" gives you a little longer, and "Chill out, I'm on it!" quiets the reminders for a while.
• After the last dilator the session logs itself. No nagging.
• Up late? A session after midnight can count as last night's evening session.

✨ SHORT ON TIME?
Custom session: pick a length (1 hour, 2 hours, or anything in between) and which dilators to use. Today's routine is stretched or squeezed to fit, in blocks of 5 minutes, and you can change it before you start.

🔔 ALERTS, EVEN WHEN YOUR PHONE IS LOCKED
When a timer ends, your phone shows a notification at the right moment, then gentle reminders until you have switched. Daily reminders can nudge you to start a session. While the app is open, music from other apps is turned down for the alarm instead of stopped.

🔥 A STREAK, IF YOU WANT ONE
Count how many days in a row you did all your sessions, and cheer when you conquer a new dilator. Rest days never break it, and you can turn it off.

🔊 GENTLE SOUNDS
Rounded, old-school tones that never startle. Set the volume, all the way down to off.

📖 HISTORY AND BACKUPS
Look back at your sessions, and save or restore a backup file whenever you like. You can open History and Settings during a session; the timer keeps running.

🐰 A LITTLE FRIEND
Choose a bunny or a kitty to keep you company.

🔒 PRIVATE BY DESIGN
No app account, no ads, no tracking. Your history stays on your phone unless you choose to sync through your own Google Drive or export a backup.

This is a personal timer, not medical advice. Always follow the instructions of your own clinic. Not affiliated with or endorsed by WIH International Hospital.
```

**What's new** (max 500, 160 used):

```
First release on Google Play. Includes your schedule, session timers with gentle switch alerts, custom sessions, and alerts that work when your phone is locked.
```

**Contact:** `support@dilation.site`; **website** `https://dilation.site`; **privacy
policy** `https://dilation.site/privacy`.

Note the last line of the description: the app uses WIH's published schedule but is not made by or
connected to the hospital, and the listing should say so.

## Pictures

`npm run store:assets` (with `npm run dev` running) makes, in `~/Desktop/Play-Store-assets`:

| File                                        | Size        | Used for                              |
| ------------------------------------------- | ----------- | ------------------------------------- |
| `icon-512.png`                              | 512 × 512   | App icon                              |
| `feature-graphic.png` or `.jpg`             | 1024 × 500  | Feature graphic                       |
| `phone-1-today.jpg` … `phone-6-history.jpg` | 1170 × 2340 | Phone screenshots (2 to 8 are needed) |

They are taken of the real app with made-up demo data, so check them over before uploading.
