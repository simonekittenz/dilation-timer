import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import {
	cachedNews,
	loadNews,
	markSeen,
	parseNews,
	previewNews,
	readSeen,
	visibleNews
} from './announcements';
import { STORAGE_KEYS } from './storageKeys';

const post = {
	id: 'test',
	kind: 'announcement',
	date: '2026-12-22',
	title: 'Testing',
	body: 'Join us',
	url: 'https://dilation.site/support'
};
afterEach(() => {
	previewNews();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

it('can read the feed that will be deployed', () => {
	const file = new URL('../../static/site/announcements.json', import.meta.url);
	expect(parseNews(JSON.parse(readFileSync(file, 'utf8')))).not.toBeNull();
});

it('rejects malformed feeds, duplicate IDs and links other than public HTTPS addresses', () => {
	for (const raw of [null, [null], [post, post], Array(101).fill(post)])
		expect(parseNews(raw)).toBeNull();
	for (const invalid of [
		{ id: 1 },
		{ id: 'bad id' },
		{ date: '2026-02-30' },
		{ date: 'not a day' },
		{ kind: 'other' },
		{ title: ' ' },
		{ body: 2 },
		{ until: '2026-12-21' },
		{ platform: 'other' },
		{ platform: 'android', channel: 'other' },
		{ platform: 'ios', channel: 'apk' },
		{ prompt: 'false' },
		{ urgent: 1 },
		{ url: 'javascript:alert(1)' },
		{ url: 'https://' },
		{ url: 'https://user@example.org' },
		{ url: 'https://:pass@example.org' }
	]) {
		expect(parseNews([{ ...post, ...invalid }])).toBeNull();
	}
});

it('filters locally by platform and inclusive day, newest first; posts default to archive only', () => {
	const list = parseNews([
		{ ...post, id: 'older', date: '2026-12-01' },
		{ ...post, platform: 'android', until: '2026-12-23', prompt: true, urgent: true }
	])!;
	const day = (n: number) => new Date(2026, 11, n).getTime();
	expect(visibleNews(list, day(21), 'android')).toHaveLength(1);
	expect(visibleNews(list, day(22), 'ios')).toHaveLength(1);
	expect(visibleNews(list, day(23), 'android').map((item) => item.id)).toEqual(['test', 'older']);
	expect(visibleNews(list, day(24), 'android')).toMatchObject([
		{ id: 'older', prompt: false, urgent: false }
	]);
});

it('hides cached recruitment on Play and keeps general Android announcements on both channels', () => {
	const android = { ...post, platform: 'android' };
	const list = parseNews([
		android,
		{ ...android, id: 'old', url: 'https://dilation.site/testers', prompt: true },
		{ ...android, id: 'direct', channel: 'apk' },
		{ ...android, id: 'store', channel: 'play' }
	])!;
	const ids = () => visibleNews(list, new Date(2026, 11, 23).getTime(), 'android').map((a) => a.id);
	vi.stubEnv('VITE_PLAY', '0');
	expect(ids()).toEqual(['test', 'old', 'direct']);
	vi.stubEnv('VITE_PLAY', '1');
	expect(ids()).toEqual(['test', 'store']);
});

it('keeps a good copy on failure and remembers a prompt across refreshes', async () => {
	const data = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => data.get(k),
		setItem: (k: string, v: string) => data.set(k, v)
	});
	expect(cachedNews()).toEqual([]);
	const request = vi.fn(async () => Response.json([post]));
	await loadNews(request);
	expect(request).toHaveBeenCalledWith(
		expect.stringContaining('/site/announcements.json'),
		expect.objectContaining({
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			cache: 'no-store'
		})
	);
	markSeen(readSeen(), ['test', 'test']);
	expect(await loadNews(async () => Response.json({}))).toBeNull();
	expect(await loadNews(async () => Promise.reject(new Error('offline')))).toBeNull();
	expect(cachedNews()).toMatchObject([post]);
	await loadNews(async () => Response.json([]));
	expect(cachedNews()).toEqual([]);
	expect(readSeen()).toEqual(['test']);
	data.set(STORAGE_KEYS.news, 'bad json');
	expect(cachedNews()).toEqual([]);
});

it('works with storage blocked and uses local samples in scenarios', async () => {
	vi.stubGlobal('localStorage', undefined);
	expect(markSeen(readSeen(), ['test'])).toEqual(['test']);
	previewNews([]);
	const request = vi.fn();
	expect(await loadNews(request)).toEqual([]);
	expect(request).not.toHaveBeenCalled();
});
