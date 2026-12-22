import { expect, it, vi } from 'vitest';
import { previewNews, type Announcement } from './announcements';
import { news } from './news.svelte';

vi.mock('./store.svelte', () => ({ store: { now: new Date(2026, 11, 22).getTime() } }));

it('prioritises important prompts, remembers seen items and keeps the archive when offline', async () => {
	const post: Announcement = {
		id: 'ordinary',
		date: '2026-12-20',
		title: 'An update',
		body: 'More news',
		kind: 'announcement',
		urgent: false,
		prompt: true
	};
	previewNews([
		post,
		{ ...post, id: 'urgent', urgent: true },
		{ ...post, id: 'silent', prompt: false }
	]);
	await news.refresh();
	expect(news.prompt([])?.id).toBe('urgent');
	news.see('urgent');
	expect(news.prompt([])?.id).toBe('ordinary');
	expect(news.prompt(['ordinary'])).toBeUndefined();
	previewNews(undefined);
	const request = vi.fn(async () => Response.json([], { status: 503 }));
	vi.stubGlobal('fetch', request);
	try {
		await news.refresh();
		expect(request).not.toHaveBeenCalled();
		await news.refresh(true);
		expect(news.failed).toBe(true);
		expect(news.visible).toHaveLength(3);
	} finally {
		vi.unstubAllGlobals();
	}
});
