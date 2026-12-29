<script lang="ts">
	import ChoiceChips from './ChoiceChips.svelte';
	import {
		DAY_CHOICES,
		daysChoice,
		describePattern,
		patternForChoice,
		toggleWeekday,
		WEEKDAY_NAMES
	} from './dayPattern';
	import { SESSION_CHOICES, sessionsChoice, slotsForChoice } from './schedule';
	import type { DayPattern, SlotId } from './types';

	let {
		slots = $bindable(),
		days = $bindable()
	}: { slots: SlotId[]; days: DayPattern | undefined } = $props();

	let open = $state(false);

	const sessions = $derived(
		SESSION_CHOICES.find((c) => c.value === sessionsChoice(slots)) ?? SESSION_CHOICES[0]
	);

	function showDialog(dialog: HTMLDialogElement) {
		const root = document.documentElement;
		const overflow = root.style.overflow;
		dialog.showModal();
		root.style.overflow = 'hidden';
		return () => {
			dialog.close();
			root.style.overflow = overflow;
		};
	}
</script>

<div class="sect" data-testid="phase-routine">
	<div class="field-row">
		<span class="text">
			<span class="label small">Sessions per day</span>
			<span class="value-line">
				{sessions?.icon}
				{sessions?.label}{#if slots.length > 0 && days}
					· {describePattern(days)}{/if}
			</span>
		</span>
		<button class="pill" data-testid="phase-routine-open" onclick={() => (open = true)}>
			Change
		</button>
	</div>
</div>

{#if open}
	<dialog
		class="routine-dialog"
		aria-label="Sessions and days"
		{@attach showDialog}
		oncancel={() => (open = false)}
		onclick={(e) => e.target === e.currentTarget && (open = false)}
	>
		<div class="card">
			<h2>Sessions &amp; days</h2>
			<div class="sect">
				<span class="label small">Sessions per day</span>
				<ChoiceChips
					label="Sessions per day"
					value={sessionsChoice(slots)}
					options={SESSION_CHOICES}
					onchange={(choice) => (slots = slotsForChoice(choice))}
				/>
			</div>
			{#if slots.length > 0}
				<div class="sect" data-testid="phase-days">
					<span class="label small">On which days</span>
					<ChoiceChips
						label="On which days"
						value={daysChoice(days)}
						options={DAY_CHOICES}
						onchange={(choice) => (days = patternForChoice(choice))}
					/>
					{#if days?.kind === 'weekdays'}
						{const chosen = $derived(days.days)}
						<div class="row weekdays" role="group" aria-label="Chosen days">
							{#each WEEKDAY_NAMES as name, weekday (weekday)}
								<button
									type="button"
									class={['pill', { strong: chosen.includes(weekday) }]}
									aria-pressed={chosen.includes(weekday)}
									onclick={() => (days = toggleWeekday(days, weekday))}
								>
									{name}
								</button>
							{/each}
						</div>
					{:else if days?.kind === 'every-other'}
						<p class="hint">Starts on the first day of this phase.</p>
					{/if}
				</div>
			{/if}
			<button class="pill strong done" onclick={() => (open = false)}>Done</button>
		</div>
	</dialog>
{/if}

<style>
	.value-line {
		font-weight: 800;
		color: var(--ink);
	}
	.routine-dialog[open] {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100dvh;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: calc(12px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right))
			calc(12px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left));
		border: 0;
		display: grid;
		place-items: center;
		color: var(--ink);
		background: rgba(60, 30, 50, 0.4);
		background: color-mix(in srgb, var(--ink) 40%, transparent);
		animation: fade 0.15s ease-out;
	}
	.routine-dialog::backdrop {
		background: transparent;
	}
	.card {
		width: min(420px, 100%);
		max-height: 100%;
		overflow-y: auto;
		overscroll-behavior: contain;
		display: grid;
		gap: 0.9rem;
		padding: 1.2rem;
		border-radius: 28px;
		border: 2px solid var(--accent);
		background: var(--surface);
		box-shadow:
			0 6px 0 var(--line),
			var(--shadow);
		animation: pop 0.22s ease-out;
	}
	h2 {
		font-size: 1.2rem;
		font-weight: 900;
		color: var(--accent-strong);
	}
	.done {
		justify-self: stretch;
		padding-block: 0.7rem;
	}
	@keyframes pop {
		from {
			transform: scale(0.92);
			opacity: 0;
		}
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	:global(html.calm) .card,
	:global(html.calm) .routine-dialog[open] {
		animation: none;
	}
</style>
