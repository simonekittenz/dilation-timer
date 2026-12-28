# Error reports and counts in the apps

The iPhone and Android apps (not the website, not the web version) send the developer **error messages** and a few
**anonymous counts**, so a bug someone hits can be found. It is on unless the person turns it off in **Settings → Your
data → Help me fix bugs** (`Settings.diagnostics`, kept on the phone, never synced). Each service works independently
once configured. The code is `src/lib/telemetry.ts`. It uses plain web requests, no SDK, so no code from
either service runs in the app and there is no new dependency.

## What leaves the phone

| What     | Where         | Contents                                                                                                                                                                                                                                                                                                                            |
| -------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An error | Sentry        | Its message (cleaned of addresses with queries, e-mail addresses and long numbers, 300 characters), the code file names and line numbers, which part of the app (`where`, like `purchases.buy`), app version, platform, system (iOS 18.2; Android 15 and the phone model). Once per launch for the same error, at most ten a launch |
| A count  | TelemetryDeck | Its name (`App.opened`, `Session.started`, `Session.finished`, `Purchase.completed`), app version and build, platform and OS version, maker, brand, hardware model, logical screen size and scale, sender version, and random install and launch numbers                                                                            |

`App.opened` also carries `Feature.*` parameters (`src/lib/featureUse.ts`): `on` or `off` for check-ins, reminders, syncing, the
swap countdown and clock, smart timer, keep going on the last dilator, start screen, celebrations, streak, own swap times,
and per platform the lock screen timer and ring-like-an-alarm (Android) or a chosen sound pack (iPhone). Only on or off,
never a value, time, name or answer. In TelemetryDeck, count unique users of `App.opened` filtered by, say, `Feature.checkin`
is `on` (or group by it). A phone is counted by its latest launch, so a person who changed a setting shows up after the next
start. To add a flag, add it to `featuresInUse` and its spec. Don't send anything but `on` or `off`.

On Android, errors also include the WebView major version when available. The raw user agent isn't copied into the report.
On iPhone, use the iOS version for WebKit compatibility. The standalone compatibility page sends no reports.

Never: the schedule, dates, history, check-in answers or notes, dilators, anything typed, location. Turning sharing off
stops everything at once and deletes the random install number (turning it on again makes a new one). Nothing is stored
offline or retried: a report made without a connection is lost.

### Device and version charts

The app sends [Ingest v3](https://docs.telemetrydeck.com/ingest/v3/) events with flat `TelemetryDeck.Device.*`,
`TelemetryDeck.AppInfo.*` and `TelemetryDeck.SDK.*` parameters. `DilationTimerHTTP` identifies our own sender. Existing charts
can still use `App.platform`, `App.version` and `App.os`. `Device.manufacturer` is separate from the marketed brand.
Screen width and height are in logical units; multiply by the scale factor for pixels. iPhones report a model code such
as `iPhone16,2`, not the owner's name for the phone. No hardware ID, location, locale or time zone is requested.

When counts are enabled the first event waits for `DeviceMetricsPlugin` to read the installed build and hardware details.
Turning sharing off discards pending events. Check **Metrics → Devices** and **Versions** for a date range after installing
the updated apps. Earlier events have only the custom fields and cannot supply missing model data.

Errors come from: the App Store plugin (`purchases.products`, `.buy`, `.restore`, `.owned`; the iPhone plugin's messages
include StoreKit's own error, like `[SKErrorDomain 2]`), and anything nobody caught (`uncaught`, `rejected`). When the App
Store answers with fewer products than the app asks for (what a product that is not yet for sale looks like) that is
reported too, with the ids that are missing.

## Chasing a purchase problem

Everything that can go wrong around the sound packs is visible, so start with these (Sentry tag `where`, or the TelemetryDeck
funnel):

| You see                                                             | It usually means                                                                                                |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `purchases.products` "priced 0 of 3 products", `missing` ids        | No usable prices. Check product IDs, approval, storefront availability and the Paid Apps Agreement.             |
| `purchases.buy` "doesn't know this product yet"                     | The same, found at the moment of buying                                                                         |
| `purchases.buy` / `.restore` / `.products` with `[SKErrorDomain n]` | StoreKit's own error: the domain and number say which one                                                       |
| tag `canMakePayments: false`                                        | Screen Time or a parental limit blocks purchases on that phone                                                  |
| tag `environment`: `sandbox` / `production` / `xcode`               | Where the app came from. A product that works in `sandbox` (TestFlight) and not in `production` is not live yet |
| tag `storefront`                                                    | The country's App Store: a product has to be available there (Pricing and Availability in App Store Connect)    |
| `purchases.afterBuy` "Purchased, but ... not owned"                 | The App Store took the payment but the entitlement did not show: the app asks again when the screen next opens  |
| `purchases.owned` "products this app does not know"                 | The App Store lists a product id this build does not recognise (`unknown` tag)                                  |
| `purchases.owned` / `.restore` "Some purchases do not count"        | A refunded purchase, or one that failed Apple's signature check                                                 |

TelemetryDeck counts product lookups: `Packs.shown` (all three products priced) or `Packs.unavailable`,
then `Purchase.started` → `Purchase.completed` / `.cancelled` / `.pending` / `.buyFailed`, and `Purchase.restored` /
`.restoreEmpty` / `.restoreFailed`. Lookups also happen at launch and after a purchase. `Packs.shown` is not a screen view.

## Setting it up (once)

1. **Sentry** (sentry.io, free plan): create a project (platform: Browser JavaScript). Copy its DSN (Project settings →
   Client Keys) into `VITE_SENTRY_DSN` in the ignored root `.env` on each build machine. Turn on **Prevent Storing of IP Addresses**
   and add the Advanced Data Scrubbing rule `[Remove] [Anything] from [$user.geo.**]` to remove inferred locations too. Errors show
   under Issues, with the `where`, `platform` and `code` tags. They are minified, so a stack shows chunk files and lines;
   the message and `where` are what matter.
2. **TelemetryDeck** (telemetrydeck.com): create an app. Set `VITE_TELEMETRYDECK_NAMESPACE` and `VITE_TELEMETRYDECK_APP_ID`
   in the same `.env` before building. Development events appear in Test Mode on the app's dashboard (Ingest API v3).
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
