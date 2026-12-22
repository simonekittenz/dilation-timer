<script lang="ts">
	import { onMount } from 'svelte';
	import type { Announcement } from './announcements';
	import { formatShortDate } from './dates';
	import { news } from './news.svelte';

	let {
		item,
		shown,
		dismiss
	}: {
		item: Announcement;
		shown?: (id: string) => void;
		dismiss?: () => void;
	} = $props();

	onMount(() => {
		shown?.(item.id);
		return dismiss;
	});

	let visibility = $state<DocumentVisibilityState>();
	// Observe the heading, not the whole article: long release notes may never fit on screen.
	function watch(heading: HTMLElement) {
		if (!item.prompt || visibility !== 'visible' || typeof IntersectionObserver === 'undefined')
			return;
		const id = item.id;
		const observer = new IntersectionObserver(
			(entries) => {
				if (
					heading.isConnected &&
					!document.hidden &&
					entries.some((entry) => entry.intersectionRatio >= 0.5)
				) {
					news.see(id);
					observer.disconnect();
				}
			},
			{ threshold: 0.5, rootMargin: '0px 0px -80px' }
		);
		observer.observe(heading);
		return () => observer.disconnect();
	}
</script>

<svelte:document bind:visibilityState={visibility} />

<article class={['news', dismiss ? 'card' : 'block', { urgent: item.urgent }]}>
	<div>
		{#if dismiss}
			<button
				class="btn ghost small"
				aria-label="Dismiss announcement"
				data-testid="dismiss-news"
				onclick={() => {
					news.see(item.id);
					dismiss?.();
				}}
			>
				×
			</button>
		{:else}
			<time class="hint" datetime={item.date}>{formatShortDate(item.date, true)}</time>
		{/if}
		{#if item.urgent}<strong>Important</strong>{/if}
		<h2 class="label" {@attach watch}>{item.title}</h2>
	</div>
	<p class="muted">{item.body}</p>
	{#if dismiss || item.url}
		<div>
			{#if item.url?.startsWith('https://')}
				<a href={item.url} target="_blank" rel="noopener noreferrer">Learn more</a>
			{/if}
			{#if dismiss}
				{#if item.kind === 'release'}
					<a href="/app/settings/announcements#releases">What's new</a>
				{:else}
					<a href="/app/settings/announcements">Announcements</a>
				{/if}
			{/if}
		</div>
	{/if}
</article>

<style>
	.news {
		overflow-wrap: anywhere;
	}
	.news.card {
		display: grid;
		gap: 0.35rem;
		padding: 0.75rem 1rem;
		font-size: 0.92rem;
		margin-bottom: 1rem;
	}
	.card.urgent {
		border-color: var(--warn);
	}
	.card h2 {
		font-size: 1.05rem;
	}
	.card p {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
	}
	.block p {
		white-space: pre-line;
	}
	button {
		float: right;
		margin-left: 0.5rem;
	}
	strong {
		display: block;
		color: var(--accent-strong);
	}
	a + a {
		margin-left: 1rem;
	}
</style>
