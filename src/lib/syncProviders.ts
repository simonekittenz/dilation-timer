import { icloudProvider } from './icloud';
import { nativePlatform } from './platform';
import { STORAGE_KEYS } from './storageKeys';
import type { SyncProvider } from './syncEngine';

/**
 * The places a person can keep their sync files. iCloud Drive is in the iPhone app (nothing syncs until the person turns it on, in
 * the first-run questions or in Settings). Google Drive (Android and the website) is to come. The development server has a pretend place in the browser's own storage, so the screen and the whole round can be tried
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

/** The places this app can sync to right now. */
export function availableProviders(): SyncProvider[] {
	const places: SyncProvider[] = [];
	if (nativePlatform() === 'ios') places.push(icloudProvider);
	if (import.meta.env.DEV) places.push(devProvider);
	return places;
}

export const providerById = (id: string | null): SyncProvider | undefined =>
	availableProviders().find((p) => p.id === id);
