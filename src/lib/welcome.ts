import { STORAGE_KEYS } from './storageKeys';

export type Platform = 'android' | 'ios' | 'desktop';

/** Which kind of device this is, from the browser's own description of itself. */
export function detectPlatform(userAgent: string, maxTouchPoints = 0): Platform {
	if (/android/i.test(userAgent)) return 'android';
	if (/iphone|ipad|ipod/i.test(userAgent)) return 'ios';
	// iPadOS pretends to be a Mac; a "Mac" with a touch screen is an iPad
	if (/macintosh/i.test(userAgent) && maxTouchPoints > 1) return 'ios';
	return 'desktop';
}

/**
 * The phone apps and the installed web app are opened at the front page's address, and belong in the app. Everyone else
 * who comes to the front page (dilation.site) sees the website, whether or not they have used the app before.
 */
export function belongsInApp(c: { native: boolean; standalone: boolean }): boolean {
	return c.native || c.standalone;
}

const KEY = STORAGE_KEYS.welcome;

export function hasSeenWelcome(): boolean {
	try {
		return localStorage.getItem(KEY) !== null;
	} catch {
		return false;
	}
}

/** This browser has used the web version before: it has saved data, or a choice was made on the get-the-app page. */
export function hasUsedWebApp(): boolean {
	try {
		return localStorage.getItem(STORAGE_KEYS.store) !== null || hasSeenWelcome();
	} catch {
		return false;
	}
}

export function markWelcomeSeen(choice: 'web' | 'android' | 'ios') {
	try {
		localStorage.setItem(KEY, choice);
	} catch {
		// private mode: they'll just see the page again
	}
}

/** Installed to the home screen (Android/desktop `display-mode`, or iOS's older `navigator.standalone`). */
export function isStandalonePwa(): boolean {
	if (typeof window === 'undefined') return false;
	const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
	return iosStandalone || !!window.matchMedia?.('(display-mode: standalone)').matches;
}

export interface AndroidRelease {
	file: string;
	version: string;
	sizeBytes: number;
	sha256: string;
	builtAt: string;
}

/** The App Store's id for this app, as in `apps.apple.com/app/id…` and App Store Connect's address. */
export const APP_STORE_ID = '6828830828';

/** This app's page on the App Store. This short form sends people to their own country's store. */
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

/** Joining the closed test requires the group and the Play opt-in, in that order. */
export const PLAY_TEST_URL = 'https://dilation.site/testers';

/** This app's page on Google Play, once it has been published. */
export const PLAY_STORE_URL =
	'https://play.google.com/store/apps/details?id=com.simonekittenz.dilationtimer';

/**
 * The Play Store address to offer, or null while the app isn't there yet. It is set by adding
 * `"playUrl"` to the android entry of appRelease.json; anything but this app's own Play page is
 * ignored, so a typo can't send people somewhere else.
 */
export function playStoreUrl(release: object): string | null {
	const url = (release as { playUrl?: unknown }).playUrl;
	return typeof url === 'string' && url.startsWith(PLAY_STORE_URL) ? url : null;
}

export function describeDownload(r: AndroidRelease, locale?: string): string {
	const mb = `${(r.sizeBytes / 1e6).toFixed(1)} MB`;
	const date = new Date(r.builtAt).toLocaleDateString(locale, {
		day: 'numeric',
		month: 'short',
		year: 'numeric'
	});
	return `${mb} · v${r.version} · ${date}`;
}
