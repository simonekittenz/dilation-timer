import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetGoogleWebForTests, webToken } from './googleWeb';
import { NeedsSignIn, PlaceProblem } from './syncEngine';

type Config = {
	client_id: string;
	scope: string;
	callback: (r: { access_token?: string; expires_in?: number }) => void;
	error_callback: (e: { type?: string }) => void;
};

/** Google's sign-in script, as far as the page can tell. */
function stubGoogle(answer: (config: Config) => void) {
	const requested: unknown[] = [];
	const google = {
		accounts: {
			oauth2: {
				initTokenClient: (config: Config) => ({
					requestAccessToken: (o: unknown) => {
						requested.push(o);
						answer(config);
					}
				})
			}
		}
	};
	vi.stubGlobal('window', { google });
	return requested;
}

beforeEach(() => forgetGoogleWebForTests());
afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe('signing in to Google on the website', () => {
	it('needs a tap when there is no token yet, and loads nothing before that', async () => {
		const added: unknown[] = [];
		vi.stubGlobal('window', {});
		vi.stubGlobal('document', { head: { append: (t: unknown) => added.push(t) } });
		await expect(webToken('client', false)).rejects.toBeInstanceOf(NeedsSignIn);
		expect(added).toHaveLength(0);
	});

	it('gets a token from Google for the app folder only, and keeps it until it runs out', async () => {
		let asked = 0;
		const requested = stubGoogle((c) => {
			asked++;
			expect(c).toMatchObject({
				client_id: 'client',
				scope: 'https://www.googleapis.com/auth/drive.appdata'
			});
			c.callback({ access_token: 'abc', expires_in: 3600 });
		});
		expect(await webToken('client', true)).toBe('abc');
		expect(requested).toEqual([{ prompt: '' }]);
		expect(await webToken('client', false)).toBe('abc');
		expect(await webToken('client', true)).toBe('abc');
		expect(asked).toBe(1);
	});

	it('asks again once the token is about to run out', async () => {
		vi.useFakeTimers();
		let n = 0;
		stubGoogle((c) => c.callback({ access_token: `t${++n}`, expires_in: 3600 }));
		expect(await webToken('client', true)).toBe('t1');
		vi.setSystemTime(Date.now() + 3600 * 1000 - 30_000);
		await expect(webToken('client', false)).rejects.toBeInstanceOf(NeedsSignIn);
		expect(await webToken('client', true)).toBe('t2');
	});

	it('says what to do when the window was closed, could not open, or gave no access', async () => {
		stubGoogle((c) => c.error_callback({ type: 'popup_closed' }));
		await expect(webToken('c', true)).rejects.toThrow('closed');
		forgetGoogleWebForTests();
		stubGoogle((c) => c.error_callback({ type: 'popup_failed_to_open' }));
		await expect(webToken('c', true)).rejects.toThrow('pop-ups');
		forgetGoogleWebForTests();
		stubGoogle((c) => c.callback({}));
		await expect(webToken('c', true)).rejects.toBeInstanceOf(PlaceProblem);
	});

	it('loads Google’s script when asked, and reports a script that cannot load', async () => {
		const tag: { src?: string; onload?: () => void; onerror?: () => void } = {};
		const win: { google?: unknown } = {};
		vi.stubGlobal('window', win);
		vi.stubGlobal('document', {
			createElement: () => tag,
			head: {
				append: () => {
					win.google = {
						accounts: {
							oauth2: {
								initTokenClient: (c: Config) => ({
									requestAccessToken: () => c.callback({ access_token: 'x', expires_in: 60 })
								})
							}
						}
					};
					tag.onload?.();
				}
			}
		});
		expect(await webToken('c', true)).toBe('x');
		expect(tag.src).toBe('https://accounts.google.com/gsi/client');

		forgetGoogleWebForTests();
		const broken: { onerror?: () => void } = {};
		vi.stubGlobal('window', {});
		vi.stubGlobal('document', {
			createElement: () => broken,
			head: { append: () => broken.onerror?.() }
		});
		await expect(webToken('c', true)).rejects.toThrow("Couldn't reach Google");
	});

	it('says so when the script loaded but is not what it should be', async () => {
		const tag: { onload?: () => void } = {};
		vi.stubGlobal('window', {});
		vi.stubGlobal('document', {
			createElement: () => tag,
			head: { append: () => tag.onload?.() }
		});
		await expect(webToken('c', true)).rejects.toThrow('could not be loaded');
	});
});
