<script lang="ts">
	import { store } from './store.svelte';
	import { canShareReports, NOTICE_HINT } from './telemetry';

	const HINT = 'checkin-offer';
	const SETTLED_IN = 3;

	const show = $derived(
		!store.settings.checkin &&
			!store.seenHints.includes(HINT) &&
			(store.seenHints.includes(NOTICE_HINT) ||
				!canShareReports() ||
				store.settings.diagnostics === false) &&
			store.log.filter((e) => !e.skipped).length >= SETTLED_IN
	);
</script>

{#if show}
	<aside class="card offer" data-testid="checkin-offer">
		<a href="/app/settings/checkin" onclick={() => store.markHintSeen(HINT)}>
			Want to note how sessions feel? 🌷<span>
				Pain, bleeding, depth and your own notes, if you'd like them. See trends in Statistics.
			</span>
		</a>
		<button class="close" onclick={() => store.markHintSeen(HINT)} aria-label="Dismiss">✕</button>
	</aside>
{/if}

<style>
	.offer {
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
