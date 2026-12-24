import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { cachedNews, loadNews, parseNews, releaseNews } from './announcements';
import { buildReleases, parseNotes } from '../../scripts/release-notes.mjs';

const root = new URL('../../', import.meta.url);
const published = JSON.parse(readFileSync(new URL('static/site/releases.json', root), 'utf8'));
afterEach(() => vi.unstubAllGlobals());

it('keeps the published release notes in step with docs/release-notes (run `npm run releases`)', () => {
	const fresh = buildReleases(root.pathname, published);
	expect(published).toEqual(fresh);
	expect(published.length).toBeGreaterThan(10);
	for (const release of published) {
		expect(release.date).toMatch(/^\d{4}-\d\d-\d\d$/);
		expect(release.items.length).toBeGreaterThan(0);
	}
});

it('splits a note into changes, with a bold lead as the title and no leftover markdown', () => {
	expect(
		parseNotes(
			[
				'- **Quieter swaps.** Turn off the **countdown** in `Settings`.',
				'- A plain change with a [link](https://dilation.site)',
				'- **Only a lead**',
				'- **Statistics**, with a new chart',
				'not a bullet'
			].join('\n')
		)
	).toEqual([
		{ title: 'Quieter swaps', text: 'Turn off the countdown in Settings.' },
		{ text: 'A plain change with a link' },
		{ text: 'Only a lead' },
		{ text: 'Statistics, with a new chart' }
	]);
});

it('shows the latest releases in the app as short notices that link to the website', () => {
	const news = releaseNews(published);
	expect(news).not.toBeNull();
	expect(news?.length).toBe(Math.min(20, published.length));
	expect(parseNews(news)).not.toBeNull();
	const latest = published[0];
	const slug = latest.version.replace('.', '-');
	expect(news?.[0]).toMatchObject({
		id: `release-${slug}`,
		kind: 'release',
		title: `Version ${latest.version}`,
		url: `https://dilation.site/whats-new#v${slug}`,
		prompt: false
	});
	expect(news?.[0]?.body).toContain(`• ${latest.items[0].title}\n`);
	const long = releaseNews([
		{ version: '9.9', date: '2026-12-23', items: [{ text: 'word '.repeat(40) }] }
	]);
	expect(long?.[0]?.body.endsWith('…')).toBe(true);
	for (const raw of [null, {}, [{ version: 'x', date: '2026-12-23', items: [] }], [null]])
		expect(releaseNews(raw)).toBeNull();
});

it('keeps the last release notes when only the release notes cannot be fetched', async () => {
	const data = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => data.set(k, v)
	});
	const feed = (releases: unknown) => async (url: string) =>
		url.includes('releases') ? Response.json(releases) : Response.json([]);
	await loadNews(feed(published) as typeof fetch);
	expect(cachedNews().filter((n) => n.kind === 'release')).toHaveLength(published.length);
	await loadNews(feed({}) as typeof fetch);
	expect(cachedNews().filter((n) => n.kind === 'release')).toHaveLength(published.length);
});
