<script lang="ts">
	import {
		checkinOf,
		describeAnswer,
		hasAnswers,
		tone,
		type Answers,
		type CheckinField
	} from '#lib/checkin.ts';
	import { missingSlots, usualTime } from '#lib/addSession.ts';
	import CheckinForm from '#lib/CheckinForm.svelte';
	import { ask } from '#lib/dialog.svelte.ts';
	import { formatClock, formatLongDate } from '#lib/dates.ts';
	import HistoryCalendar from '#lib/HistoryCalendar.svelte';
	import { historyMonth, readHistoryView, saveHistoryView } from '#lib/historyCalendar.ts';
	import { shortLabel } from '#lib/dilators.ts';
	import Swatch from '#lib/Swatch.svelte';
	import { SLOT_EMOJI, SLOT_LABELS, slotsForDate } from '#lib/schedule.ts';
	import type { SlotId } from '#lib/types.ts';
	import { holdSeconds } from '#lib/stats.ts';
	import { yearTitle, yearToOffer } from '#lib/yearInReview.ts';
	import { store } from '#lib/store.svelte.ts';
	import { describeSwitch } from '#lib/switchHistory.ts';

	const groups = $derived(
		Object.entries(
			store.log.reduce<Record<string, typeof store.log>>((acc, e) => {
				(acc[e.date] ??= []).push(e);
				return acc;
			}, {})
		).sort(([a], [b]) => b.localeCompare(a))
	);
	const offered = $derived(yearToOffer(store.today, store.log));
	const time = (ms: number) =>
		new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
	const duration = (sec: number) =>
		sec < 60 || sec % 60 === 0 ? describeSwitch(sec * 1000) : formatClock(sec * 1000);

	let selecting = $state(false);
	let selected = $state<string[]>([]);
	function cancelSelection() {
		selecting = false;
		selected = [];
	}
	async function deleteSelected() {
		const ids = selected;
		if (
			await ask({
				title: `Delete ${ids.length} ${ids.length === 1 ? 'entry' : 'entries'}?`,
				message:
					ids.length === 1
						? 'It will be gone from your history.'
						: 'They will be gone from your history.',
				confirmLabel: 'Yes, delete',
				cancelLabel: 'Keep',
				danger: true
			})
		) {
			store.removeLogs(ids);
			cancelSelection();
		}
	}

	const checkin = $derived(checkinOf(store.settings));
	const pickedEntry = $derived(
		selected.length === 1 ? store.log.find((e) => e.id === selected[0] && !e.skipped) : undefined
	);
	const pickedHasAnswers = $derived(hasAnswers(pickedEntry?.checkin?.answers));
	/** What an entry answered, in the order of the questions; answers to questions that are gone are not shown. */
	const answered = (answers: Answers | undefined) =>
		checkin.fields.flatMap((field) => {
			const value = answers?.[field.id];
			return value === undefined ? [] : [{ field, value }];
		});

	/** 'toned t2' for an answer with a good and a bad end, nothing for the rest. */
	const toneOf = (field: CheckinField, value: number | string) => {
		const t = tone(field, value);
		return t === null ? undefined : `toned t${t}`;
	};

	// one entry at a time is open for its check-in
	let editing = $state<string | null>(null);
	let draft = $state<Answers>({});
	const askedFor = (answers: Answers | undefined) =>
		checkin.fields.filter((f) => f.on || answers?.[f.id] !== undefined);
	function editSelected() {
		if (!pickedEntry || (!checkin.on && !pickedHasAnswers)) return;
		editing = pickedEntry.id;
		draft = { ...pickedEntry.checkin?.answers };
		cancelSelection();
	}
	function revealEditor(panel: HTMLDivElement) {
		// Start below the running-session banner, clear of the bottom tabs.
		const banner = document.querySelector<HTMLElement>('.app-frame .running');
		panel.style.scrollMarginTop = `calc(${banner?.offsetHeight ?? 0}px + 1rem + env(safe-area-inset-top))`;
		panel.scrollIntoView({ block: 'start' });
	}
	function save(id: string) {
		store.saveCheckin(id, draft);
		editing = null;
		if (calendar) expanded = id;
	}
	function revealDetails(detail: HTMLDivElement) {
		const row = detail.parentElement;
		if (!row) return;
		const banner = document.querySelector<HTMLElement>('.app-frame .running');
		const nav = document.querySelector('.app-frame .shell > nav');
		const top = (banner?.offsetHeight ?? 0) + 16;
		const bottom = (nav?.getBoundingClientRect().top ?? window.innerHeight) - 12;
		const rect = row.getBoundingClientRect();
		// On short screens keep the collapse button in reach, even for a long note.
		if (rect.top < top || rect.bottom > bottom) {
			window.scrollBy(0, Math.min(rect.top - top, rect.bottom - bottom));
		}
	}

	// "I did one that isn't here": a session done but never logged, put in by hand
	let adding = $state(false);
	let day = $state('');
	let pick = $state<SlotId | null>(null);
	let at = $state('08:00');
	let addError = $state<string | null>(null);
	let added = $state(false);
	let view = $state(readHistoryView());
	let activeDate = $state(store.today);
	let expanded = $state<string | null>(null);
	const calendar = $derived(view === 'calendar');
	const locked = $derived(adding || selecting || editing !== null);
	const visibleGroups = $derived(
		calendar ? groups.filter(([date]) => date === activeDate) : groups
	);
	const month = $derived(historyMonth(store.settings, store.log, activeDate, store.today));
	const scheduled = $derived(month.days.some((d) => d.date === activeDate && d.planned > 0));

	function chooseDate(date: string) {
		activeDate = date;
		expanded = null;
		added = false;
	}
	function changeView(next: typeof view) {
		if (next === view) return;
		view = next;
		saveHistoryView(next);
		chooseDate(activeDate);
	}

	const theDay = $derived(adding && day ? day : calendar ? activeDate : store.today);
	const planned = $derived(slotsForDate($state.snapshot(store.settings), theDay, '00:00', []));
	const open = $derived(
		missingSlots($state.snapshot(store.settings), theDay, $state.snapshot(store.log))
	);
	// a part of the day that is no longer open (another day was picked) is not chosen
	const chosen = $derived(open.some((s) => s.slot === pick) ? pick : null);

	function toggleAdd() {
		added = false;
		addError = null;
		adding = !adding;
		if (adding) {
			day = calendar ? activeDate : store.today;
			pick = null;
		}
	}
	function choose(slot: SlotId) {
		pick = slot;
		at = usualTime(slot);
		addError = null;
	}
	function putIn() {
		if (chosen === null || !day) return;
		const result = store.addSession(theDay, chosen, at);
		if (!result.ok) {
			addError = result.error;
			return;
		}
		if (calendar) chooseDate(theDay);
		adding = false;
		addError = null;
		added = true;
	}
</script>

<div class={['heading', { calendar }]}>
	<h1>History</h1>
	<div class="views" role="group" aria-label="History view">
		<button
			class="chip"
			aria-pressed={!calendar}
			disabled={locked}
			onclick={() => changeView('list')}
		>
			List
		</button>
		<button
			class="chip"
			aria-pressed={calendar}
			disabled={locked}
			onclick={() => changeView('calendar')}
		>
			Calendar
		</button>
	</div>
</div>

{#snippet links()}
	{#if store.log.some((e) => !e.skipped)}
		<a class="statslink" href="/app/history/stats" data-testid="stats-link">
			<span class="text">
				<span class="label">Statistics</span>
				<span class="hint">Time per dilator, your days and streaks, swap times</span>
			</span>
			<span class="chev" aria-hidden="true">›</span>
		</a>
	{/if}

	{#if offered !== null}
		<a class="statslink" href="/app/history/year" data-testid="year-link">
			<span class="text">
				<span class="label">{yearTitle(offered, store.settings.mascot)} ✿</span>
				<span class="hint">Your year with the dilators, looked back on</span>
			</span>
			<span class="chev" aria-hidden="true">›</span>
		</a>
	{/if}
{/snippet}

{#if calendar}
	<HistoryCalendar
		{month}
		selected={activeDate}
		today={store.today}
		onselect={chooseDate}
		disabled={locked}
	/>
	<h2 aria-live="polite">{formatLongDate(activeDate)}</h2>
{:else}
	{@render links()}
{/if}

{#if selecting}
	<div class="actions sticky-head stuck">
		<button class="btn ghost small" onclick={cancelSelection}>Cancel</button>
		{#if pickedEntry && (checkin.on || pickedHasAnswers)}
			<button class="btn ghost small" data-testid="checkin-edit" onclick={editSelected}>
				{pickedHasAnswers ? 'Edit check-in' : 'Add check-in'}
			</button>
		{/if}
		<button class="btn small" disabled={!selected.length} onclick={deleteSelected}>
			Delete ({selected.length})
		</button>
	</div>
{:else if !calendar || editing === null}
	<div class="addrow">
		{#if !calendar || adding || (activeDate <= store.today && scheduled && open.length > 0)}
			<button
				class="btn ghost small addbtn"
				data-testid="add-session"
				aria-expanded={adding}
				onclick={toggleAdd}
			>
				{calendar && adding ? 'Cancel' : "I did one that isn't here"}
			</button>
		{/if}
		{#if visibleGroups.length && !adding && editing === null}
			<button
				class="btn ghost small addbtn"
				onclick={() => {
					expanded = null;
					added = false;
					selecting = true;
				}}
			>
				Select
			</button>
		{/if}
		{#if added}
			<p class="muted notice" role="status">Added ♡ Your streak is updated.</p>
		{/if}
	</div>
{/if}

{#if adding}
	<section class="card addcard" data-testid="add-session-card">
		<h2>Put one in</h2>
		<p class="muted hint">
			For a session you did but never logged, like on a flight. It counts for your streak.
		</p>
		<input
			type="date"
			class="field"
			aria-label="Day"
			min={store.settings.startDate}
			max={store.today}
			onchange={() => (addError = null)}
			bind:value={day}
		/>
		{#if open.length > 0}
			<div class="slots" role="group" aria-label="Part of the day">
				{#each open as s (s.slot)}
					<button
						class="chip"
						aria-pressed={chosen === s.slot}
						data-testid="add-slot-{s.slot}"
						onclick={() => choose(s.slot)}
					>
						{s.label}
					</button>
				{/each}
			</div>
			<input type="time" class="field" aria-label="Time" bind:value={at} />
		{:else if planned.length === 0}
			<p class="muted">No sessions are planned that day.</p>
		{:else}
			<p class="muted">Everything planned for that day is already in your history ♡</p>
		{/if}
		{#if addError}
			<p class="error" role="alert">{addError}</p>
		{/if}
		<button
			class="btn go"
			data-testid="add-session-go"
			disabled={!day || chosen === null}
			onclick={putIn}
		>
			Add it
		</button>
	</section>
{/if}

{#if calendar && !visibleGroups.length}
	<p class="card muted">
		{!scheduled
			? 'No sessions planned for this day.'
			: activeDate > store.today
				? 'Your sessions will show up here once you do them ✿'
				: 'No sessions logged for this day yet.'}
	</p>
{:else if groups.length === 0}
	<p class="card muted">No sessions logged yet. Your first one will show up here ✿</p>
{/if}

{#each visibleGroups as [date, entries] (date)}
	{#if !calendar}
		<h2>
			{date} <span class="muted">· {entries.length} session{entries.length === 1 ? '' : 's'}</span>
		</h2>
	{/if}
	{#each entries as e (e.id)}
		{const slot = $derived(e.slot ? SLOT_LABELS[e.slot] : 'Session')}
		<div class="card entry">
			{#if selecting}
				<label class="pick">
					<input
						type="checkbox"
						data-testid="select-entry"
						aria-label="Select {slot}, {date}, {time(e.startedAt)}"
						value={e.id}
						bind:group={selected}
					/>
				</label>
			{/if}
			{#if calendar}
				{#snippet summary()}
					<span role="img" aria-label={slot}>{e.slot ? SLOT_EMOJI[e.slot] : '✿'}</span>
					<strong data-testid={expanded === e.id ? 'entry-time' : undefined}>
						<span>{time(e.startedAt)}</span>
						{#if expanded === e.id && !e.skipped && e.finishedAt > e.startedAt}
							<span>– {time(e.finishedAt)}</span>
						{/if}
					</strong>
					{#if hasAnswers(e.checkin?.answers)}<span role="img" aria-label="Check-in">♡</span>{/if}
					<span class="total">
						{e.skipped
							? 'Skipped'
							: duration(e.steps.reduce((sum, _, i) => sum + holdSeconds(e.steps, i), 0))}
						{#if !selecting}<span aria-hidden="true">{expanded === e.id ? '−' : '+'}</span>{/if}
					</span>
				{/snippet}
				{#if selecting}
					<div class="session">{@render summary()}</div>
				{:else}
					<button
						class="session"
						data-testid="calendar-session"
						aria-expanded={expanded === e.id}
						onclick={() => (expanded = expanded === e.id ? null : e.id)}
					>
						{@render summary()}
					</button>
				{/if}
			{/if}
			{#if !calendar || expanded === e.id}
				<div
					data-testid={calendar ? 'calendar-details' : undefined}
					class={{ detail: calendar }}
					{@attach calendar ? revealDetails : undefined}
				>
					{#if !calendar && e.slot}
						<span role="img" aria-label={slot}>{SLOT_EMOJI[e.slot]}</span>
					{/if}
					{#if e.skipped}
						{#if calendar}
							<span class="muted">{slot} skipped</span>
						{:else}
							<strong>Skipped</strong> <span class="muted">at {time(e.startedAt)}</span>
						{/if}
					{:else}
						{#if !calendar}
							<strong data-testid="entry-time">
								{time(e.startedAt)}{e.finishedAt > e.startedAt ? ` – ${time(e.finishedAt)}` : ''}
							</strong>
						{/if}
						{#if e.added}<small class="muted">added by hand</small>{/if}
						{#if e.custom}<small class="muted">custom session</small>{/if}
						<p class={['slots chips', { pairs: !calendar && e.steps.length === 4 }]}>
							{#each e.steps as st, i (i)}
								{const name = $derived(st.nickname ? `${st.label} ${st.nickname}` : st.label)}
								{const wait = $derived(i === 0 ? st.readySeconds : st.switchSeconds)}
								<span class="step">
									<span role="img" aria-label={name} title={name}>
										<Swatch color={st.color ?? '#ff9ccb'} size={18} />
										{calendar ? name : shortLabel(st.label)}
									</span>
									<span class="hold">
										{calendar ? 'Held ' : ''}{duration(holdSeconds(e.steps, i))}
									</span>
									{#if calendar}
										<small class="muted">Planned {duration(st.plannedMinutes * 60)}</small>
									{/if}
									{#if wait !== undefined}
										<small class="muted" data-testid={i === 0 ? 'ready-time' : 'swap-time'}>
											{i === 0 ? 'Ready' : 'Swap'}
											{duration(wait)}
										</small>
									{/if}
								</span>
							{/each}
						</p>
						{#if e.checkin && answered(e.checkin.answers).length > 0}
							<p class="answers" data-testid="checkin-answers">
								{#each answered(e.checkin.answers) as { field, value } (field.id)}
									{#if field.kind === 'note'}
										<em class="note">“{value}”</em>
									{:else}
										<span class={['answer', toneOf(field, value)]}>
											{field.label}: <strong>{describeAnswer(field, value)}</strong>
										</span>
									{/if}
								{/each}
							</p>
						{/if}
					{/if}
				</div>
			{/if}
			{#if editing === e.id}
				<div class="panel" {@attach revealEditor}>
					<CheckinForm fields={askedFor(e.checkin?.answers)} bind:answers={draft} />
					<div class="actions">
						<button class="btn small" data-testid="checkin-save" onclick={() => save(e.id)}>
							Save
						</button>
						<button class="btn ghost small" onclick={() => (editing = null)}>Cancel</button>
					</div>
				</div>
			{/if}
		</div>
	{/each}
{/each}

{#if calendar && !locked}
	{@render links()}
{/if}

<style>
	.heading,
	.session {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.45rem;
	}
	.heading {
		justify-content: space-between;
		margin-bottom: 0.8rem;
	}
	.heading.calendar {
		padding-bottom: 14px;
	}
	.views {
		background: var(--accent-soft);
		border-radius: 999px;
	}
	.views .chip[aria-pressed='false'] {
		background: transparent;
	}
	.session {
		border: 0;
		background: none;
		min-height: 2.75rem;
		padding: 0;
		font: inherit;
		color: inherit;
		cursor: pointer;
	}
	button.session {
		width: 100%;
	}
	.entry:has(.session) {
		padding-block: 0.2rem;
	}
	.entry:has(.session) .pick {
		margin: 0.55rem 0 0 0.4rem;
	}
	.total {
		display: inline-flex;
		gap: 0.35em;
		margin-left: auto;
	}
	.total,
	.session strong span {
		white-space: nowrap;
	}
	@media (max-width: 22rem) {
		.session {
			gap: 0.3rem;
			font-size: 0.93rem;
		}
	}
	.detail {
		padding-bottom: 0.5rem;
		overflow-wrap: anywhere;
	}
	.detail .chips {
		margin: 0 0 0.5rem;
	}
	.detail .step {
		flex-basis: 100%;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: baseline;
		gap: 0.1rem 0.5rem;
		padding-top: 0.35rem;
		border-top: 1px solid var(--line);
	}
	.detail .step > :nth-child(even) {
		text-align: right;
	}
	.detail .hold {
		font-weight: 700;
	}
	.addrow:empty {
		display: none;
	}
	/* a row like the ones in the Settings menu */
	.statslink {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 1rem;
		padding: 0.9rem 1.1rem;
		border: 2px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--ink);
		text-decoration: none;
	}
	.statslink:active {
		transform: scale(0.99);
	}
	.statslink .text {
		display: grid;
		gap: 0.15rem;
		min-width: 0;
	}
	.statslink .label {
		font-size: 1rem;
		font-weight: 700;
	}
	.statslink .hint {
		font-size: 0.82rem;
		line-height: 1.35;
		color: var(--muted);
	}
	.statslink .chev {
		flex: none;
		font-size: 1.4rem;
		line-height: 1;
		color: var(--muted);
	}
	.addrow {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem 0.8rem;
		margin-bottom: 1rem;
	}
	.addbtn {
		min-height: 2.75rem;
	}
	.notice {
		font-size: 0.85rem;
	}
	.addcard {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.7rem;
		margin-bottom: 1rem;
	}
	.addcard h2 {
		margin: 0;
		font-size: 1.1rem;
		font-weight: 900;
	}
	.hint {
		font-size: 0.85rem;
		line-height: 1.4;
	}
	.field {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		min-height: 2.75rem;
		font-size: 16px;
	}
	.slots {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.chip {
		appearance: none;
		min-height: 2.75rem;
		padding: 0.45rem 1rem;
		border: 0;
		border-radius: 999px;
		background: color-mix(in srgb, var(--accent-soft) 75%, var(--surface));
		color: var(--accent-strong);
		font: inherit;
		font-weight: 800;
		cursor: pointer;
	}
	.chip[aria-pressed='true'] {
		background: linear-gradient(180deg, var(--accent), var(--accent-strong));
		color: var(--accent-ink);
	}
	.chip:active {
		transform: scale(0.96);
	}
	.error {
		color: var(--warn);
		font-weight: 700;
		font-size: 0.9rem;
	}
	.go {
		min-height: 2.75rem;
		justify-self: start;
	}
	h1 {
		margin: 0;
		font-weight: 900;
		color: var(--accent-strong);
	}
	h2 {
		font-size: 1rem;
		margin: 1.2rem 0 0.5rem;
	}
	.chips {
		margin-top: 0.35rem;
	}
	.step {
		font-size: 0.95rem;
	}
	.hold {
		white-space: nowrap;
	}
	.step small {
		display: block;
	}
	@media (max-width: 28rem) {
		.pairs .step {
			flex-basis: calc(50% - 0.25rem);
		}
	}
	.entry {
		position: relative;
		padding: 0.7rem 0.85rem;
		margin-bottom: 0.5rem;
	}
	.pick {
		float: right;
	}
	.pick::after {
		content: '';
		position: absolute;
		inset: 0;
		cursor: pointer;
	}
	.pick input {
		position: relative;
		z-index: 1;
		width: 1.25rem;
		height: 1.25rem;
		accent-color: var(--accent-strong);
	}
	.answers {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.4rem;
		margin-top: 0.3rem;
		font-size: 0.85rem;
	}
	.answer {
		padding: 0.1rem 0.55rem;
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--ink);
		border: 2px solid transparent;
	}
	/* the tone is a small tinted border and dot beside the words, which still say everything */
	.answer.t0 {
		--tone: 111, 207, 161;
	}
	.answer.t1 {
		--tone: 190, 215, 110;
	}
	.answer.t2 {
		--tone: 255, 196, 100;
	}
	.answer.t3 {
		--tone: 255, 150, 100;
	}
	.answer.t4 {
		--tone: 255, 95, 140;
	}
	.answer.toned {
		border-color: rgba(var(--tone), 0.7);
		background: rgba(var(--tone), 0.16);
	}
	.answer.toned::before {
		content: '';
		display: inline-block;
		width: 0.55rem;
		height: 0.55rem;
		margin-right: 0.35rem;
		border-radius: 50%;
		background: rgb(var(--tone));
	}
	.note {
		flex-basis: 100%;
		color: var(--muted);
		overflow-wrap: anywhere;
	}
	.panel {
		margin-top: 0.8rem;
		display: grid;
		gap: 0.8rem;
		padding-top: 0.8rem;
		border-top: 2px dashed var(--line);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
	}
	.actions .btn {
		min-height: 2.75rem;
	}
</style>
