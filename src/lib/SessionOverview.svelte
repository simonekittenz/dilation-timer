<script lang="ts">
	import { formatDuration } from './customSession';
	import { formatClock, formatClockTime } from './dates';
	import DilatorName from './DilatorName.svelte';
	import { must } from './must';
	import { isLastStep, isOverrun, isPaused, remainingMs, sessionOverview } from './session';
	import { describeSeconds } from './stats';
	import { store } from './store.svelte';
	import Swatch from './Swatch.svelte';
	import type { Settings } from './types';

	type Toggle = 'startScreen' | 'showStartTimer' | 'swapCountdown' | 'showSwapTimer';

	function save(patch: Partial<Settings>) {
		store.updateSettings({ ...$state.snapshot(store.settings), ...patch });
	}

	let { asked, onclose }: { asked: boolean; onclose: () => void } = $props();

	const s = $derived(must(store.active, 'an active session'));
	const overview = $derived(sessionOverview(s, store.now, store.switchWindowFor));
	const left = $derived(remainingMs(s, store.now));
	const swaps = $derived(
		overview.rows.flatMap((r) => (r.swapSeconds !== undefined ? [r.swapSeconds] : []))
	);
	const averageSwap = $derived(
		swaps.length ? swaps.reduce((a, b) => a + b, 0) / swaps.length : null
	);
	const range = (from: number, to: number, estimated: boolean) =>
		`${estimated ? '~' : ''}${formatClockTime(from)} – ${formatClockTime(to)}`;

	function showOverview(dialog: HTMLDialogElement) {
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

{#snippet toggle(key: Toggle, label: string, hint = '')}
	<label>
		<span>
			{label}{#if hint}<small>{hint}</small>{/if}
		</span>
		<input
			type="checkbox"
			checked={store.settings[key] !== false}
			onchange={(e) => save({ [key]: e.currentTarget.checked })}
			aria-label={label}
		/>
	</label>
{/snippet}

<dialog
	class="backdrop"
	aria-label="Session overview"
	{@attach showOverview}
	oncancel={onclose}
	onclick={(e) => e.target === e.currentTarget && onclose()}
>
	<div class="sheet">
		<header>
			<h2>Your session</h2>
			<button class="close" onclick={onclose} aria-label="Close">✕</button>
		</header>
		<div class="content">
			<div class="intro">
				<section>
					<h3>About this step</h3>
					{#if s.phase === 'start'}
						<p>
							I time how long you take to get ready. Gently bring in your first dilator, then tap Go
							to start the dilation timer.
						</p>
						{@render toggle('startScreen', 'Start screen', 'For your next sessions')}
						{#if store.settings.startScreen !== false}
							{@render toggle('showStartTimer', 'Clock on the start screen')}
						{:else}
							<p>Next time, the dilation timer will start right away.</p>
						{/if}
					{:else if s.phase === 'running'}
						<p>
							{#if isOverrun(s, store.now)}
								Your planned time is up ♡ I’m counting up now. Tap Finish whenever you’re ready.
							{:else}
								{#if isPaused(s)}
									The timer is paused. Tap Continue when you’re ready.
								{:else}
									Keep this dilator in while I count down. Tap Pause for a break.
								{/if}
								Use − or + to adjust your time.
								{#if !isLastStep(s)}
									I’ll let you know when to swap, or tap Next dilator to swap sooner. To end early,
									tap Stop, then Stop and save.
								{:else if s.keepGoing}
									I’ll count up after zero until you tap Finish. To end early, tap Finish now.
								{:else}
									Your session ends at zero, or tap Finish now to end early.
								{/if}
							{/if}
						</p>
					{:else if s.phase === 'switch'}
						<p>
							I time how long you take to swap. Gently take out this dilator and bring in the next
							one. Tap “I switched” to start the next timer.
						</p>
						{@render toggle(
							'swapCountdown',
							'Countdown between swaps',
							store.swapCountdown
								? 'I’ll remind you when the countdown ends.'
								: 'No reminders. Take your time ♡'
						)}
						{#if !store.swapCountdown}
							{@render toggle('showSwapTimer', 'Swap timer', 'Show how long the swap has taken')}
						{/if}
						<a href="/app/settings/swapping">More swap settings ›</a>
					{:else}
						<p>
							All done ♡ Gently take out your last dilator.
							{#if asked}Fill in the check-in if you’d like.{/if}
							Tap Yay to save your session.
						</p>
					{/if}
				</section>
				<nav class="goto" aria-label="Look at something else" data-testid="overview-links">
					<a href="/app/history">📖 History</a>
					<a href="/app/history/stats">📊 Statistics</a>
					<a href="/app/settings">🎀 Settings</a>
				</nav>
			</div>
			<ol class="rows" data-testid="overview">
				{#each overview.rows as row, i (i)}
					<li class={row.status}>
						<span class="mark" aria-hidden="true">
							{#if row.status === 'done'}✓{:else}<Swatch color={row.color} size={16} />{/if}
						</span>
						<span class="what">
							<span class="name"><DilatorName label={row.label} nickname={row.nickname} /></span>
							<span class="when">
								{range(row.startAt, row.endAt, row.estimated)}
								{#if row.status === 'now' && s.phase === 'running'}
									· {left > 0 ? `${formatClock(left)} left` : `+${formatClock(-left)} extra`}{/if}
							</span>
							{#if row.readySeconds !== undefined}
								<span class="extra" data-testid="ready-time">
									Ready after {describeSeconds(row.readySeconds)}
								</span>
							{/if}
							{#if row.swapSeconds !== undefined}
								<span class="extra" data-testid="swap-time">
									Swapped in {describeSeconds(row.swapSeconds)}
								</span>
							{/if}
						</span>
						<span class="len">{formatDuration(row.minutes)}</span>
					</li>
				{/each}
			</ol>
			<dl class="totals">
				<div>
					<dt>Started</dt>
					<dd>{formatClockTime(overview.startedAt)}</dd>
				</div>
				<div>
					<dt>{overview.finishAt === null ? 'Finished' : 'Done around'}</dt>
					<dd>
						{overview.finishAt === null
							? formatClockTime(overview.rows.at(-1)?.endAt ?? store.now)
							: formatClockTime(overview.finishAt)}
					</dd>
				</div>
				<div>
					<dt>Total</dt>
					<dd>{formatDuration(overview.plannedMinutes)}</dd>
				</div>
			</dl>
			{#if averageSwap !== null}
				<p class="swaps" data-testid="swap-average">
					{swaps.length === 1 ? 'One swap' : `${swaps.length} swaps`} so far, about
					<strong>{describeSeconds(averageSwap)}</strong> each
				</p>
			{/if}
			<p class="note">
				Times with ~ are a guess: they move if you pause, add minutes, or switch late.
			</p>
		</div>
	</div>
</dialog>

<style>
	.backdrop::backdrop {
		background: transparent;
	}
	.backdrop[open] {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100dvh;
		max-width: none;
		max-height: none;
		margin: 0;
		border: 0;
		padding: calc(12px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right))
			calc(12px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left));
		overflow: hidden;
		color: var(--ink);
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		place-items: end center;
		background: rgba(60, 30, 50, 0.35);
		background: color-mix(in srgb, var(--ink) 35%, transparent);
		animation: fade 0.15s ease-out;
	}
	.sheet {
		width: min(520px, 100%);
		max-height: 100%;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border-radius: 28px;
		background: var(--surface);
		box-shadow: 0 -8px 30px rgba(255, 105, 170, 0.25);
		animation: rise 0.2s ease-out;
	}
	.content {
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 0 min(1.1rem, 4vw) 1.2rem;
	}
	section {
		margin-bottom: 0.7rem;
		padding: 0.7rem 0.9rem;
		border-radius: 18px;
		background: color-mix(in srgb, var(--accent-soft) 45%, var(--surface));
		font-size: 0.9rem;
	}
	h3 {
		margin: 0 0 0.2rem;
		font-size: 1rem;
		font-weight: 900;
		color: var(--accent-strong);
	}
	section a {
		display: inline-block;
		padding-top: 0.4rem;
		color: var(--accent-strong);
		font-weight: 800;
	}
	label {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 2.7rem;
		padding: 0.3rem 0;
		font-weight: 800;
	}
	label span {
		flex: 1;
	}
	small {
		display: block;
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--muted);
	}
	input[type='checkbox'] {
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		accent-color: var(--accent-strong);
	}
	/* three ways out, kept apart from the timer's controls: the timer carries on, and a strip on the other pages leads back */
	.goto {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-bottom: 0.8rem;
	}
	.goto a {
		flex: 1;
		padding: 0.45rem 0.3rem;
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--accent-strong);
		font-size: 0.85rem;
		font-weight: 800;
		text-align: center;
		text-decoration: none;
		white-space: nowrap;
	}
	header {
		flex: none;
		padding: 0.8rem min(1.1rem, 4vw) 0;
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 0.6rem;
	}
	h2 {
		font-size: 1.2rem;
		font-weight: 900;
		color: var(--accent-strong);
	}
	.close {
		width: 2.4rem;
		height: 2.4rem;
		border: 0;
		border-radius: 50%;
		background: color-mix(in srgb, var(--accent-soft) 75%, var(--surface));
		color: var(--accent-strong);
		font: inherit;
		font-weight: 800;
		cursor: pointer;
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.8rem;
		padding: 0.65rem 0.2rem;
		border-top: 1px solid var(--line);
	}
	li:first-child {
		border-top: 0;
	}
	.mark {
		flex: none;
		display: grid;
		place-items: center;
		width: 1.7rem;
		height: 1.7rem;
		border-radius: 50%;
		border: 2px solid var(--line);
		font-size: 0.8rem;
		font-weight: 900;
	}
	li.done .mark {
		background: var(--ok);
		border-color: var(--ok);
		color: #fff;
	}
	li.now .mark {
		border-color: var(--accent-strong);
		background: var(--accent-soft);
	}
	.what {
		flex: 1;
		min-width: 0;
		display: grid;
	}
	.name {
		font-weight: 800;
	}
	.when {
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
		color: var(--muted);
	}
	.extra {
		font-size: 0.8rem;
		color: var(--muted);
	}
	.swaps {
		margin: 0.7rem 0 0;
		text-align: center;
		font-size: 0.9rem;
		color: var(--muted);
	}
	.swaps strong {
		color: var(--accent-strong);
	}
	li.now .name,
	li.now .len {
		color: var(--accent-strong);
	}
	li.done .name,
	li.done .when,
	li.done .len {
		opacity: 0.75;
	}
	.len {
		flex: none;
		font-weight: 800;
		font-variant-numeric: tabular-nums;
	}
	.totals {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
		margin: 0.8rem 0 0;
		padding: 0.7rem 0.8rem;
		border-radius: 18px;
		background: color-mix(in srgb, var(--accent-soft) 45%, var(--surface));
		text-align: center;
	}
	dt {
		font-size: 0.72rem;
		font-weight: 800;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--muted);
	}
	dd {
		margin: 0.1rem 0 0;
		font-weight: 900;
		font-variant-numeric: tabular-nums;
	}
	.note {
		margin-top: 0.7rem;
		font-size: 0.8rem;
		color: var(--muted);
		text-align: center;
	}
	@keyframes rise {
		from {
			transform: translateY(40px);
			opacity: 0;
		}
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	/* sideways or on a wide screen: a card in the middle instead of a sheet from the bottom */
	@media (orientation: landscape) and (max-height: 540px), (min-width: 700px) {
		.backdrop[open] {
			align-items: center;
		}
	}
	/* a short sideways screen: the dilators on the left, the totals beside them */
	@media (orientation: landscape) and (max-height: 540px) and (min-width: 560px) {
		.sheet {
			width: min(780px, 100%);
		}
		.content {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 35%;
			column-gap: 1.2rem;
			align-content: start;
			padding-bottom: 0.8rem;
		}
		.intro {
			grid-column: 1 / -1;
		}
		header {
			margin-bottom: 0.2rem;
		}
		.rows {
			grid-column: 1;
			grid-row: 2 / span 3;
		}
		.swaps {
			grid-column: 2;
		}
		li {
			padding: 0.4rem 0.2rem;
		}
		.totals {
			grid-column: 2;
			grid-template-columns: 1fr;
			margin: 0;
			align-self: start;
		}
		.note {
			grid-column: 2;
			margin-top: 0.4rem;
		}
	}
	:global(html.calm) .sheet,
	:global(html.calm) .backdrop[open] {
		animation: none;
	}
</style>
