import { GOOGLE_DRIVE_READY, GOOGLE_WEB_CLIENT_ID } from './googleConfig';
import { icloudProvider } from './icloud';
import { nativePlatform } from './platform';
import { STORAGE_KEYS } from './storageKeys';
import type { SyncProvider } from './syncEngine';

/**
 * The places a person can keep their sync files. iCloud Drive is in the iPhone app (nothing syncs until the person turns it on, in
 * the first-run questions or in Settings). Google Drive is in the Android app, and on the website once it has a Google client id
 * (googleConfig.ts). The development server has a pretend place in the browser's own storage, so the screen and the whole round can be tried
 * without any account.
 */
const DEV_FILES = STORAGE_KEYS.devCloud;

function readDevFiles(): Record<string, string> {
	try {
		const parsed: unknown = JSON.parse(localStorage.getItem(DEV_FILES) ?? '{}');
		return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {};
	} catch {
		return {};
	}
}

const devProvider: SyncProvider = {
	id: 'dev',
	label: 'a pretend cloud (development only)',
	list: () => Promise.resolve(Object.values(readDevFiles())),
	write: (deviceId, text) => {
		localStorage.setItem(DEV_FILES, JSON.stringify({ ...readDevFiles(), [deviceId]: text }));
		return Promise.resolve();
	}
};

/**
 * Google Drive, loaded only when it is used, so the code that talks to Google is not part of what every visit downloads first.
 * `token` is asked for in the same way.
 */
function googleDrive(token: (interactive: boolean) => Promise<string>): SyncProvider {
	let real: Promise<SyncProvider> | null = null;
	const drive = () => (real ??= import('./drive').then((m) => m.createDriveProvider({ token })));
	return {
		id: 'gdrive',
		label: 'Google Drive',
		problem: async () => (await drive()).problem?.() ?? null,
		list: async () => (await drive()).list(),
		write: async (deviceId, text) => (await drive()).write(deviceId, text)
	};
}

/** The places this app can sync to right now. */
export function availableProviders(): SyncProvider[] {
	const places: SyncProvider[] = [];
	if (nativePlatform() === 'ios') places.push(icloudProvider);
	const platform = nativePlatform();
	if (platform === 'android' && GOOGLE_DRIVE_READY) {
		places.push(googleDrive(async (i) => (await import('./googleAndroid')).androidToken(i)));
	}
	if (platform === 'web' && GOOGLE_DRIVE_READY && GOOGLE_WEB_CLIENT_ID) {
		places.push(
			googleDrive(async (i) => (await import('./googleWeb')).webToken(GOOGLE_WEB_CLIENT_ID, i))
		);
	}
	// while developing the pretend one comes first, so the screens and the tests use it and never open a real sign-in
	if (import.meta.env.DEV) places.unshift(devProvider);
	return places;
}

export const providerById = (id: string | null): SyncProvider | undefined =>
	availableProviders().find((p) => p.id === id);
