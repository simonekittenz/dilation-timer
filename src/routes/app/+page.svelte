<script lang="ts">
	import { onDestroy } from 'svelte';
	import {
		addDays,
		dayNumber,
		formatCompactDate,
		formatLongDate,
		formatShortDate
	} from '#lib/dates.ts';
	import BackToSite from '#lib/BackToSite.svelte';
	import BatteryHint from '#lib/BatteryHint.svelte';
	import Mascot from '#lib/Mascot.svelte';
	import MilestoneCard from '#lib/MilestoneCard.svelte';
	import NewDilatorCard from '#lib/NewDilatorCard.svelte';
	import NewsCard from '#lib/NewsCard.svelte';
	import { news } from '#lib/news.svelte.ts';
	import PushBackNote from '#lib/PushBackNote.svelte';
	import ReminderPrompt from '#lib/ReminderPrompt.svelte';
	import Schedule from '#lib/Schedule.svelte';
	import Setup from '#lib/Setup.svelte';
	import { sinceLastSession } from '#lib/sinceLast.ts';
	import StreakCard from '#lib/StreakCard.svelte';
	import CheckinOffer from '#lib/CheckinOffer.svelte';
	import DiagnosticsNotice from '#lib/DiagnosticsNotice.svelte';
	import YearCard from '#lib/YearCard.svelte';
	import { describePattern } from '#lib/dayPattern.ts';
	import {
		daysUntilDilation,
		isOpen,
		isRestPhase,
		nextOpenSlot,
		nextSessionDate,
		plannedPhase
	} from '#lib/schedule.ts';
	import type { SlotId } from '#lib/types.ts';
	import { isSettingUp } from '#lib/setup.ts';
	import { store } from '#lib/store.svelte.ts';
	import DilatorName from '#lib/DilatorName.svelte';
	import Swatch from '#lib/Swatch.svelte';
	import Timer from '#lib/Timer.svelte';
	import UpdateBanner from '#lib/UpdateBanner.svelte';
	import { updates } from '#lib/updates.svelte.ts';
	import { PLAY_TEST_URL } from '#lib/welcome.ts';
	import { displayName, resolveSteps } from '#lib/dilators.ts';

	const phase = $derived(store.todayPhase);
	// Pin the displayed prompt even after it is seen. Don't queue up the rest on dismissal.
	let shownId = $state<string>();
	let skipped = $state.raw<string[]>([]);
	function dismissNews() {
		skipped = news.visible.map((item) => item.id);
		shownId = undefined;
	}
	const prompt = $derived(
		shownId === undefined ? news.prompt(skipped) : news.visible.find((item) => item.id === shownId)
	);
	// first run: we don't know the surgery date yet, or haven't confirmed the week
	const settingUp = $derived(isSettingUp(store.settings));
	const day = $derived(dayNumber(store.settings.startDate, store.today));
	const dateLabel = $derived(
		new Date(store.now).toLocaleDateString(undefined, {
			weekday: 'long',
			month: 'long',
			day: 'numeric'
		})
	);
	// "Tue, Oct 20 · Day 48 · Week 6": built here as one string so no line-wrapping can eat a space
	const sessionMeta = $derived(
		[formatCompactDate(store.now), `Day ${day}`, phase?.label].filter(Boolean).join(' · ')
	);
	let pick = $state<{ date: string; slot: SlotId }>();
	function select(slot?: SlotId) {
		pick = slot ? { date: store.today, slot } : undefined;
	}
	const slots = $derived(store.todaySlots);
	const nextSlot = $derived(
		(pick?.date === store.today && slots.find((s) => s.slot === pick?.slot && isOpen(s))) ||
			nextOpenSlot(slots)
	);
	const allDone = $derived(slots.length > 0 && slots.every((s) => s.status === 'done'));
	const untilDilation = $derived(daysUntilDilation(store.settings.phases, day));
	// a day off inside a phase with sessions ("every other day", "Mon, Wed, Fri"): no session today, and when the next is
	const dayOff = $derived(
		!!phase && !isRestPhase(phase) && !plannedPhase(store.settings, store.today)
	);
	const nextSession = $derived(nextSessionDate(store.settings, addDays(store.today, 1)));
	const untilNext = $derived(nextSession ? dayNumber(store.today, nextSession) - 1 : null);
	const intro = $derived(store.dilatorIntro);
	// the "pushed back" note belongs to this visit: leave Today and it is gone, so Undo can't clash
	onDestroy(() => store.dismissPushBackNote());
	const steps = $derived(phase ? resolveSteps(store.settings.dilators, phase.steps) : []);
	const since = $derived(sinceLastSession(store.log, store.now));
	const late = $derived(store.lateNight);
	// a long name or a nickname needs the whole row: two to a row would break words in half
	const roomy = (list: typeof steps) =>
		list.some((st) => displayName(st.label, st.nickname).length > 10);
	const lateSteps = $derived(late ? resolveSteps(store.settings.dilators, late.phase.steps) : []);
</script>

{#snippet announcement()}
	{#if prompt && !(updates.showBanner && prompt.url === PLAY_TEST_URL)}
		<NewsCard item={prompt} shown={(id) => (shownId = id)} dismiss={dismissNews} />
	{/if}
{/snippet}

{#if store.active && !settingUp}
	<!-- a session is on screen: keep the top quiet, so the timer has the focus -->
	<p class="session-meta">
		{sessionMeta}
	</p>
{:else}
	<BackToSite />
	<header>
		<h1>{dateLabel}&nbsp;<span class="sparkle">✿</span></h1>
		<!-- while setting up, "Day N" would just be a guess, so it isn't shown yet -->
		<p class="muted">
			{#if settingUp || day < 1}
				&nbsp;
			{:else if phase}
				Day {day} · {phase.label}
			{:else}
				Day {day} · no phase covers today
			{/if}
		</p>
	</header>
{/if}

<UpdateBanner />
{#if !settingUp && !store.active}<MilestoneCard />{/if}
{#if !settingUp && !store.active}<PushBackNote />{/if}
{#if !settingUp && !store.active}<StreakCard />{/if}
{#if !settingUp && !store.active}<YearCard />{/if}
{#if !settingUp && !store.active}<DiagnosticsNotice />{/if}
{#if !settingUp && !store.active}<CheckinOffer />{/if}
{#if store.reminderNote}
	<p class="card reminder-note" role="status">{store.reminderNote}</p>
{/if}

{#if late && !store.active && !settingUp}
	<section class="late card" data-testid="late-night">
		<h2>Still up? 🌙</h2>
		<p class="muted">
			Yesterday's evening session is still open. A session now can count as that late-night one.
		</p>
		<ol class={['steps', { roomy: roomy(lateSteps) }]}>
			{#each lateSteps as st, i (i)}
				<li>
					<span class="who">
						<Swatch color={st.color} size={20} />
						<span><DilatorName label={st.label} nickname={st.nickname} /></span>
					</span>
					<span class="mins">{st.minutes} min</span>
				</li>
			{/each}
		</ol>
		<button
			class="btn"
			onclick={() => {
				select();
				store.startLateNight();
			}}
		>
			Start late-night session (yesterday evening)
		</button>
	</section>
{/if}

{#if settingUp}
	<Setup />
{:else if store.active}
	<div class="come-in"><Timer /></div>
{:else if day < 1}
	<section class="countdown">
		<Mascot size={144} />
		<div class="sign rest card">
			<h2>{day === 0 ? 'Surgery tomorrow' : `Surgery in ${1 - day} days`}</h2>
			<time datetime={store.settings.startDate}>{formatLongDate(store.settings.startDate)}</time>
			<p class="excited">So excited for you ♡</p>
			<p class="muted small-note">
				{#if day === 0}
					Tomorrow's the day. You've got this, and I'm right here with you.
				{:else if day > -7}
					Almost time. Rest up and be gentle with yourself.
				{:else}
					For now, just take care of yourself. I'll be here when it's time.
				{/if}
			</p>
		</div>
	</section>
{:else if phase && isRestPhase(phase)}
	<section class="countdown">
		<Mascot size={144} />
		<div class="sign rest card">
			<h2>Rest day</h2>
			<p class="muted">
				No dilation today.
				{#if untilDilation !== null}
					Dilation starts in {untilDilation} day{untilDilation === 1 ? '' : 's'}.
				{/if}
			</p>
			<a class="btn ghost small" href="/app/custom">✨ Do a custom session anyway</a>
		</div>
	</section>
{:else if dayOff}
	<section class="countdown" data-testid="day-off">
		<Mascot size={144} />
		<div class="sign rest card">
			<h2>No session today 🌸</h2>
			<p class="muted">
				This part of your schedule has sessions {describePattern(phase?.days)}.
				{#if untilNext !== null && nextSession}
					{untilNext === 1
						? 'The next one is tomorrow.'
						: `The next one is in ${untilNext} days, on ${formatShortDate(nextSession)}.`}
				{/if}
			</p>
			<a class="btn ghost small" href="/app/custom">✨ Do a custom session anyway</a>
		</div>
	</section>
{:else if intro}
	<NewDilatorCard />
{:else if phase}
	<div class="today">
		<section class="routine card">
			{#if !allDone}
				<span class="buddy" aria-hidden="true"><Mascot size={60} presenting /></span>
			{/if}
			<h2>{allDone ? 'All done for today ♡' : "Today's routine"}</h2>
			<ol class={['steps', { roomy: roomy(steps) }]}>
				{#each steps as st, i (i)}
					<li>
						<span class="who">
							<Swatch color={st.color} size={20} />
							<span><DilatorName label={st.label} nickname={st.nickname} /></span>
						</span>
						<span class="mins">{st.minutes} min</span>
					</li>
				{/each}
			</ol>
			{#if since}
				<p class="muted since" data-testid="since-last">Last session {since.ago}</p>
			{/if}
			<div class="actions">
				<button
					class={[
						'btn',
						{ ghost: !!late || !!since?.recent || !nextSlot || nextSlot.status === 'upcoming' }
					]}
					onclick={() => {
						store.start(nextSlot?.slot ?? null);
						select();
					}}
				>
					{nextSlot ? `Start ${nextSlot.label.toLowerCase()} session` : 'Start an extra session'}
				</button>
				<a class="btn ghost" href="/app/custom">✨ Custom session</a>
			</div>
		</section>
		<div class="side">
			{@render announcement()}
			<h2 class="sub">Schedule ♡</h2>
			<Schedule {slots} selected={nextSlot?.slot} {select} />
			<ReminderPrompt />
			<BatteryHint />
		</div>
	</div>
{:else}
	<p class="card muted">
		No routine covers today. Check the start date and phases in <a href="/app/settings">
			Settings
		</a>.
	</p>
{/if}

{#if !settingUp && !store.active && (!phase || isRestPhase(phase) || dayOff || intro)}
	{@render announcement()}
{/if}

<style>
	header {
		margin-bottom: 1.2rem;
	}
	.since {
		font-size: 0.9rem;
		margin-top: 0.4rem;
	}
	/* the session screen eases in (a soft rise and fade) instead of being just there */
	.come-in {
		animation: come-in 0.6s cubic-bezier(0.2, 0.8, 0.3, 1) both;
	}
	@keyframes come-in {
		from {
			opacity: 0;
			transform: translateY(18px) scale(0.97);
		}
	}
	:global(html.calm) .come-in {
		animation: none;
	}

	.reminder-note {
		margin-bottom: 1rem;
		font-weight: 700;
	}
	.session-meta {
		text-align: center;
		margin-bottom: 0.6rem;
		color: var(--muted);
		font-size: 0.85rem;
		font-weight: 800;
	}
	@media (orientation: landscape) and (max-height: 540px) {
		.session-meta {
			margin-bottom: 0.25rem;
			font-size: 0.75rem;
		}
	}
	h1 {
		font-size: clamp(1.35rem, 6vw, 1.7rem);
		font-weight: 900;
		color: var(--accent-strong);
	}
	.sparkle {
		font-size: 1.1rem;
	}
	.rest {
		display: grid;
		justify-items: center;
		gap: 0.5rem;
		text-align: center;
		padding: 1.5rem 1rem;
	}
	.countdown {
		display: grid;
		justify-items: center;
		margin-bottom: 1.4rem;
	}
	.sign {
		position: relative;
		width: min(100%, 23rem);
		margin-top: -21px;
	}
	/* Two little paws curl over the edge just below the mascot's smile. */
	.sign::before,
	.sign::after {
		content: '';
		position: absolute;
		top: -11px;
		left: calc(50% - 51px);
		width: 26px;
		height: 21px;
		border: 3px solid var(--bunny-line);
		border-radius: 50%;
		background: var(--bunny);
		transform: rotate(12deg);
	}
	.sign::after {
		left: auto;
		right: calc(50% - 51px);
		transform: rotate(-12deg);
	}
	.excited {
		margin-top: 0.4rem;
		font-weight: 800;
		color: var(--accent-strong);
	}
	.small-note {
		font-size: 0.9rem;
	}
	.late {
		display: grid;
		gap: 0.7rem;
		justify-items: start;
		margin-bottom: 1.2rem;
	}
	.late .btn {
		width: 100%;
	}
	.routine {
		display: grid;
		gap: 0.7rem;
		justify-items: start;
		margin-bottom: 1.4rem;
	}
	.today:has(.buddy) {
		padding-top: 14px;
	}
	.routine:has(.buddy) {
		position: relative;
	}
	.routine:has(.buddy) h2 {
		padding-right: 70px;
	}
	.buddy {
		position: absolute;
		top: -22px;
		right: 10px;
		pointer-events: none;
	}
	@media (max-width: 360px) {
		.routine:has(.buddy) h2 {
			font-size: 1.2rem;
		}
	}
	/* the two ways to start sit together, the same width */
	.actions {
		display: grid;
		grid-auto-rows: 1fr;
		gap: 0.55rem;
		width: 100%;
		margin-top: 0.3rem;
	}
	.actions .btn {
		display: grid;
		place-items: center;
	}
	/* the dilators in two even columns (one on a narrow screen): names on the left, minutes lined up on the right */
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
		width: 100%;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(clamp(45%, 8.4rem, 100%), 1fr));
		gap: 0.5rem 0.85rem;
		color: var(--muted);
		font-size: 0.875rem;
		font-weight: 600;
	}
	.steps.roomy {
		grid-template-columns: minmax(0, 1fr);
	}
	.steps li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.25rem;
	}
	.steps .who {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-width: 0;
		overflow-wrap: break-word;
	}
	.steps .mins {
		flex: none;
		font-weight: 800;
		font-variant-numeric: tabular-nums;
	}
	/* a phone held sideways: today's routine on the left, the schedule beside it */
	@media (orientation: landscape) and (max-height: 540px) {
		header {
			display: flex;
			align-items: baseline;
			flex-wrap: wrap;
			gap: 0 0.8rem;
			margin-bottom: 0.6rem;
		}
		h1 {
			font-size: 1.4rem;
		}
		.routine {
			gap: 0.5rem;
			padding: 0.8rem 1rem;
		}
		.routine h2 {
			font-size: 1.2rem;
		}
		.routine .btn {
			padding: 0.55rem 1rem;
		}
		.actions {
			gap: 0.4rem;
			margin-top: 0.1rem;
		}
		.today {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			gap: 1rem;
			align-items: start;
		}
		.routine {
			margin-bottom: 0;
		}
	}
	.sub {
		font-size: 1rem;
		font-weight: 800;
		color: var(--muted);
		margin-bottom: 0.6rem;
	}
</style>
