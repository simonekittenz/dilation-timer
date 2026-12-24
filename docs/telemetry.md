# Error reports and counts in the apps

The iPhone and Android apps (not the website, not the web version) send the developer **error messages** and a few
**anonymous counts**, so a bug someone hits can be found. It is on unless the person turns it off in **Settings → Your
data → Help me fix bugs** (`Settings.diagnostics`, kept on the phone, never synced), and it does nothing until the two
services below are filled in. The code is `src/lib/telemetry.ts`. It uses plain web requests, no SDK, so no code from
either service runs in the app and there is no new dependency.

## What leaves the phone

| What     | Where         | Contents                                                                                                                                                                                                                                                                                                                            |
| -------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An error | Sentry        | Its message (cleaned of addresses with queries, e-mail addresses and long numbers, 300 characters), the code file names and line numbers, which part of the app (`where`, like `purchases.buy`), app version, platform, system (iOS 18.2; Android 15 and the phone model). Once per launch for the same error, at most ten a launch |
| A count  | TelemetryDeck | Only its name (`App.opened`, `Session.started`, `Session.finished`, `Purchase.completed`), the app version, platform, system, and a random install number made on the phone                                                                                                                                                         |

Never: the schedule, dates, history, check-in answers or notes, dilators, anything typed, location. Turning sharing off
stops everything at once and deletes the random install number (turning it on again makes a new one). Nothing is stored
offline or retried: a report made without a connection is lost.

Errors come from: the App Store plugin (`purchases.products`, `.buy`, `.restore`, `.owned`; the iPhone plugin's messages
include StoreKit's own error, like `[SKErrorDomain 2]`), and anything nobody caught (`uncaught`, `rejected`). When the App
Store answers with fewer products than the app asks for (what a product that is not yet for sale looks like) that is
reported too, with the ids that are missing.

## Setting it up (once)

1. **Sentry** (sentry.io, free plan): create a project (platform: Browser JavaScript). Copy its DSN (Project settings →
   Client Keys) into `SENTRY_DSN` in `src/lib/telemetryConfig.ts`. It is a public identifier, not a secret. Errors show
   under Issues, with the `where`, `platform` and `code` tags. They are minified, so a stack shows chunk files and lines;
   the message and `where` are what matter.
2. **TelemetryDeck** (telemetrydeck.com): create an app. Put the organization's namespace and the app's ID in `TELEMETRYDECK`
   in the same file. Signals appear under the app's dashboard (events use the Ingest API v3).
3. Release as usual. Look at both dashboards a few days after.

## The store forms

- **App Store**: App Privacy answers are in [app-store.md](app-store.md) (Device ID, Product Interaction and Other Diagnostic
  Data; none linked to identity, none for tracking). `ios/App/App/PrivacyInfo.xcprivacy` says the same.
- **Google Play**: Data safety answers are in [play-store.md](play-store.md).
- The privacy page (`src/lib/legal/PrivacyText.svelte`) says what is sent, and Today shows a one-time heads-up
  (`DiagnosticsNotice.svelte`) so nobody is surprised.

## Adding something

A new report or count is a call to `reportError(error, 'where')` or `signal('Name')`. Never pass the person's data. The
test in `telemetry.spec.ts` that lists the keys of a count must keep passing.
