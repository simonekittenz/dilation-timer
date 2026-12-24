<script lang="ts">
	import { news } from './news.svelte';
	import { store } from './store.svelte';
	import { canShareReports, NOTICE_HINT } from './telemetry';

	const show = $derived(
		canShareReports() &&
			store.settings.diagnostics !== false &&
			!store.seenHints.includes(NOTICE_HINT) &&
			store.log.some((e) => !e.skipped) &&
			// an announcement comes first: two notices at once would push each other off the screen
			!news.prompt([])
	);

	const dismiss = () => store.markHintSeen(NOTICE_HINT);
</script>

{#if show}
	<aside class="card offer" data-testid="diagnostics-notice">
		<strong>A small heads-up 🌷</strong>
		<p>
			To fix bugs I now get error messages from the app, plus a few anonymous counts, like “a
			session finished”. Never your history or notes. You can turn it off any time.
		</p>
		<div class="actions">
			<a href="/app/settings/data" onclick={dismiss}>Change this</a>
			<button class="got-it" onclick={dismiss}>Got it</button>
		</div>
		<button class="close" onclick={dismiss} aria-label="Dismiss">✕</button>
	</aside>
{/if}

<style>
	.offer {
		position: relative;
		margin-bottom: 1rem;
		padding-right: 3rem;
	}
	strong {
		color: var(--accent-strong);
		font-weight: 900;
	}
	p {
		margin: 0.2rem 0 0.5rem;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--muted);
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	a,
	.got-it {
		padding: 0;
		border: 0;
		background: transparent;
		font: inherit;
		font-weight: 900;
		color: var(--accent-strong);
		text-decoration: none;
		cursor: pointer;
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
