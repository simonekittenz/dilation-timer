<script lang="ts">
	import { goto } from '$app/navigation';
	import { formatDateRange, formatLongDate, formatScheduleDate, formatShortDate } from './dates';
	import { PROGRAMS } from './defaults';
	import { DILATOR_SETS } from './dilatorSets';
	import { dilatorLabel } from './dilators';
	import { swapDilators } from './dilatorSwap';
	import Swatch from './Swatch.svelte';
	import Mascot from './Mascot.svelte';
	import { must } from './must';
	import { planDilators, summarizeWeek } from './setup';
	import type { Dilator } from './types';
	import { store } from './store.svelte';

	let picked = $state('');
	const valid = $derived(/^\d{4}-\d{2}-\d{2}$/.test(picked));

	const stage = $derived(store.settings.setup);
	const week = $derived(summarizeWeek(store.settings, store.today));
	const range = $derived.by(() => {
		if (!week.phaseStart) return '';
		const ref = Number(week.surgeryDate.slice(0, 4));
		return week.phaseEnd == null
			? `${formatScheduleDate(week.phaseStart, ref)} onwards`
			: formatDateRange(week.phaseStart, week.phaseEnd, ref);
	});
	const inDays = (n: number) => (n === 1 ? 'tomorrow' : `in ${n} days`);

	// which dilators they have: the sets ticked, and what takes the place of the schedule's other dilators
	let ticked = $state<string[]>(['wih']);
	let chosen = $state<Record<string, string>>({});
	const owned = $derived(DILATOR_SETS.filter((s) => ticked.includes(s.id)));
	const plan = $derived(planDilators(store.settings, owned));
	const swap = $derived(
		Object.fromEntries(
			plan.leaving.flatMap((d) => {
				const to = d.id in chosen ? chosen[d.id] : plan.swap[d.id];
				return to ? [[d.id, to]] : [];
			})
		)
	);
	const merged = $derived(
		swapDilators($state.snapshot(store.settings.phases), swap, () => true).merged
	);
	const withSize = (d: Dilator) =>
		d.diameterMm ? `${dilatorLabel(d)} · ${d.diameterMm} mm` : dilatorLabel(d);

	function toggle(id: string) {
		ticked = ticked.includes(id) ? ticked.filter((t) => t !== id) : [...ticked, id];
		chosen = {};
	}

	function yes() {
		store.finishSetup();
	}

	function no() {
		store.finishSetup();
		void goto('/settings/schedule');
	}
</script>

{#if stage === 'ask-program'}
	<section class="card setup" data-testid="ask-program">
		<Mascot size={96} />
		<h2>Which schedule would you like? 🌸</h2>
		<p class="muted">
			Pick the one you follow, or the one your clinic gave you. Not sure? Choose the standard one.
			You can switch any time in Settings, and every part of it can be edited.
		</p>
		<div class="programs">
			{#each PROGRAMS as program (program.id)}
				<button
					class="program"
					data-program={program.id}
					onclick={() => store.chooseProgram(program.id)}
				>
					<strong>{program.label}</strong>
					<span class="muted">{program.blurb}</span>
				</button>
			{/each}
		</div>
	</section>
{:else if stage === 'ask-dilators'}
	<section class="card setup" data-testid="ask-dilators">
		<Mascot size={96} />
		<h2>Which dilators do you have? 🌸</h2>
		<p class="muted">
			Tick every set you have. You can add or remove sets any time in Settings, and mix dilators
			from different sets in one schedule.
		</p>
		<div class="programs">
			{#each DILATOR_SETS as set (set.id)}
				<label class="program set" class:on={ticked.includes(set.id)}>
					<input
						type="checkbox"
						checked={ticked.includes(set.id)}
						onchange={() => toggle(set.id)}
						aria-label={set.label}
					/>
					<span class="words">
						<strong>{set.label}</strong>
						<span class="muted">{set.blurb}</span>
					</span>
				</label>
			{/each}
		</div>

		{#if owned.length === 0}
			<p class="muted">Tick at least one set to carry on.</p>
		{:else if plan.leaving.length > 0}
			<div class="swaps" data-testid="dilator-swaps">
				<p class="muted">
					Your schedule uses some dilators you didn't tick. Here's what to use instead. You can
					change any of them.
				</p>
				{#each plan.leaving as d (d.id)}
					<div class="swap">
						<span class="from"><Swatch color={d.color} size={20} />{withSize(d)}</span>
						<select
							aria-label="What takes the place of {d.name}"
							value={swap[d.id] ?? ''}
							onchange={(e) => (chosen[d.id] = e.currentTarget.value)}
						>
							<option value="">keep {d.name}</option>
							{#each plan.options as o (o.id)}
								<option value={o.id}>{withSize(o)}</option>
							{/each}
						</select>
					</div>
				{/each}
				{#if merged > 0}
					<p class="muted">
						In {merged}
						{merged === 1 ? 'phase' : 'phases'} two of these become the same dilator, so their minutes
						are added together and the session is as long as it was.
					</p>
				{/if}
			</div>
		{/if}

		<button
			class="btn"
			disabled={owned.length === 0}
			onclick={() => store.chooseDilators(owned, swap)}
		>
			Continue →
		</button>
	</section>
{:else if stage === 'ask-date'}
	<section class="card setup">
		<Mascot size={96} />
		<h2>When was your surgery? 🌸</h2>
		<p class="muted">
			That day is Day 1. I'll use it to work out where you are in your schedule. You can change it
			any time in Settings.
		</p>
		<label class="field">
			<span>Surgery date</span>
			<input type="date" bind:value={picked} aria-label="Surgery date" />
			<small class="muted">Tap the box to choose the date</small>
		</label>
		<button class="btn" disabled={!valid} onclick={() => store.chooseSurgeryDate(picked)}>
			Continue →
		</button>
	</section>
{:else if stage === 'ask-streak'}
	<section class="card setup" data-testid="ask-streak">
		<Mascot size={96} />
		<h2>Would you like a streak? 🔥</h2>
		<p class="muted">
			It counts how many days in a row you did all of your sessions, and shows it on Today. Rest
			days don't break it. Some people love the little boost, others find it stressful, so it's up
			to you. You can change this any time in Settings.
		</p>
		<div class="buttons">
			<button class="btn" onclick={() => store.chooseStreak(true)}>Yes, show my streak</button>
			<button class="btn ghost" onclick={() => store.chooseStreak(false)}>
				No thanks, keep it calm
			</button>
		</div>
	</section>
{:else if stage === 'confirm'}
	<section class="card setup" data-testid="confirm-week">
		<Mascot size={96} />
		<h2>Does this look right?</h2>
		<p class="muted">
			Surgery on <strong>{formatLongDate(week.surgeryDate)}</strong>, which is Day 1.
		</p>

		<div class="here">
			{#if week.state === 'before-surgery'}
				<p class="big">
					Your surgery is {inDays(must(week.daysUntilSurgery, 'the days until surgery'))}
				</p>
				<p class="muted">Day 1 will be that day, and I'll start counting then.</p>
			{:else if week.state === 'beyond'}
				<p class="big">Day {week.day}</p>
				<p class="muted">
					With that date, nothing in the plan covers today. Check the date, or change the plan in
					Settings.
				</p>
			{:else}
				<p class="big">Today is Day {week.day} · {week.phase?.label}</p>
				<p class="muted">{range}</p>
				{#if week.state === 'rest'}
					<p>
						No dilation yet.
						{#if week.daysUntilDilation != null}
							Your first session is {inDays(week.daysUntilDilation)}, on
							{formatShortDate(must(week.firstDilationDate, 'the first session date'))}.
						{/if}
					</p>
				{:else}
					<p>
						{week.sessionsPerDay === 1 ? 'One session' : `${week.sessionsPerDay} sessions`} a day, about
						{week.minutesPerSession} minutes each.
					</p>
				{/if}
			{/if}
		</div>

		<div class="buttons">
			<button class="btn" onclick={yes}>Yes, that looks right ✓</button>
			<button class="btn ghost" onclick={no}>No, take me to my schedule</button>
		</div>
	</section>
{/if}

<style>
	.setup {
		display: grid;
		justify-items: center;
		gap: 0.8rem;
		text-align: center;
		padding: 1.4rem 1.1rem;
	}
	h2 {
		font-size: 1.4rem;
		font-weight: 900;
	}
	.programs {
		display: grid;
		gap: 0.7rem;
		width: 100%;
	}
	.program {
		display: grid;
		gap: 0.25rem;
		text-align: left;
		font: inherit;
		color: var(--ink);
		padding: 0.9rem 1rem;
		border-radius: var(--radius);
		background: var(--surface);
		border: 2px solid var(--line);
		box-shadow: 0 3px 0 var(--line);
		cursor: pointer;
	}
	.program strong {
		font-size: 1.1rem;
		color: var(--accent-strong);
	}
	.program:active {
		transform: translateY(2px);
		box-shadow: 0 1px 0 var(--line);
	}
	.set {
		grid-template-columns: auto 1fr;
		align-items: center;
		gap: 0.8rem;
	}
	.set.on {
		border-color: var(--accent);
	}
	.words {
		display: grid;
		gap: 0.2rem;
	}
	.swaps {
		display: grid;
		gap: 0.6rem;
		width: 100%;
		text-align: left;
	}
	.swap {
		display: grid;
		gap: 0.3rem;
	}
	.from {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-weight: 700;
	}
	.field {
		display: grid;
		gap: 0.3rem;
		justify-items: center;
		font-weight: 700;
	}
	.field input {
		font-size: 1.1rem;
		padding: 0.6rem 0.9rem;
	}
	.here {
		display: grid;
		gap: 0.2rem;
		width: 100%;
		padding: 0.9rem;
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--accent-soft) 55%, var(--surface));
		border: 2px solid var(--accent);
	}
	.big {
		font-size: 1.25rem;
		font-weight: 900;
		color: var(--accent-strong);
	}
	.buttons {
		display: grid;
		gap: 0.6rem;
		width: 100%;
	}
</style>
