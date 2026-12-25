<script lang="ts">
	import { isNative } from '#lib/platform.ts';
	import { store } from '#lib/store.svelte.ts';
	import { isStandalonePwa } from '#lib/welcome.ts';

	const standalone = isStandalonePwa();
</script>

{#if !isNative() && !store.active}
	<a
		class="muted"
		href="/"
		target={standalone ? '_blank' : undefined}
		rel={standalone ? 'noopener noreferrer' : undefined}
	>
		Back to dilation.site
	</a>
{/if}

<style>
	a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		font-size: 0.85rem;
		text-underline-offset: 0.2em;
	}
</style>
