import type { SyncProvider } from './syncEngine';

/**
 * The small native plugin that keeps the sync files in the person's iCloud Drive (see ios/App/App/ICloudSyncPlugin.swift and
 * docs/sync.md). It exists only inside the iPhone app.
 */
export interface ICloudPlugin {
	/** What is in the way, in words for the person, or an empty text when nothing is. */
	problem(): Promise<{ problem: string }>;
	list(): Promise<{ files: string[] }>;
	write(options: { deviceId: string; text: string }): Promise<void>;
}

let injected: ICloudPlugin | undefined;
let loaded: Promise<{ plugin: ICloudPlugin }> | null = null;

/** Tests swap in a fake plugin; `undefined` resets. */
export function setICloudForTests(p: ICloudPlugin | undefined) {
	injected = p;
	loaded = null;
}

// A Capacitor plugin answers to every property name, `then` included, so it is only ever passed around
// inside a little wrapper object (see nativeAudio.ts).
function getPlugin(): Promise<{ plugin: ICloudPlugin }> {
	if (injected) return Promise.resolve({ plugin: injected });
	loaded ??= import('@capacitor/core').then(({ registerPlugin }) => ({
		plugin: registerPlugin<ICloudPlugin>('ICloudSync')
	}));
	return loaded;
}

export const icloudProvider: SyncProvider = {
	id: 'icloud',
	label: 'iCloud Drive',
	problem: async () => {
		const { plugin } = await getPlugin();
		return (await plugin.problem()).problem || null;
	},
	list: async () => {
		const { plugin } = await getPlugin();
		return (await plugin.list()).files;
	},
	write: async (deviceId, text) => {
		const { plugin } = await getPlugin();
		await plugin.write({ deviceId, text });
	}
};
