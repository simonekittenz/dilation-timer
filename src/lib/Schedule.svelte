<script lang="ts">
	import { SLOT_EMOJI, isOpen, nextOpenSlot } from './schedule';
	import { store } from './store.svelte';
	import type { SlotId, SlotView } from './types';

	let {
		slots,
		selected,
		select
	}: {
		slots: SlotView[];
		selected: SlotId | undefined;
		select: (slot?: SlotId) => void;
	} = $props();
	const next = $derived(nextOpenSlot(slots));

	const STATE_TEXT = {
		done: 'Done ✓',
		skipped: 'Skipped',
		overdue: 'Overdue',
		due: 'Ready',
		upcoming: 'Later'
	} as const;

	function status(s: SlotView) {
		if (s.slot !== selected) return STATE_TEXT[s.status];
		if (s !== next) return 'Selected';
		return s.status === 'overdue' ? 'Overdue' : 'Up next';
	}
</script>

{#snippet label(s: SlotView)}
	<span class="emoji" aria-hidden="true">{SLOT_EMOJI[s.slot]}</span>
	<strong>{s.label}</strong>
	<span class="state">{status(s)}</span>
{/snippet}

{#if slots.length === 0}
	<p class="card muted">Nothing scheduled for today.</p>
{:else}
	<ul class="slots card">
		{#each slots as s (s.slot)}
			<li class={s.status}>
				{#if isOpen(s)}
					<button
						class="row"
						data-slot={s.slot}
						aria-pressed={s.slot === selected}
						onclick={() => select(s.slot)}
					>
						{@render label(s)}
					</button>
					<button
						class="action"
						aria-label="Skip {s.label}"
						onclick={() => {
							select();
							store.skip(s.slot);
						}}
					>
						Skip
					</button>
				{:else}
					<span class="row">{@render label(s)}</span>
					{#if s.status === 'skipped' && s.entry}
						<button
							class="action"
							aria-label="Undo {s.label} skip"
							onclick={() => {
								select();
								if (s.entry) store.removeLog(s.entry.id);
							}}
						>
							Undo
						</button>
					{/if}
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.slots {
		list-style: none;
		margin: 0;
		padding: 0.3rem 0.75rem;
		background: var(--surface);
		border-width: 1px;
		box-shadow: none;
	}
	li {
		display: flex;
	}
	li + li {
		border-top: 1px solid var(--line);
	}
	button {
		border: 0;
		background: none;
		cursor: pointer;
	}
	.row {
		flex: 1;
		display: grid;
		grid-template-columns: auto 1fr;
		align-content: center;
		column-gap: 0.6rem;
		min-height: 3.5rem;
		padding: 0.4rem 0;
		text-align: left;
	}
	.emoji {
		grid-row: span 2;
		align-self: center;
		font-size: 1.25rem;
	}
	.state {
		color: var(--muted);
		font-size: 0.82rem;
	}
	.action {
		min-width: 4rem;
		color: var(--muted);
		font-size: 0.9rem;
		font-weight: 800;
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}
	.done strong {
		font-weight: inherit;
	}
	.done .state {
		color: var(--ok-text);
	}
	.skipped .row {
		opacity: 0.75;
	}
	.overdue .state {
		color: var(--warn);
		font-weight: 700;
	}
	[aria-pressed='true'] .state {
		color: var(--accent-strong);
		font-weight: 800;
	}
</style>
