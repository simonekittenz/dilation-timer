/**
 * The OAuth client id of the website in the Google Cloud project (`dilation-timer-518419`, see docs/sync.md), for Google Drive
 * sync on the website. It is public by design (it is sent to Google from every visitor's browser), not a secret. The Android
 * app needs no id here: Google matches it by its package name and signing key (an Android client is registered for the GitHub
 * app's key; the Google Play one comes with the Play app signing key). The project also has an iOS client; the iPhone app
 * syncs through iCloud and does not use it.
 */
export const GOOGLE_WEB_CLIENT_ID =
	'507531909994-7e37a6ojlb304gtuq9g5osvp10cl7f7s.apps.googleusercontent.com';
