# Syncing between phones

A feature request from a user (18 December 2026): use an old phone by the bed for the timer, and look at today's sessions on the
daily phone. The history and the schedule follow the person between their own phones, through a place of their own. No server, no
account of ours, nothing reaches the developer.

## Enabling the two-service picker

First run and Settings → Your data list the configured services. Choose the same service and account on each device. Turn sync off
before changing services. The first sync to a newly selected service writes this device's file even if its content hasn't changed.
It doesn't delete the old cloud copy or keep the two accounts in sync.

| Build   | Without extra configuration | Additional option                                                                                                      |
| ------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| iPhone  | iCloud Drive                | Google Drive with `VITE_GOOGLE_IOS_CLIENT_ID`; iCloud also syncs with browsers when `VITE_CLOUDKIT_ENVIRONMENT` is set |
| Website | Google Drive                | iCloud with `VITE_CLOUDKIT_ENVIRONMENT` and `VITE_CLOUDKIT_API_TOKEN`                                                  |
| Android | Google Drive                | —                                                                                                                      |

Set these **before building** in the build environment (or the ignored `.env` locally). `VITE_` values are public in the built app.
Never use a client secret, signing key, user token or server-to-server key here. Restart the dev server after changing them.

### Google Drive on iPhone

In the existing Google Cloud project, open Google Auth Platform → Clients. Confirm that the iOS client has bundle ID
`com.simonekittenz.dilationtimer` and copy its full public client ID (`…apps.googleusercontent.com`) to `VITE_GOOGLE_IOS_CLIENT_ID`
for the iPhone build. This is a different client from the website's. The app uses `ASWebAuthenticationSession`, the reversed client ID
as callback scheme (`:/oauthredirect`), PKCE and the same `drive.appdata` scope as Android and web. Only the access token goes to the
Drive client. A refresh token is kept in the device-only Keychain. A quiet sync never opens the browser.

### iCloud on the website

The website cannot open the app's hidden iCloud Drive files directly. An updated iPhone reads and writes both those files and a
private CloudKit record per device. The website uses only the private records. Older iPhones continue to use Drive. **Sync an updated
iPhone first** to make its existing history available on the web.

1. Enable CloudKit alongside iCloud Documents for the app ID and its existing `iCloud.com.simonekittenz.dilationtimer` container.
   Refresh signing profiles. In CloudKit Console, create record type `TimerSync` with `payload` of type **Asset**, and add the
   **Queryable** index on `recordName` to allow listing records. Use the default zone of the private database; no public records.
2. Create a **web API token** for that container, restricted to your website domains. Set `VITE_CLOUDKIT_API_TOKEN` only on the web
   build. The Apple script loads when iCloud is selected, and `setUpAuth` restores a signed-in browser on subsequent syncs.
3. Set `VITE_CLOUDKIT_ENVIRONMENT=development` for local website and development-signed phone testing. Deploy the schema and indexes
   to Production before using `VITE_CLOUDKIT_ENVIRONMENT=production` for the website and TestFlight/App Store builds. The phone's
   signing entitlement selects the actual CloudKit database. The variable enables mirroring on iPhone; it cannot override signing.
4. Verify with a test account: sync existing iPhone history, bring it over in the browser, edit a check-in there and sync back to the
   phone. Try Google Drive between iPhone and Android too. Check cancellation, relaunch, turning off, changing services and undo.

## How it works

- **One file per phone.** Each phone writes only its own `Dilation timer sync` file into the shared place and reads the files of the
  others. Two phones never write the same file, so there are no conflicts to resolve in the place itself.
- **The merge** (`src/lib/syncMerge.ts`, plain TypeScript, tested including with fast-check):
  - the history is every entry anyone has, minus the ones anyone deleted, newest first (entries have their own id);
  - a deleted entry is remembered by id for a year, so a phone that was away cannot bring it back;
  - the settings are the newest edit (`settingsAt`), except that a phone still in its first-run questions takes a finished phone's
    settings, and a phone in its first-run questions is never taken from;
  - what belongs to one phone stays: volume, sound pack, reminders, the lock screen timer and the alarm-volume setting
    (`DEVICE_ONLY`);
  - a running session is never synced, and while one is running only the history is merged, not the settings.
- **The round** (`src/lib/syncEngine.ts`): list the files, skip any that cannot be understood (and count the ones from a newer
  app), merge, hand the result over, then write this phone's own file if its content changed (`fingerprint`).
- **The controller** (`src/lib/syncController.ts`): when to sync (turning it on, coming back to the app, a few seconds after a
  change), what this phone remembers (`syncMeta.ts`, in `localStorage`: place, this phone's name, `settingsAt`, deletions), and the
  safety copy.
- **Safety:** before a sync changes anything here, a copy of everything this phone had is kept (`dilation-timer:before-sync`).
  "Undo the last sync" puts it back and turns syncing off. Syncing never deletes the other phones' files.
- **Privacy:** the files live in the person's own iCloud or Google account. The apps still collect nothing. The privacy page and the
  store answers must say so when a place is switched on for real users.

## What exists

Step 1, the part that needs no cloud: the merge, the round, the controller, the Settings → Your data block ("Sync between your
phones") and the tests. Without a place to sync to the block is hidden. The development server has a
pretend place (`syncProviders.ts`, kept in the browser's own storage) so the whole thing can be tried; to pretend to be a second
phone, write a file into `localStorage['dilation-timer:dev-cloud']`.

Step 2, **iCloud Drive (iPhone)**, is built and not yet tried on two phones:

- `ios/App/App/ICloudSyncPlugin.swift` (a plugin of our own, like `PurchasesPlugin`) keeps one file per phone, `Sync/dilation-timer-sync-<phone>.json`,
  in the app's iCloud container (`iCloud.com.simonekittenz.dilationtimer`), in the data scope so the files stay out of the Files app. It follows
  Apple's iCloud document guidance: every read and write goes through `NSFileCoordinator`, the other phones' files are found with an
  `NSMetadataQuery` (a file from another phone is not in the folder until iCloud has said so) and downloaded before they are read, and a
  version conflict (the same phone name on two phones, after a restore from a backup, say) keeps the version iCloud picked and removes the
  others so they do not use the person's iCloud storage. A file that cannot be had within 20 seconds is left for the next round.
- `src/lib/icloud.ts` is the web side (`problem`, `list`, `write`); `problem` says "Sign in to iCloud…" or "Turn on iCloud Drive for Dilation
  timer…" before syncing is turned on, instead of failing later.
- `ios/App/App/App.entitlements` has the iCloud Documents entitlements. Xcode's cloud signing added iCloud and the container to the App ID in the
  developer account the first time the app was exported with them. The widget has no entitlements.
- **An unsigned archive has no entitlements**, so `scripts/build-ios.mjs` signs the archived app ad hoc with `App.entitlements` before the
  export, which then signs it properly. (Checked: the exported app has the iCloud keys and the profile has the container.)
- **Opt in, never automatic:** nothing syncs until the person turns it on, either in the first-run questions ("Already use Dilation timer on
  another phone?" on the first screen, which brings over the history and the schedule and skips the questions) or in Settings → Your data.
  Turning it off keeps everything, here and in iCloud.
- Still to do before it is released: try it on two phones on one Apple ID (TestFlight) and write the App Store notes. The privacy page
  already says what syncing keeps and where.

## Step 3: Google Drive (Android and the website)

Built, and not tried with a real Google account yet, because it needs the Google Cloud project first (below).

- **Where:** the app's hidden folder in Drive (`appDataFolder`, the `drive.appdata` scope: non-sensitive, the rest of the person's Drive cannot be
  seen). `src/lib/drive.ts` is the Drive client (one file per phone, `dilation-timer-sync-<phone>.json`, replaced not remade) and
  needs only an access token. It is a `SyncProvider` like iCloud.
- **Android:** `GoogleAuthPlugin.java` (own plugin, `play-services-auth` 22.0.0) asks `AuthorizationClient` for a token. Google shows its
  screen only the first time and only when the person tapped; a background sync that needs one reports `NEEDS_SIGN_IN`. A phone without
  Google Play services says so in words. `src/lib/googleNative.ts` is the web side.
- **Website:** `src/lib/googleWeb.ts` loads Google's sign-in script **only when the person turns syncing on** and gets a token (about an
  hour; the website cannot renew it without a tap, so after that "Sync now" asks again, and the Data page says so). The id of the website's
  OAuth client goes in `src/lib/googleConfig.ts`; with it empty the website has no Google Drive.
- **The person asks, a background sync never pops anything up:** `run(byPerson)` calls the place's `problem()` (sign-in) only for a tap.

### What the Google Cloud project needs (to do, by the account owner)

1. A project in the Google Cloud console, and the **Drive API** enabled.
2. **Google Auth platform**: app name, a support email, the privacy page link (`/privacy`), audience **External**. Add the scope
   `https://www.googleapis.com/auth/drive.appdata` (non-sensitive) under Data access.
3. **Clients:** a _Web application_ client with the website's origin (`https://dilation.site`, `https://dilation-timer.vercel.app`, and `http://localhost:5273` for
   development) as an authorized JavaScript origin: its id goes in `googleConfig.ts`. Two _Android_ clients for package
   `com.simonekittenz.dilationtimer`: one with the SHA-1 of the release key in `~/.dilation-timer-signing` (the GitHub APK), one with the
   SHA-1 of Google Play's app signing key (from the Play Console, once the app exists there).
4. **Testing or production:** in _Testing_ only the (up to 100) test users added by email can sign in. To let everyone in the project
   must be _In production_. Google asks that the branding (home page, privacy policy, authorized JavaScript origins) is on a domain the
   owner can verify in Search Console, and a shared domain like `vercel.app` cannot be verified. The website now has its own domain, `dilation.site` (see `website.md`), which can be verified in Search Console. Verification is only needed to show the
   app's name and logo on the consent screen; non-sensitive scopes do not need it, but publishing may stay blocked without an own domain.
   Decide about an own domain (it would also give the feature-request email address) before opening this to everyone.
5. Re-check the Play data safety form before the Play build gets this.

### Google Drive is on (22 December 2026)

The Google Cloud project `dilation-timer-518419` exists, with the Drive API enabled, the consent screen (home page
`https://dilation.site`, privacy `https://dilation.site/privacy`, terms `https://dilation.site/terms`, authorized domain `dilation.site`), the one
scope `drive.appdata`, and these OAuth clients: a **Web** client (its id is `GOOGLE_WEB_CLIENT_ID` in `src/lib/googleConfig.ts`; origins
`https://dilation.site`, `https://dilation-timer.vercel.app`, `http://localhost:5273`), an **Android** client for the GitHub app's signing key
(package `com.simonekittenz.dilationtimer`, SHA-1 `33:5A:AD:A5:48:05:AB:7A:FE:96:99:BD:CD:F0:90:E9:4D:3D:59:5F`) and an **iOS** client (not used:
the iPhone app syncs through iCloud). The Google Drive paragraph is on the privacy page. There is no switch: the website has Google Drive when `GOOGLE_WEB_CLIENT_ID` is set, and the Android app always has it.

Still to do:

- **A second Android client for Google Play**: same package, with the SHA-1 of Play's _app signing key_ (Play Console → the app → App integrity),
  once the app is on Play. Without it Google Drive sync does not work in the Play build.
- **Publish the consent screen** (Google Auth platform → Audience → Publish app). While it is in _Testing_ only the listed test users can sign in;
  anyone else sees "Access blocked". The scope is non-sensitive, so no review is needed; _Verify branding_ is optional and shows the app's name and logo.
- **Play data safety form and the App Store privacy answers**: check them for Google Drive sync (data goes between the person's own device and their own Google Drive).
- Try it with two real accounts and devices.

## To do

- Try both with real accounts and two devices once the Google Cloud project exists.
- Configure and try Google Drive on iPhone and CloudKit on the website as described above.
