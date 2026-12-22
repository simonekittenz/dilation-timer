<script lang="ts">
	import { page } from '$app/state';
	import NewsCard from '#lib/NewsCard.svelte';
	import { news } from '#lib/news.svelte.ts';

	let releases = $derived(page.url.hash === '#releases');
	const items = $derived(
		news.visible.filter((item) => item.kind === (releases ? 'release' : 'announcement'))
	);
</script>

<div class="stack">
	<div class="row">
		<button
			class={['pill', { strong: !releases }]}
			aria-pressed={!releases}
			onclick={() => (releases = false)}
		>
			Announcements
		</button>
		<button
			class={['pill', { strong: releases }]}
			aria-pressed={releases}
			data-testid="news-releases"
			onclick={() => (releases = true)}
		>
			What's new
		</button>
	</div>
	{#if items.length}
		<div class="panel">
			{#each items as item (item.id)}
				<NewsCard {item} />
			{/each}
		</div>
	{:else if !news.failed && !news.loading}
		<p class="hint">{releases ? 'No release notes yet.' : 'No announcements yet.'}</p>
	{/if}
	<div class="row">
		<button class="pill" disabled={news.loading} onclick={() => void news.refresh(true)}>
			{news.loading ? 'Checking…' : 'Refresh'}
		</button>
		{#if news.failed && !news.loading}
			<p class="hint" role="status">Couldn't check for news. Try again when you're online.</p>
		{/if}
	</div>
</div>
