/**
 * Where error reports and basic counts go (see telemetry.ts). Both are public identifiers that every copy of the app
 * sends from the phone, not secrets. While they are empty nothing is sent.
 *
 *  - Sentry: the project's DSN, `https://<key>@<host>/<project id>` (Sentry → Project settings → Client Keys).
 *  - TelemetryDeck: the organization's namespace and the app's ID (dashboard.telemetrydeck.com).
 */
export const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN ?? '';
export const TELEMETRYDECK = {
	namespace: import.meta.env.VITE_TELEMETRYDECK_NAMESPACE ?? '',
	appID: import.meta.env.VITE_TELEMETRYDECK_APP_ID ?? ''
};
