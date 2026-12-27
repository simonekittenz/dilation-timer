<script lang="ts">
	import { dev, version } from '$app/env';
	import { page, updated } from '$app/state';
	import { setSoundPack } from '#lib/alarm.ts';
	import release from '#lib/appRelease.json';
	import BackToSite from '#lib/BackToSite.svelte';
	import { shareApp } from '#lib/files.ts';
	import { soundPacksAvailable } from '#lib/nativeAudio.ts';
	import NewsCard from '#lib/NewsCard.svelte';
	import { news } from '#lib/news.svelte.ts';
	import { nativePlatform } from '#lib/platform.ts';
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';
	import SoundPacks from '#lib/SoundPacks.svelte';
	import { SOUND_PACKS } from '#lib/soundPacks.ts';
	import { store } from '#lib/store.svelte.ts';
	import { checkWebUpdate } from '#lib/update.ts';
	import { updates } from '#lib/updates.svelte.ts';
	import { APP_VERSION } from '#lib/version.ts';
	import {
		APP_STORE_URL,
		PLAY_STORE_URL,
		PLAY_TEST_URL,
		detectPlatform,
		playStoreUrl
	} from '#lib/welcome.ts';

	const platform = nativePlatform();
	const storeUrl =
		platform === 'ios'
			? APP_STORE_URL
			: platform === 'android' && import.meta.env.VITE_PLAY === '1'
				? PLAY_STORE_URL
				: null;
	const device =
		platform === 'web' ? detectPlatform(navigator.userAgent, navigator.maxTouchPoints) : platform;
	const reviewUrl =
		device === 'android'
			? (storeUrl ?? playStoreUrl(release.android))
			: device === 'ios'
				? `${APP_STORE_URL}?action=write-review`
				: APP_STORE_URL;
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

	const draft = useSettingsForm().draft;
	let expanded = $state(false);
	let shareStatus = $state<'idle' | 'sharing' | 'copied' | 'failed'>('idle');

	async function share() {
		shareStatus = 'sharing';
		try {
			shareStatus = (await shareApp()) === 'copied' ? 'copied' : 'idle';
		} catch {
			shareStatus = 'failed';
		}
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
	<section class="panel">
		<div class="block">
			<h2 class="label">Support the app ♡</h2>
			<p class="hint">Know a friend who might like the timer? Send them a link to the website.</p>
			<div class="row">
				<button class="pill" disabled={shareStatus === 'sharing'} onclick={share}>
					Share the app
				</button>
				{#if reviewUrl}
					<a
						class="pill"
						href={reviewUrl}
						target="_blank"
						rel="noopener noreferrer"
						data-testid="write-review"
					>
						{device === 'desktop' ? 'Review on the App Store' : 'Write a review'}
					</a>
				{/if}
				{#if shareStatus === 'copied'}
					<p class="hint" role="status">Link copied ♡</p>
				{:else if shareStatus === 'failed'}
					<p class="hint" role="status">
						Here's the link: <a href="https://dilation.site">https://dilation.site</a>
					</p>
				{/if}
			</div>
			{#if soundPacksAvailable()}
				<p class="hint">
					Make your timer a little cuter with {SOUND_PACKS.map((pack) => pack.label).join(' and ')} sound packs. 
					Each is a one-time purchase that helps me keep working on the app.
				</p>
			{/if}
		</div>
		{#if soundPacksAvailable()}
			<details data-testid="support-packs" bind:open={expanded}>
				<summary><span class="label">Check out the sound packs</span></summary>
				{#if expanded}
					<SoundPacks
						hasTestAbove={false}
						value={draft.soundPack}
						onchange={(pack) => {
							draft.soundPack = pack;
							setSoundPack(pack);
						}}
					/>
				{/if}
			</details>
		{/if}
	</section>
	<div class="row tabs">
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

<style>
	.tabs {
		margin-top: 1rem;
	}
</style>
