# Syncing between phones

A feature request from a user (18 December 2026): use an old phone by the bed for the timer, and look at today's sessions on the
daily phone. The history and the schedule follow the person between their own phones, through a place of their own. No server, no
account of ours, nothing reaches the developer.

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
phones") and the tests. In a real build there is **no place to sync to yet**, so the block is hidden. The development server has a
pretend place (`syncProviders.ts`, kept in the browser's own storage) so the whole thing can be tried; to pretend to be a second
phone, write a file into `localStorage['dilation-timer:dev-cloud']`.

## To do

2. **iCloud Drive (iPhone and iPad).** A small Swift plugin of our own, like `PurchasesPlugin`. It follows Apple's iCloud document
   guidance: files in the app's iCloud container (the iCloud capability and a container id, `iCloud.com.simonekittenz.dilationtimer`,
   in the developer account and the entitlements), read and written through `NSFileCoordinator` (`UIDocument` does this for free),
   the other phones' files found with an `NSMetadataQuery` (and downloaded before they are read), and any `NSFileVersion`
   conflicts resolved and removed. In the container's data scope, so the files stay out of the Files app. Needs two real phones on
   one Apple ID through TestFlight. Update the privacy page.
3. **Google Drive (Android and the website).** The app's hidden data folder in Drive (`drive.appdata`, a non-sensitive scope, so no
   Google verification is needed). Android: `AuthorizationClient` from `play-services-auth`, in a plugin of our own; two OAuth
   clients, because the GitHub APK and the Play build are signed with different keys. Web: Google's sign-in script and the Drive
   REST API from the browser. Needs a Google Cloud project with a consent screen and a support email. Re-check the Play data safety
   form before the Play build gets it.
4. Possibly: Google Drive on the iPhone too, so an iPhone and an Android phone can share one history.
