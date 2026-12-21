import { afterEach, describe, expect, it, vi } from 'vitest';
import { setGoogleAuthForTests } from './googleAndroid';

// as it will be once the Google Cloud project exists
vi.mock('./googleConfig', () => ({ GOOGLE_DRIVE_READY: true, GOOGLE_WEB_CLIENT_ID: 'web-client' }));

afterEach(() => vi.unstubAllGlobals());

describe('Google Drive, once it is switched on', () => {
	it('is on the website, and a quiet sync never opens a sign-in window', async () => {
		vi.stubGlobal('window', {});
		const { availableProviders } = await import('./syncProviders');
		const { NeedsSignIn } = await import('./syncEngine');
		const drive = availableProviders().find((p) => p.id === 'gdrive');
		expect(drive?.label).toBe('Google Drive');
		await expect(drive?.list()).rejects.toBeInstanceOf(NeedsSignIn);
	});

	it('is in the Android app, with the token from Google Play services, loading its code only when used', async () => {
		vi.stubGlobal('window', { Capacitor: { getPlatform: () => 'android' } });
		const { availableProviders } = await import('./syncProviders');
		expect(availableProviders().map((p) => p.id)).toEqual(['dev', 'gdrive']);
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
});
