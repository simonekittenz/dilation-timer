/**
 * The OAuth client id of the website in the Google Cloud project (see docs/sync.md). It is public by design (it is sent to
 * Google from every visitor's browser), not a secret. Empty until the project exists: the website has no Google Drive sync
 * until then. The Android app needs no id here: Google matches it by its package name and signing key.
 */
export const GOOGLE_WEB_CLIENT_ID = '';
