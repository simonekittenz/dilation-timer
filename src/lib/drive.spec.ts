import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDriveProvider } from './drive';
import { NeedsSignIn, PlaceProblem } from './syncEngine';

interface Stored {
	id: string;
	name: string;
	text: string;
}

/** A little Google Drive: the app's folder, and the calls the app makes to it. */
function fakeDrive(over: { status?: (url: string, method: string) => number | null } = {}) {
	const stored: Stored[] = [];
	const calls: { method: string; url: string; auth: string | null }[] = [];
	let next = 1;
	const idIn = (href: string) => stored.find((f) => href.includes(`/files/${f.id}?`));
	const answer = (status: number, text = '') => Promise.resolve(new Response(text, { status }));

	function download(href: string) {
		const file = idIn(href);
		return answer(file ? 200 : 404, file?.text ?? '');
	}
	function upload(init: RequestInit | undefined) {
		const body = String(init?.body);
		const name = /"name":"([^"]+)"/.exec(body)?.[1] ?? '';
		const text = body.split('\r\n\r\n')[2]?.split('\r\n--')[0] ?? '';
		const file = { id: `id-${next++}`, name, text };
		stored.push(file);
		return Promise.resolve(Response.json({ id: file.id }));
	}
	function replace(href: string, init: RequestInit | undefined) {
		const file = idIn(href);
		if (!file) return answer(404);
		file.text = String(init?.body);
		return Promise.resolve(Response.json({ id: file.id }));
	}

	const fetchFake = (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
		const href = String(url);
		const method = init?.method ?? 'GET';
		const auth = (init?.headers as Record<string, string> | undefined)?.Authorization ?? null;
		calls.push({ method, url: href, auth });
		const forced = over.status?.(href, method);
		if (forced) return answer(forced);
		if (href.includes('alt=media')) return download(href);
		if (method === 'POST') return upload(init);
		if (method === 'PATCH') return replace(href, init);
		return Promise.resolve(Response.json({ files: stored.map(({ id, name }) => ({ id, name })) }));
	};
	return { stored, calls, fetch: fetchFake as typeof fetch };
}

const provider = (drive: ReturnType<typeof fakeDrive>, token = () => Promise.resolve('tok')) =>
	createDriveProvider({ token, fetch: drive.fetch });

describe('Google Drive as a place to sync to', () => {
	it('is called Google Drive', () => {
		const p = provider(fakeDrive());
		expect([p.id, p.label]).toEqual(['gdrive', 'Google Drive']);
	});

	it('makes this phone’s file the first time, in the app’s own folder, and replaces it afterwards', async () => {
		const drive = fakeDrive();
		const p = provider(drive);
		await p.write('phone-1', '{"a":1}');
		expect(drive.stored).toHaveLength(1);
		expect(drive.stored[0]).toMatchObject({
			name: 'dilation-timer-sync-phone-1.json',
			text: '{"a":1}'
		});
		const post = drive.calls.find((c) => c.method === 'POST');
		expect(post?.url).toContain('uploadType=multipart');
		await p.write('phone-1', '{"a":2}');
		expect(drive.stored).toHaveLength(1);
		expect(drive.stored[0]?.text).toBe('{"a":2}');
	});

	it('finds a file made earlier (after the app was restarted) instead of making it again', async () => {
		const drive = fakeDrive();
		await provider(drive).write('phone-1', 'old');
		await provider(drive).write('phone-1', 'new');
		expect(drive.stored).toHaveLength(1);
		expect(drive.stored[0]?.text).toBe('new');
	});

	it('makes the file again when it was deleted from Drive in the meantime', async () => {
		const drive = fakeDrive();
		const p = provider(drive);
		await p.write('phone-1', 'one');
		drive.stored.length = 0;
		await p.write('phone-1', 'two');
		expect(drive.stored.map((f) => f.text)).toEqual(['two']);
	});

	it('lists the text of every sync file, and nothing else', async () => {
		const drive = fakeDrive();
		drive.stored.push(
			{ id: 'a', name: 'dilation-timer-sync-x.json', text: 'one' },
			{ id: 'b', name: 'dilation-timer-sync-y.json', text: 'two' },
			{ id: 'c', name: 'something-else.json', text: 'no' }
		);
		expect(await provider(drive).list()).toEqual(['one', 'two']);
	});

	it('asks for the app folder only, with the token', async () => {
		const drive = fakeDrive();
		await provider(drive).list();
		const first = drive.calls[0];
		expect(first?.url).toContain('spaces=appDataFolder');
		expect(first?.auth).toBe('Bearer tok');
	});

	it('reads every page of files', async () => {
		const pages = [
			{ files: [{ id: 'a', name: 'dilation-timer-sync-x.json' }], nextPageToken: 'more' },
			{ files: [{ id: 'b', name: 'dilation-timer-sync-y.json' }] }
		];
		const texts: Record<string, string> = { a: 'one', b: 'two' };
		const fetchPaged = ((url: string) => {
			if (String(url).includes('alt=media')) {
				return Promise.resolve(
					new Response(texts[/files\/(\w)\?/.exec(String(url))?.[1] ?? ''] ?? '')
				);
			}
			return Promise.resolve(
				Response.json(String(url).includes('pageToken=more') ? pages[1] : pages[0])
			);
		}) as unknown as typeof fetch;
		const p = createDriveProvider({ token: () => Promise.resolve('t'), fetch: fetchPaged });
		expect(await p.list()).toEqual(['one', 'two']);
	});

	it('needs a new sign-in when Google says the token is no good', async () => {
		const drive = fakeDrive({ status: () => 401 });
		await expect(provider(drive).list()).rejects.toBeInstanceOf(NeedsSignIn);
	});

	it('says what to do when Drive refuses, and fails plainly on anything else', async () => {
		await expect(provider(fakeDrive({ status: () => 403 })).list()).rejects.toBeInstanceOf(
			PlaceProblem
		);
		await expect(provider(fakeDrive({ status: () => 500 })).list()).rejects.toThrow('answered 500');
	});

	it('does not ask Google at all without a token, and passes the need to sign in on', async () => {
		const drive = fakeDrive();
		const noToken = provider(drive, () => Promise.reject(new NeedsSignIn()));
		await expect(noToken.list()).rejects.toBeInstanceOf(NeedsSignIn);
		expect(drive.calls).toHaveLength(0);
	});

	it('signs in when the person asks, and says what went wrong in words', async () => {
		const drive = fakeDrive();
		const asked: boolean[] = [];
		const ok = provider(drive, (() => {
			return Promise.resolve('tok');
		}) as () => Promise<string>);
		expect(await ok.problem?.()).toBeNull();
		const p = createDriveProvider({
			token: (interactive) => {
				asked.push(interactive);
				return Promise.reject(new PlaceProblem('Allow pop-ups ♡'));
			},
			fetch: drive.fetch
		});
		expect(await p.problem?.()).toBe('Allow pop-ups ♡');
		expect(asked).toEqual([true]);
		const broken = createDriveProvider({
			token: () => Promise.reject(new Error('x')),
			fetch: drive.fetch
		});
		expect(await broken.problem?.()).toContain("Couldn't sign in");
	});

	it('uses the browser’s own fetch when none is given', async () => {
		const drive = fakeDrive();
		vi.stubGlobal('fetch', drive.fetch);
		const p = createDriveProvider({ token: () => Promise.resolve('tok') });
		expect(await p.list()).toEqual([]);
		expect(drive.calls).toHaveLength(1);
	});

	it('does not hide a failure that is not a missing file when replacing', async () => {
		const drive = fakeDrive({ status: (_url, method) => (method === 'PATCH' ? 500 : null) });
		const p = provider(drive);
		await p.write('phone-1', 'one');
		await expect(p.write('phone-1', 'two')).rejects.toThrow('500');
		expect(drive.stored).toHaveLength(1);
	});

	it('copes with a made file that Drive gave no id for, and with an empty list', async () => {
		const noId = (() => Promise.resolve(Response.json({}))) as unknown as typeof fetch;
		const p = createDriveProvider({ token: () => Promise.resolve('t'), fetch: noId });
		await expect(p.write('phone-1', 'x')).resolves.toBeUndefined();
		await expect(p.list()).resolves.toEqual([]);
	});
});

afterEach(() => vi.unstubAllGlobals());
