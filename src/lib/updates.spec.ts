import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { at } from './arrays';

// updates.svelte.ts is the Android app asking GitHub whether a newer version exists. The
// Google Play build of the app must never do that: Play updates it, and the notice would point
// at a downloadable file that Play users have no use for.
describe('the self-update check', () => {
	let fetchSpy: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		vi.resetModules();
		fetchSpy = vi.fn(async () => ({ ok: false, json: async () => ({}) }));
		vi.stubGlobal('fetch', fetchSpy);
		vi.stubGlobal('window', {
			Capacitor: { getPlatform: () => 'android', isNativePlatform: () => true }
		});
		vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	});

	it('asks GitHub in the normal Android app', async () => {
		vi.stubEnv('VITE_PLAY', '0');
		const { updates } = await import('./updates.svelte');
		updates.start();
		await Promise.resolve();
		expect(fetchSpy).toHaveBeenCalledTimes(1);
		expect(String(at(fetchSpy.mock.calls, 0)[0])).toContain('api.github.com/repos/simonekittenz');
	});

	it('shares a check with startup and can retry after an offline check', async () => {
		vi.stubEnv('VITE_PLAY', '0');
		const { updates } = await import('./updates.svelte');
		updates.start();
		expect(await updates.check()).toBe(false);
		expect(fetchSpy).toHaveBeenCalledTimes(2); // GitHub and the fallback, once each
		fetchSpy.mockResolvedValueOnce(Response.error()).mockResolvedValueOnce(
			Response.json({
				android: { version: '99.0', versionCode: 999, file: '/downloads/Dilation-timer.apk' }
			})
		);
		expect(await updates.check()).toBe(true);
		expect(updates.available?.version).toBe('99.0');
		updates.dismiss();
		expect(updates.showBanner).toBe(false);
		expect(updates.available?.version).toBe('99.0');
	});

	it('never asks, and never shows a notice, in the Google Play build', async () => {
		vi.stubEnv('VITE_PLAY', '1');
		const { updates } = await import('./updates.svelte');
		updates.start();
		await updates.check();
		expect(fetchSpy).not.toHaveBeenCalled();
		expect(updates.available).toBeNull();
		expect(updates.showBanner).toBe(false);
	});
});
