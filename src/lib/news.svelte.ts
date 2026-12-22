import { cachedNews, loadNews, markSeen, readSeen, visibleNews } from './announcements';
import { store } from './store.svelte';

class News {
	private items = $state.raw(cachedNews());
	private seen = $state.raw(readSeen());
	private checked = -Infinity;
	loading = $state(false);
	failed = $state(false);
	visible = $derived(visibleNews(this.items, store.now));
	prompt(excluded: string[]) {
		const unseen = this.visible.filter(
			(item) => item.prompt && !this.seen.includes(item.id) && !excluded.includes(item.id)
		);
		return unseen.find((item) => item.urgent) ?? unseen[0];
	}

	see(id: string) {
		if (!this.seen.includes(id)) this.seen = markSeen(this.seen, [id]);
	}

	async refresh(force = false) {
		const now = performance.now();
		if (this.loading || (!force && now - this.checked < 30 * 60_000)) return;
		this.checked = now;
		this.loading = true;
		const items = await loadNews();
		this.failed = items === null;
		if (items) this.items = items;
		this.loading = false;
	}
}

export const news = new News();
