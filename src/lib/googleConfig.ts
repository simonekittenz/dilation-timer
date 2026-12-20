/**
 * Google Drive sync is built but switched off until the Google Cloud project exists (see docs/sync.md): without its OAuth clients
 * the sign-in cannot work, and a button that cannot work should not be in anyone's app. Switch this on in the commit that adds the
 * website's client id below, and put the Google Drive paragraph back on the privacy page (the text is in docs/sync.md).
 */
export const GOOGLE_DRIVE_READY = false;

/**
 * The OAuth client id of the website in the Google Cloud project (see docs/sync.md). It is public by design (it is sent to
 * Google from every visitor's browser), not a secret. Empty until the project exists: the website has no Google Drive sync
 * until then. The Android app needs no id here: Google matches it by its package name and signing key.
 */
export const GOOGLE_WEB_CLIENT_ID = '';
