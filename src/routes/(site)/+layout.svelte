<script lang="ts">
	import { page } from '$app/state';
	import { routePath } from '#lib/route.ts';
	import SiteFooter from '#lib/site/SiteFooter.svelte';
	import SiteHeader from '#lib/site/SiteHeader.svelte';

	let { children } = $props();
	const moving = $derived(routePath(page.url.pathname) === '/move');
</script>

<div class="site">
	<a class="skip" href="#main">Skip to the content</a>
	{#if !moving}<div class="wrap"><SiteHeader /></div>{/if}
	<main id="main" class="wrap">
		{@render children()}
	</main>
	{#if !moving}<div class="wrap"><SiteFooter /></div>{/if}
</div>

<style>
	.site {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
	}
	.wrap {
		width: min(64rem, 100% - 2.5rem);
		margin-inline: auto;
	}
	main {
		flex: 1;
		padding-block: 0.5rem 3rem;
	}
	.skip {
		position: absolute;
		left: -100vw;
	}
	.skip:focus {
		left: 1rem;
		top: 1rem;
		z-index: 10;
		padding: 0.5rem 1rem;
		border-radius: 999px;
		background: var(--surface);
	}
</style>
