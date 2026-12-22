import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	APP_STORE_ID,
	APP_STORE_URL,
	PLAY_STORE_URL,
	describeDownload,
	detectPlatform,
	belongsInApp,
	hasUsedWebApp,
	playStoreUrl
} from './welcome';

const UA = {
	pixel:
		'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
	iphone:
		'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
	ipadAsMac:
		'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
	mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
	windows:
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
};

describe('detectPlatform', () => {
	it('recognises phones, tablets and computers', () => {
		expect(detectPlatform(UA.pixel)).toBe('android');
		expect(detectPlatform(UA.iphone)).toBe('ios');
		expect(detectPlatform(UA.ipadAsMac, 5)).toBe('ios'); // iPad pretending to be a Mac
		expect(detectPlatform(UA.mac, 0)).toBe('desktop'); // a real Mac has no touch screen
		expect(detectPlatform(UA.windows)).toBe('desktop');
		expect(detectPlatform('')).toBe('desktop');
	});
});

describe('belongsInApp', () => {
	it('sends the phone apps and the installed web app on into the app', () => {
		expect(belongsInApp({ native: true, standalone: false })).toBe(true);
		expect(belongsInApp({ native: false, standalone: true })).toBe(true);
	});

	it('leaves everyone else on the welcome page, whether or not they used the app before', () => {
		expect(belongsInApp({ native: false, standalone: false })).toBe(false);
	});
});

describe('describeDownload', () => {
	it('summarises the file in plain words', () => {
		const text = describeDownload(
			{
				file: '/x.apk',
				version: '1.0',
				sizeBytes: 5_700_000,
				sha256: '',
				builtAt: '2026-10-18T10:00:00Z'
			},
			'en-GB'
		);
		expect(text).toBe('5.7 MB · v1.0 · 18 Oct 2026');
	});
});

describe('playStoreUrl', () => {
	it('is null until the app is on Google Play (nothing is set yet)', () => {
		expect(playStoreUrl({})).toBeNull();
		expect(playStoreUrl({ playUrl: undefined })).toBeNull();
	});

	it("accepts this app's own Play Store page", () => {
		expect(playStoreUrl({ playUrl: PLAY_STORE_URL })).toBe(PLAY_STORE_URL);
		expect(PLAY_STORE_URL).toBe(
			'https://play.google.com/store/apps/details?id=com.simonekittenz.dilationtimer'
		);
	});

	it('ignores anything else, so a typo can never send people somewhere else', () => {
		for (const bad of [
			'',
			'play.google.com/store/apps/details?id=com.simonekittenz.dilationtimer',
			'http://play.google.com/store/apps/details?id=com.simonekittenz.dilationtimer',
			'https://evil.example/store/apps/details?id=com.simonekittenz.dilationtimer',
			'https://play.google.com/store/apps/details?id=com.someone.else',
			'https://play.google.com.evil.example/store/apps/details?id=com.simonekittenz.dilationtimer',
			42,
			null,
			{}
		])
			expect(playStoreUrl({ playUrl: bad })).toBeNull();
	});
});

describe('App Store link', () => {
	it("is this app's page, which sends people to their own country's store", () => {
		expect(APP_STORE_ID).toBe('6828830828');
		expect(APP_STORE_URL).toBe('https://apps.apple.com/app/id6828830828');
	});
});

describe('hasUsedWebApp', () => {
	afterEach(() => vi.unstubAllGlobals());
	const storage = (items: Record<string, string>) =>
		vi.stubGlobal('localStorage', { getItem: (key: string) => items[key] ?? null });

	it('is true for a browser with saved data, or one that picked something on the get-the-app page', () => {
		storage({ 'dilation-timer:v1': '{}' });
		expect(hasUsedWebApp()).toBe(true);
		storage({ 'dilation-timer:welcome': 'web' });
		expect(hasUsedWebApp()).toBe(true);
	});

	it('is false for a brand-new visitor, and when storage is not there at all', () => {
		storage({});
		expect(hasUsedWebApp()).toBe(false);
		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('private mode');
			}
		});
		expect(hasUsedWebApp()).toBe(false);
	});
});
