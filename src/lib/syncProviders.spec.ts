import { afterEach, describe, expect, it, vi } from 'vitest';
import { setGoogleAuthForTests } from './googleAndroid';
import { availableProviders, providerById } from './syncProviders';

afterEach(() => vi.unstubAllGlobals());

function fakeStorage(start: Record<string, string> = {}) {
	const data = { ...start };
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => data[k] ?? null,
		setItem: (k: string, v: string) => void (data[k] = v)
	});
	return data;
}

describe('the places to sync to', () => {
	it('has only the pretend one while developing, and none in the real apps yet', () => {
		expect(availableProviders().map((p) => p.id)).toEqual(['dev']);
		expect(providerById('dev')?.id).toBe('dev');
		expect(providerById('icloud')).toBeUndefined();
		expect(providerById(null)).toBeUndefined();
	});

	it('has iCloud Drive in the iPhone app only', () => {
		vi.stubGlobal('window', { Capacitor: { getPlatform: () => 'ios' } });
		expect(availableProviders().map((p) => p.id)).toEqual(['icloud', 'dev']);
		vi.stubGlobal('window', { Capacitor: { getPlatform: () => 'android' } });
		expect(availableProviders().map((p) => p.id)).not.toContain('icloud');
	});

	it('has Google Drive in the Android app, and on the website only with a client id', () => {
		vi.stubGlobal('window', { Capacitor: { getPlatform: () => 'android' } });
		expect(availableProviders().map((p) => p.id)).toEqual(['gdrive', 'dev']);
		vi.stubGlobal('window', {});
		expect(availableProviders().map((p) => p.id)).toEqual(['dev']);
	});

	it('reaches Google Drive in the Android app with the token from Google Play services, loading it only when used', async () => {
		vi.stubGlobal('window', { Capacitor: { getPlatform: () => 'android' } });
		setGoogleAuthForTests({ token: () => Promise.resolve({ token: 'abc' }) });
		const calls: string[] = [];
		vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
			calls.push(`${init?.method ?? 'GET'} ${String(url).split('?')[0]}`);
			return Promise.resolve(Response.json({ files: [], id: 'made' }));
		});
		const drive = availableProviders().find((p) => p.id === 'gdrive');
		expect(await drive?.problem?.()).toBeNull();
		expect(await drive?.list()).toEqual([]);
		await drive?.write('phone-1', 'text');
		expect(calls).toContain('POST https://www.googleapis.com/upload/drive/v3/files');
		setGoogleAuthForTests(undefined);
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
