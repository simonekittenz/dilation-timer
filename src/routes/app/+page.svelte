<script lang="ts">
	import { onDestroy } from 'svelte';
	import { addDays, dayNumber, formatCompactDate, formatShortDate } from '#lib/dates.ts';
	import BatteryHint from '#lib/BatteryHint.svelte';
	import Mascot from '#lib/Mascot.svelte';
	import MilestoneCard from '#lib/MilestoneCard.svelte';
	import NewDilatorCard from '#lib/NewDilatorCard.svelte';
	import PushBackNote from '#lib/PushBackNote.svelte';
	import ReminderPrompt from '#lib/ReminderPrompt.svelte';
	import Schedule from '#lib/Schedule.svelte';
	import Setup from '#lib/Setup.svelte';
	import { sinceLastSession } from '#lib/sinceLast.ts';
	import StreakCard from '#lib/StreakCard.svelte';
	import YearCard from '#lib/YearCard.svelte';
	import { describePattern } from '#lib/dayPattern.ts';
	import { daysUntilDilation, isRestPhase, nextSessionDate, plannedPhase } from '#lib/schedule.ts';
	import { isSettingUp } from '#lib/setup.ts';
	import { store } from '#lib/store.svelte.ts';
	import DilatorName from '#lib/DilatorName.svelte';
	import Swatch from '#lib/Swatch.svelte';
	import Timer from '#lib/Timer.svelte';
	import UpdateBanner from '#lib/UpdateBanner.svelte';
	import { resolveSteps } from '#lib/dilators.ts';

	const phase = $derived(store.todayPhase);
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
	const nextSlot = $derived(store.nextSlot);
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
	const lateSteps = $derived(late ? resolveSteps(store.settings.dilators, late.phase.steps) : []);
</script>

{#if store.active && !settingUp}
	<!-- a session is on screen: keep the top quiet, so the timer has the focus -->
	<p class="session-meta">
		{sessionMeta}
	</p>
{:else}
	<header>
		<h1>{dateLabel} <span class="sparkle">✿</span></h1>
		<!-- while setting up, "Day N" would just be a guess, so it isn't shown yet -->
		<p class="muted">
			{#if settingUp}
				&nbsp;
			{:else if day < 1}
				Starts in {1 - day} day{1 - day === 1 ? '' : 's'}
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
{#if store.reminderNote}
	<p class="card reminder-note" role="status">{store.reminderNote}</p>
{/if}

{#if late && !store.active && !settingUp}
	<section class="late card" data-testid="late-night">
		<h2>Still up? 🌙</h2>
		<p class="muted">
			Yesterday's evening session is still open. A session now can count as that late-night one.
		</p>
		<ol class="steps">
			{#each lateSteps as st, i (i)}
				<li>
					<span class="who">
						<Swatch color={st.color} size={20} />
						<DilatorName label={st.label} nickname={st.nickname} />
					</span>
					<span class="mins">{st.minutes} min</span>
				</li>
			{/each}
		</ol>
		<button class="btn" onclick={() => store.startLateNight()}>
			Start late-night session (yesterday evening)
		</button>
	</section>
{/if}

{#if settingUp}
	<Setup />
{:else if store.active}
	<div class="come-in"><Timer /></div>
{:else if phase && isRestPhase(phase)}
	<section class="rest card">
		<Mascot size={96} />
		<h2>Rest day 🌸</h2>
		<p class="muted">
			No dilation today.
			{#if untilDilation !== null}
				Dilation starts in {untilDilation} day{untilDilation === 1 ? '' : 's'}.
			{/if}
		</p>
		<a class="btn ghost small" href="/app/custom">✨ Do a custom session anyway</a>
	</section>
{:else if dayOff}
	<section class="rest card" data-testid="day-off">
		<Mascot size={96} />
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
	</section>
{:else if intro}
	<NewDilatorCard />
{:else if phase}
	<div class="today">
		<section class="routine card">
			<h2>Today's routine 🎀</h2>
			<ol class="steps">
				{#each steps as st, i (i)}
					<li>
						<span class="who">
							<Swatch color={st.color} size={20} />
							<DilatorName label={st.label} nickname={st.nickname} />
						</span>
						<span class="mins">{st.minutes} min</span>
					</li>
				{/each}
			</ol>
			{#if since && !since.recent}
				<p class="muted since" data-testid="since-last">Last session {since.ago}</p>
			{/if}
			<div class="actions">
				<button
					class={['btn', { ghost: !!late || !!since?.recent }]}
					onclick={() => store.start(nextSlot?.slot ?? null)}
				>
					{nextSlot ? `Start ${nextSlot.label.toLowerCase()} session` : 'Start an extra session'}
					{#if since?.recent}
						<span class="after" data-testid="since-last">Last session {since.ago}</span>
					{/if}
				</button>
				<a class="btn ghost" href="/app/custom">✨ Custom session</a>
			</div>
		</section>
		<div class="side">
			<h2 class="sub">Schedule ♡</h2>
			<Schedule />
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

<style>
	header {
		margin-bottom: 1.2rem;
	}
	.since {
		font-size: 0.9rem;
		margin-top: 0.4rem;
	}
	/* the button says it too when the last session was only a short while ago, and is quiet then: it is not asking to be pressed */
	.after {
		display: block;
		margin-top: 0.15rem;
		font-size: 0.82rem;
		font-weight: 700;
		opacity: 0.92;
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
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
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
		font-size: 1.7rem;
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
	/* the two ways to start sit together, the same width */
	.actions {
		display: grid;
		gap: 0.55rem;
		width: 100%;
		margin-top: 0.3rem;
	}
	/* the dilators in two even columns (one on a narrow screen): names on the left, minutes lined up on the right */
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
		width: 100%;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr));
		gap: 0.45rem 1.4rem;
		color: var(--muted);
		font-weight: 600;
	}
	.steps li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem;
	}
	.steps .who {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-width: 0;
	}
	.steps .mins {
		flex: none;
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
