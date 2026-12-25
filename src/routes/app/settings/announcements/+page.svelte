<script lang="ts">
	import { dev, version } from '$app/env';
	import { page, updated } from '$app/state';
	import BackToSite from '#lib/BackToSite.svelte';
	import NewsCard from '#lib/NewsCard.svelte';
	import { news } from '#lib/news.svelte.ts';
	import { nativePlatform } from '#lib/platform.ts';
	import { store } from '#lib/store.svelte.ts';
	import { checkWebUpdate } from '#lib/update.ts';
	import { updates } from '#lib/updates.svelte.ts';
	import { APP_VERSION } from '#lib/version.ts';
	import { APP_STORE_URL, PLAY_STORE_URL, PLAY_TEST_URL } from '#lib/welcome.ts';

	const platform = nativePlatform();
	const storeUrl =
		platform === 'ios'
			? APP_STORE_URL
			: platform === 'android' && import.meta.env.VITE_PLAY === '1'
				? PLAY_STORE_URL
				: null;
	const available = $derived(
		platform === 'web' ? updated.current || updates.webAvailable : updates.available
	);
	let status = $state<'idle' | 'checking' | 'current' | 'failed'>('idle');

	async function check() {
		status = 'checking';
		if (platform === 'android') {
			status = (await updates.check()) ? 'current' : 'failed';
			return;
		}
		const result = dev ? 'current' : await checkWebUpdate(version);
		if (result === 'available') {
			updates.webAvailable = true;
			status = 'idle';
		} else status = result;
	}

	let releases = $derived(page.url.hash === '#releases');
	const items = $derived(
		news.visible.filter((item) => item.kind === (releases ? 'release' : 'announcement'))
	);
</script>

<div class="stack">
	<section class="here">
		<h2 data-testid="version">Dilation timer v{APP_VERSION}{platform === 'web' ? '' : ' · app'}</h2>
		<p class="hint" role="status">
			{#if store.active && (available || storeUrl)}
				Finish your session before updating.
			{:else if available}
				{updates.available ? `Version ${updates.available.version} is ready` : 'Update available'}
			{:else if status === 'checking'}
				Checking for updates…
			{:else if status === 'failed'}
				Couldn't check for updates. Try again when you're online.
			{:else if status === 'current'}
				You're up to date
			{/if}
		</p>
		{#if storeUrl}
			{#if !store.active}
				<a class="pill" href={storeUrl} target="_blank" rel="noopener noreferrer">
					Check for updates
				</a>
			{/if}
		{:else if available}
			{#if !store.active && updates.available}
				<a class="pill strong" href={updates.available.downloadUrl}>Install now</a>
				<p class="hint">Open the downloaded APK file to finish installing.</p>
				<a class="pill" href={PLAY_TEST_URL} target="_blank" rel="noopener noreferrer">
					Join the Google Play test
				</a>
			{:else if !store.active && platform === 'web'}
				<button class="pill strong" onclick={() => location.reload()}>Install now</button>
			{/if}
		{:else}
			<button class="pill" disabled={status === 'checking'} onclick={check}>
				{status === 'failed' ? 'Try again' : 'Check for updates'}
			</button>
		{/if}
		<BackToSite />
	</section>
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
