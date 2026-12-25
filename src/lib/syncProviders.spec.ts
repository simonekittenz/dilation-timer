import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { availableProviders, providerById } from './syncProviders';

beforeEach(() => {
	vi.stubEnv('VITE_GOOGLE_IOS_CLIENT_ID', '');
	vi.stubEnv('VITE_CLOUDKIT_ENVIRONMENT', '');
	vi.stubEnv('VITE_CLOUDKIT_API_TOKEN', '');
});
afterEach(() => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
});

function fakeStorage(start: Record<string, string> = {}) {
	const data = { ...start };
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => data[k] ?? null,
		setItem: (k: string, v: string) => void (data[k] = v)
	});
	return data;
}

describe('the places to sync to', () => {
	it('has the pretend one while developing, besides the real ones', () => {
		expect(availableProviders().map((p) => p.id)).toEqual(['dev', 'gdrive']);
		expect(providerById('dev')?.id).toBe('dev');
		expect(providerById('icloud')).toBeUndefined();
		expect(providerById(null)).toBeUndefined();
	});

	it('keeps existing iPhone sync without CloudKit configuration', () => {
		vi.stubGlobal('window', { Capacitor: { getPlatform: () => 'ios' } });
		expect(availableProviders().map((p) => p.id)).toEqual(['dev', 'icloud']);
		vi.stubGlobal('window', { Capacitor: { getPlatform: () => 'android' } });
		expect(availableProviders().map((p) => p.id)).not.toContain('icloud');
	});

	it('needs the iOS client before offering Google Drive on iPhone', () => {
		vi.stubGlobal('window', { Capacitor: { getPlatform: () => 'android' } });
		expect(availableProviders().map((p) => p.id)).toEqual(['dev', 'gdrive']);
		vi.stubGlobal('window', {});
		expect(availableProviders().map((p) => p.id)).toEqual(['dev', 'gdrive']);
		vi.stubGlobal('window', { Capacitor: { getPlatform: () => 'ios' } });
		expect(availableProviders().map((p) => p.id)).not.toContain('gdrive');
	});

	it('offers both configured services on iPhone and web, and only Google on Android', () => {
		vi.stubEnv('VITE_GOOGLE_IOS_CLIENT_ID', 'ios-client');
		vi.stubEnv('VITE_CLOUDKIT_ENVIRONMENT', 'development');
		vi.stubEnv('VITE_CLOUDKIT_API_TOKEN', 'example');
		for (const platform of ['web', 'ios', 'android']) {
			vi.stubGlobal('window', { Capacitor: { getPlatform: () => platform } });
			const ids = availableProviders()
				.map((p) => p.id)
				.sort();
			expect(ids).toEqual(platform === 'android' ? ['dev', 'gdrive'] : ['dev', 'gdrive', 'icloud']);
		}
	});

	it('keeps each phone’s file apart, and lists them all', async () => {
		fakeStorage();
		const dev = providerById('dev');
		await dev?.write('a', 'one');
		await dev?.write('b', 'two');
		await dev?.write('a', 'three');
		expect(await dev?.list()).toEqual(['three', 'two']);
	});

	it('lists nothing when its storage is empty or broken', async () => {
		fakeStorage();
		expect(await providerById('dev')?.list()).toEqual([]);
		fakeStorage({ 'dilation-timer:dev-cloud': '{{' });
		expect(await providerById('dev')?.list()).toEqual([]);
		fakeStorage({ 'dilation-timer:dev-cloud': '5' });
		expect(await providerById('dev')?.list()).toEqual([]);
	});
});
