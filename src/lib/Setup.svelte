<script lang="ts">
	import { goto } from '$app/navigation';
	import { describeBackup, parseBackup } from './backup';
	import { ask } from './dialog.svelte';
	import { isNative } from './platform';
	import { formatDateRange, formatLongDate, formatScheduleDate, formatShortDate } from './dates';
	import { PROGRAMS, programPhases } from './defaults';
	import { DILATOR_SETS } from './dilatorSets';
	import { dilatorLabel } from './dilators';
	import { swapDilators } from './dilatorSwap';
	import Swatch from './Swatch.svelte';
	import Mascot from './Mascot.svelte';
	import SoundCheck from './SoundCheck.svelte';
	import { must } from './must';
	import { previewProgram } from './programPreview';
	import { isSettingUp, planDilators, summarizeWeek } from './setup';
	import type { Dilator } from './types';
	import { store } from './store.svelte';

	let picked = $derived(store.settings.setupDateChosen ? store.settings.startDate : '');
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

	const previews = $derived(
		PROGRAMS.map((p) => ({
			id: p.id,
			rows: previewProgram(programPhases(p.id), store.settings.dilators)
		}))
	);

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

	// first run on a new phone: bring the history and the schedule from another phone, through the place that syncs
	const places = $derived(store.syncPlaces);
	let elsewhere = $state('');
	async function bringOver(id: string) {
		elsewhere = '';
		await store.startSync(id);
		if (!isSettingUp(store.settings)) return;
		elsewhere = store.sync.provider
			? "I didn't find a history from another phone yet. Turn on sync there too, then press this again ♡"
			: store.sync.note;
	}

	let backupNote = $state('');
	async function restore(input: HTMLInputElement) {
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		backupNote = '';
		try {
			const parsed = parseBackup(await file.text());
			if (!parsed.ok) {
				backupNote = parsed.error;
				return;
			}
			const confirmed = await ask({
				title: 'Replace everything with this backup?',
				message: `${describeBackup(parsed)}\n\nThis can't be undone.`,
				confirmLabel: 'Yes, restore it',
				cancelLabel: 'Cancel',
				danger: true
			});
			if (!confirmed) return;
			const result = store.restoreBackup(parsed);
			backupNote = result.ok ? 'Backup restored ♡' : result.error;
		} catch {
			backupNote = "Couldn't restore the backup. Please try again.";
		}
	}

	function yes() {
		store.finishSetup();
	}

	function no() {
		store.finishSetup();
		void goto('/app/settings/schedule');
	}
</script>

{#snippet back()}
	<button type="button" class="back-btn" aria-label="Back" onclick={() => store.goBack()}>
		‹
	</button>
{/snippet}

{#snippet buddy(side: 'right' | 'center')}
	<span class={['buddy', side]} aria-hidden="true"><Mascot size={60} presenting /></span>
{/snippet}

{#if stage === 'ask-date'}
	<section class="card setup" data-testid="ask-date">
		{@render buddy('center')}
		<h2>When is your surgery? 🌸</h2>
		<p class="muted">
			Your date can be in the future or the past. That day is Day 1 of your schedule. You can change
			it any time in Settings.
		</p>
		<label class="field">
			<span>Surgery date</span>
			<input type="date" bind:value={picked} aria-label="Surgery date" />
			<small class="muted">Tap the box to choose the date</small>
		</label>
		<button
			class="btn"
			disabled={!valid || store.sync.busy}
			onclick={() => store.chooseSurgeryDate(picked)}
		>
			Continue →
		</button>
		{#if places.length > 0}
			<div class="elsewhere" data-testid="bring-over">
				<p class="muted">
					Already syncing on another device? Choose the same service and account here.
				</p>
				{#each places as place (place.id)}
					<button
						class="btn ghost"
						disabled={store.sync.busy ||
							(store.sync.provider !== null && store.sync.provider !== place.id)}
						onclick={() => bringOver(place.id)}
					>
						☁️ Bring my history and schedule from {place.label}
					</button>
				{/each}
				{#if store.sync.provider && places.length > 1}
					<button
						class="btn ghost"
						disabled={store.sync.busy}
						onclick={() => {
							store.stopSync();
							elsewhere = '';
						}}
					>
						Turn off sync to choose again
					</button>
				{/if}
				{#if elsewhere}<p class="muted" role="status">{elsewhere}</p>{/if}
			</div>
		{/if}
		{#if !isNative()}
			<label class="btn ghost file">
				Restore backup
				<input
					type="file"
					accept="application/json,.json"
					disabled={store.sync.busy}
					onchange={(e) => restore(e.currentTarget)}
				/>
			</label>
			{#if backupNote}<p role="status">{backupNote}</p>{/if}
		{/if}
	</section>
{:else if stage === 'ask-program'}
	<section class="card setup" data-testid="ask-program">
		<div class="program-top">
			{@render back()}
			<span aria-hidden="true"><Mascot size={64} /></span>
		</div>
		<h2>Which schedule would you like? 🌸</h2>
		<p class="muted">
			Pick the one you follow, or the one your clinic gave you. Not sure? The standard WIH program
			is a good place to start. You can switch any time in Settings, and every part of it can be
			edited.
		</p>
		<div class="programs">
			{#each PROGRAMS as program (program.id)}
				{const rows = $derived(previews.find((p) => p.id === program.id)?.rows ?? [])}
				<div class="option">
					<button
						class="program"
						data-program={program.id}
						onclick={() => store.chooseProgram(program.id)}
					>
						<strong>{program.label}</strong>
						<span class="muted">{program.blurb}</span>
					</button>
					<details class="preview">
						<summary>See the schedule</summary>
						<ul>
							{#each rows as row (row.label + row.days)}
								<li>
									<strong>{row.label}</strong>
									<span class="muted">{row.days}</span>
									<span>{row.detail}</span>
								</li>
							{/each}
						</ul>
					</details>
				</div>
			{/each}
		</div>
	</section>
{:else if stage === 'ask-dilators'}
	<div class="holder" aria-hidden="true"><Mascot size={144} /></div>
	<section class="card setup held-card" data-testid="ask-dilators">
		{@render back()}
		<h2>Which dilators do you have? 🌸</h2>
		<p class="muted">
			Tick every set you have. You can add or remove sets any time in Settings, and mix dilators
			from different sets in one schedule.
		</p>
		<div class="programs">
			{#each DILATOR_SETS as set (set.id)}
				<label class={['program set', { on: ticked.includes(set.id) }]}>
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
{:else if stage === 'ask-streak'}
	<section class="card setup" data-testid="ask-streak">
		{@render back()}
		{@render buddy('center')}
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
{:else if stage === 'ask-sound'}
	<section class="card setup" data-testid="ask-sound">
		{@render back()}
		{@render buddy('right')}
		<h2>Sound check</h2>
		<SoundCheck />
		<button class="btn ghost" onclick={() => store.finishSoundCheck()}>Continue</button>
	</section>
{:else if stage === 'confirm'}
	<section class="card setup" data-testid="confirm-week">
		{@render back()}
		<h2>Does this look right?</h2>
		<p class="muted">
			Surgery on <strong>{formatLongDate(week.surgeryDate)}</strong>, which is Day 1.
		</p>

		<div class="here">
			{@render buddy('center')}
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
						{week.sessionsPerDay === 1 ? 'One session' : `${week.sessionsPerDay} sessions`} a day{week.pattern
							? `, ${week.pattern}`
							: ''}, about
						{week.minutesPerSession} minutes each.{#if week.pattern && !week.sessionToday}
							No session today.{/if}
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
	:has(> .buddy) {
		position: relative;
		margin-top: 52px;
	}
	.buddy {
		position: absolute;
		top: -52px;
		justify-self: center;
		pointer-events: none;
	}
	.buddy.right {
		right: 16px;
	}
	.holder {
		display: grid;
		justify-items: center;
		pointer-events: none;
	}
	.file {
		position: relative;
	}
	.file:focus-within {
		outline: 2px solid var(--accent-strong);
	}
	.file input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		cursor: pointer;
	}
	.setup {
		display: grid;
		justify-items: center;
		gap: 0.8rem;
		text-align: center;
		padding: 1.4rem 1.1rem;
	}
	.setup.held-card {
		gap: 0.55rem;
	}
	.held-card .set {
		padding-block: 0.65rem;
	}
	h2 {
		font-size: 1.4rem;
		font-weight: 900;
	}
	.elsewhere {
		display: grid;
		gap: 0.5rem;
		justify-items: center;
		text-align: center;
	}
	.program-top {
		display: flex;
		justify-self: stretch;
		justify-content: space-between;
		align-items: center;
	}
	.program-top span {
		transform: rotate(-15deg);
		pointer-events: none;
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
	.option {
		display: grid;
		gap: 0.4rem;
	}
	.preview {
		text-align: left;
		font-size: 0.9rem;
	}
	.preview summary {
		cursor: pointer;
		color: var(--accent-strong);
		font-weight: 700;
		padding: 0.1rem 0.4rem;
	}
	.preview ul {
		list-style: none;
		display: grid;
		gap: 0.5rem;
		margin-top: 0.5rem;
		padding: 0.7rem 0.8rem;
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--accent-soft) 40%, var(--surface));
	}
	.preview li {
		display: grid;
		gap: 0.1rem;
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
		width: 100%;
		container-type: inline-size;
		gap: 0.3rem;
		justify-items: center;
		font-weight: 700;
	}
	.field input {
		min-width: 0;
		max-width: 100%;
		font-size: clamp(16px, 9cqi, 1.1rem);
		padding: 0.6rem min(0.9rem, 5cqi);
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
