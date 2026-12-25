import { GOOGLE_WEB_CLIENT_ID } from './googleConfig';
import { icloudProvider, mirroredICloud } from './icloud';
import { nativePlatform } from './platform';
import { STORAGE_KEYS } from './storageKeys';
import type { SyncProvider } from './syncEngine';

/**
 * The development server has a pretend place in the browser's own storage, so the screen and the whole round can be tried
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
	const platform = nativePlatform();
	const client = platform === 'ios' ? import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID : undefined;
	const environment = import.meta.env.VITE_CLOUDKIT_ENVIRONMENT;
	const apple = environment === 'development' || environment === 'production';
	if (platform === 'ios') places.push(apple ? mirroredICloud : icloudProvider);
	if (platform === 'android' || client) {
		places.push(googleDrive(async (i) => (await import('./googleNative')).nativeToken(i, client)));
	}
	if (platform === 'web' && GOOGLE_WEB_CLIENT_ID) {
		places.push(
			googleDrive(async (i) => (await import('./googleWeb')).webToken(GOOGLE_WEB_CLIENT_ID, i))
		);
	}
	if (platform === 'web' && apple && import.meta.env.VITE_CLOUDKIT_API_TOKEN) {
		const load = () => import('./cloudKitWeb');
		places.push({
			id: 'icloud',
			label: 'iCloud',
			problem: async () => (await load()).signIn(),
			list: async () => (await load()).list(),
			write: async (id, text) => (await load()).write(id, text)
		});
	}
	// while developing the pretend one comes first, so the screens and the tests use it and never open a real sign-in
	if (import.meta.env.DEV) places.unshift(devProvider);
	return places;
}

export const providerById = (id: string | null): SyncProvider | undefined =>
	availableProviders().find((p) => p.id === id);
