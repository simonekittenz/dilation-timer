<script lang="ts">
	import { store } from './store.svelte';
	import { yearHint, yearTitle, yearToOffer } from './yearInReview';

	const offered = $derived(yearToOffer(store.today, store.log));
	const year = $derived(
		offered !== null && !store.seenHints.includes(yearHint(offered)) ? offered : null
	);
</script>

{#if year !== null}
	<aside class="card yearcard" data-testid="year-card">
		<a href="/app/history/year">
			{yearTitle(year, store.settings.mascot)} ✿<span>
				Look back on your year with the dilators
			</span>
		</a>
		<button class="close" onclick={() => store.markHintSeen(yearHint(year))} aria-label="Dismiss">
			✕
		</button>
	</aside>
{/if}

<style>
	.yearcard {
		position: relative;
		margin-bottom: 1rem;
		padding-right: 3rem;
	}
	a {
		display: grid;
		font-weight: 900;
		color: var(--accent-strong);
		text-decoration: none;
	}
	a span {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--muted);
	}
	.close {
		position: absolute;
		top: 0.35rem;
		right: 0.35rem;
		width: 2.2rem;
		height: 2.2rem;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--muted);
		cursor: pointer;
	}
</style>
