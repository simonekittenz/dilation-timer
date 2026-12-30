<script lang="ts">
	import { goto } from '$app/navigation';
	import Bubble from './Bubble.svelte';
	import CheckinForm from './CheckinForm.svelte';
	import Mascot from './Mascot.svelte';
	import MascotEars from './MascotEars.svelte';
	import DilatorName from './DilatorName.svelte';
	import SessionOverview from './SessionOverview.svelte';
	import Twinkles from './Twinkles.svelte';
	import Swatch from './Swatch.svelte';
	import { hasAnswers, questions, type Answers } from './checkin';
	import { formatClock, formatClockTime } from './dates';
	import { ask } from './dialog.svelte';
	import { displayName, sizeStep } from './dilators';
	import { createHoldRepeat } from './holdRepeat';
	import { pickMessage } from './messages';
	import { backAfterBreak } from './sinceLast';
	import { must } from './must';
	import {
		ADJUST_MS,
		currentStep,
		isWaitPaused,
		waitedMs,
		estimatedFinish,
		isLastStep,
		isOverrun,
		isPaused,
		overtimeMs,
		remainingMs,
		stepDurationMs
	} from './session';
	import { describeSeconds, praise, summarizeSession } from './stats';
	import { store } from './store.svelte';

	const s = $derived(must(store.active, 'an active session'));
	const left = $derived(remainingMs(s, store.now));

	/**
	 * Things that have only just begun settle in softly: a session that just started (the start screen), and a timer
	 * that just began (a sheen glides across the card). Only the very first timer of a session also draws the dial
	 * in and lights a few small stars along it; the next dilators just carry on. Based on when the timer really
	 * began, not on its clock, so pausing and adding minutes do not replay it.
	 */
	const NEW_MS = 2000;
	const justStarted = $derived(s.phase === 'start' && store.now - s.startedAt < NEW_MS);
	const timerBegan = $derived(s.records[s.stepIndex]?.startedAt ?? s.stepStartedAt);
	const newTimer = $derived(s.phase === 'running' && store.now - timerBegan < NEW_MS);
	const firstTimer = $derived(newTimer && s.stepIndex === 0);
	const paused = $derived(isPaused(s));
	const progress = $derived(
		s.phase === 'running' ? Math.min(1, Math.max(0, 1 - left / stepDurationMs(s))) : 1
	);
	const current = $derived(currentStep(s));
	const next = $derived(isLastStep(s) ? null : s.steps[s.stepIndex + 1]);
	/** On the swap screen: how much wider the next dilator is than the one coming out, like "+3 mm". */
	const swapSize = $derived(sizeStep(currentStep(s).diameterMm, next?.diameterMm));
	const overtime = $derived(overtimeMs(s, store.now));
	// the start screen, the swap screen and the end screen: nothing is being timed, it is waiting for you (to take the dilator
	// out again, on the last one)
	const waiting = $derived(s.phase === 'start' || s.phase === 'switch' || s.phase === 'finished');
	const escalated = $derived(store.escalated);
	// the last dilator's planned time is up and (the setting) the clock runs on until Finish
	const overrun = $derived(isOverrun(s, store.now));
	const finish = $derived(overrun ? null : estimatedFinish(s, store.now, store.switchWindowFor));
	const canShorten = $derived(left >= ADJUST_MS + 1000);

	async function stopSession() {
		const { id, phase } = s;
		const preparing = phase === 'start';
		const stillRelevant = () =>
			store.active?.id === id &&
			store.active.phase !== 'finished' &&
			(store.active.phase === 'start') === preparing;
		const discard = await ask({
			title: 'Stop this session?',
			message: preparing
				? 'The timer hasn’t started yet. Nothing will be saved.'
				: 'Save your time so far and skip the rest. If you discard this session, nothing will be saved.',
			confirmLabel: 'Discard session',
			cancelLabel: 'Keep going',
			alternative: preparing
				? undefined
				: { label: 'Stop and save', run: () => store.finishEarly() },
			stillRelevant,
			danger: true
		});
		if (discard && stillRelevant()) store.cancel();
	}

	/** Tap for one minute; hold for steps of five (and on, while you keep holding). */
	const BIG_STEP = 5;
	let holdingMinus = $state(false);
	let holdingPlus = $state(false);
	const minus = createHoldRepeat({
		onTap: () => {
			store.addMinutes(-1);
			clockLit++;
		},
		onHold: () => {
			store.addMinutes(-BIG_STEP);
			clockLit++;
		},
		onHolding: (h) => (holdingMinus = h)
	});
	const plus = createHoldRepeat({
		onTap: () => {
			store.addMinutes(1);
			clockLit++;
		},
		onHold: () => {
			store.addMinutes(BIG_STEP);
			clockLit++;
		},
		onHolding: (h) => (holdingPlus = h)
	});
	$effect(() => () => {
		minus.up();
		plus.up();
	});
	const returning = $derived(backAfterBreak(store.log, s.startedAt));
	const gentle = $derived(s.phase === 'finished' && s.shortFinish);
	const bubble = $derived.by(() => {
		const m = store.settings.messages;
		const name = current.nickname || current.label;
		const pet = store.settings.mascot;
		if (overrun) return "Your planned time is up ♡ Finish whenever you're ready.";
		if (s.phase === 'running') {
			const minute = Math.floor((store.now - s.stepStartedAt) / 60_000);
			if (s.stepIndex === 0 && minute === 0 && returning)
				return pickMessage(m.welcome ?? [], s.id, name, pet);
			return pickMessage(m.running, `${s.id}:${s.stepIndex}:${minute}`, name, pet);
		}
		if (s.phase === 'finished')
			return pickMessage(gentle ? (m.early ?? []) : m.done, `${s.id}:done`, name, pet);
		return null;
	});

	// each "+ 1 min" press bumps this, which restarts the light-up on the switch countdown
	let lit = $state(0);
	// the same light-up for the clock: each press of -1, +1, Continue, or "I switched" restarts it
	let clockLit = $state(0);

	const conquered = $derived(s.phase === 'finished' && !gentle ? store.conquered : []);
	// the history does not have this session yet, so it is what it is compared with
	const summary = $derived(summarizeSession(s));
	const praised = $derived(summary && !gentle ? praise(summary, store.log) : []);

	// Without anything to read or choose, the all-done screen closes by itself after a while: the Yay
	// button fills up and, when it is full, the session is filed away. Touching the screen stops it (someone
	// is reading), so does leaving the app; coming back starts the wait again. A newly conquered dilator
	// is worth reading about, so that screen waits to be tapped.
	const AUTO_CLOSE_MS = 10_000;
	let autoClosing = $state(false);
	let autoRun = $state(0);
	// a check-in being asked waits to be answered (or skipped with Yay), however long that takes
	const asked = $derived(!!store.settings.checkin?.on && questions(store.settings).length > 0);
	let answers = $state<Answers>({});
	let overviewOpen = $state(false);
	const canAutoClose = $derived(
		s.phase === 'finished' && conquered.length === 0 && !asked && !overviewOpen
	);
	const finishNow = (tapped = false) =>
		store.acknowledgeFinish(hasAnswers(answers) ? answers : undefined, tapped);

	$effect(() => {
		if (!canAutoClose) {
			autoClosing = false;
			return;
		}
		const arm = () => {
			autoClosing = true;
			autoRun = performance.now(); // a new value restarts the bar
		};
		const onVisible = () =>
			document.visibilityState === 'visible' ? arm() : (autoClosing = false);
		onVisible();
		document.addEventListener('visibilitychange', onVisible);
		return () => document.removeEventListener('visibilitychange', onVisible);
	});

	$effect(() => {
		if (!autoClosing) return;
		void autoRun;
		const timer = setTimeout(() => finishNow(), AUTO_CLOSE_MS);
		return () => clearTimeout(timer);
	});

	function moreStatistics() {
		finishNow(true);
		void goto('/app/history/stats');
	}

	const MENU_HINT = 'session-menu';
	function openOverview() {
		overviewOpen = true;
		store.markHintSeen(MENU_HINT);
	}
	// when it is time to switch, or the session is done, the overview gets out of the way
	let lastPhase: string | null = null;
	$effect(() => {
		const phase = s.phase;
		if (lastPhase !== null && phase !== lastPhase && phase !== 'running') overviewOpen = false;
		lastPhase = phase;
	});

	const R = 88;
	const C = 2 * Math.PI * R;
</script>

{#if store.cueActive}
	<MascotEars />
{/if}

<section class={['timer', { alert: escalated, sheen: justStarted || newTimer, waiting }]}>
	{#if !store.soundReady}
		<p class="soundhint">🔇 Tap anywhere to turn the alarm sound on</p>
	{/if}

	<!-- one row: which dilator you are on, and when the session should be done. Tap it for the overview. -->
	<button
		type="button"
		class={['top', { solo: finish === null }]}
		onclick={openOverview}
		aria-haspopup="dialog"
		aria-label="Show the session overview"
	>
		<span class={['steps', { many: s.steps.length > 4 }]} role="list" aria-label="Dilators">
			{#each s.steps as step, i (i)}
				{const done = $derived(i < s.stepIndex || s.phase === 'finished')}
				{const now = $derived(i === s.stepIndex && s.phase !== 'finished')}
				{const name = $derived(displayName(step.label, step.nickname))}
				<span
					class={['chip', { done, current: now }]}
					role="listitem"
					title={name}
					aria-label={`${name}${done ? ', done' : now ? ', now' : ''}`}
				>
					{#if done}<span class="tick" aria-hidden="true">✓</span>{:else}<Swatch
							color={step.color}
							size={14}
						/>{/if}
					{#if now}<span class="pos">{i + 1}/{s.steps.length}</span>{/if}
				</span>
			{/each}
		</span>
		{#if finish !== null}
			<span class="eta" data-testid="eta" title="When the session should be done">
				ETA <strong>{formatClockTime(finish)}</strong>
			</span>
		{/if}
		<span class="chev" aria-hidden="true">▾</span>
	</button>
	{#if s.phase !== 'finished' && !store.seenHints.includes(MENU_HINT)}
		<p class="menuhint" data-testid="menu-hint">
			{#if s.phase === 'running'}
				☝️ Tap the top row for your overview, History and Settings
			{:else}
				☝️ Tap the top row to adjust this screen and see your session
			{/if}
		</p>
	{/if}

	{#if s.phase === 'running'}
		<div class="stage">
			<div class={['ring', { paused, draw: firstTimer }]}>
				<svg viewBox="0 0 200 200" aria-hidden="true">
					<defs>
						<!-- the picture is turned a quarter, so this runs from the bottom of the dial (x = 0) to the top (x = 200):
						     deeper at the bottom, lighter at the top, like the buttons -->
						<linearGradient
							id="ring-fill"
							gradientUnits="userSpaceOnUse"
							x1="0"
							y1="0"
							x2="200"
							y2="0"
						>
							<stop offset="0" style="stop-color: var(--accent-strong)" />
							<stop offset="1" style="stop-color: var(--accent)" />
						</linearGradient>
						<linearGradient
							id="ring-track"
							gradientUnits="userSpaceOnUse"
							x1="0"
							y1="0"
							x2="200"
							y2="0"
						>
							<stop offset="0" style="stop-color: var(--accent-soft)" />
							<stop offset="1" class="track-end" />
						</linearGradient>
					</defs>
					<circle class="track" cx="100" cy="100" r={R} pathLength="1" />
					<circle
						class="prog"
						cx="100"
						cy="100"
						r={R}
						stroke-dasharray={C}
						stroke-dashoffset={C * (1 - progress)}
					/>
				</svg>
				{#if firstTimer}<Twinkles radius={44} />{/if}
				<div class="inside">
					<div class="pet"><Mascot size={88} /></div>
					{#if overrun}
						<p class="planned" data-testid="planned-time" aria-label="Planned time">
							{formatClock(stepDurationMs(s))}
						</p>
					{/if}
					{#key clockLit}
						<p class={['clock', { lit: clockLit > 0, extra: overrun }]}>
							{overrun ? '+' : ''}{formatClock(overrun ? -left : left)}
						</p>
					{/key}
					<p class="label">
						{#if paused}Paused{:else}
							<DilatorName label={current.label} nickname={current.nickname} />
						{/if}
					</p>
				</div>
			</div>
			{#if bubble}<Bubble text={paused ? '' : bubble} />{/if}
		</div>

		<div class="pad">
			{#if overrun}
				<button
					class="btn huge breathe"
					data-testid="finish-extra"
					onclick={() => store.skipStep()}
				>
					Finish ✓
				</button>
			{:else}
				<div class="row">
					<button
						class="round"
						onpointerdown={minus.down}
						onpointerup={minus.up}
						onpointercancel={minus.up}
						onpointerleave={minus.up}
						oncontextmenu={(e) => e.preventDefault()}
						onclick={minus.click}
						disabled={!canShorten}
						aria-label="Remove one minute. Hold to remove five at a time"
					>
						<span class="disc">
							<svg viewBox="0 0 24 24" aria-hidden="true"><path class="line" d="M6 12h12" /></svg>
						</span>
						<span class="cap">{holdingMinus ? `− ${BIG_STEP} min` : '− 1 min'}</span>
					</button>
					{#if paused}
						<button
							class="round main"
							onclick={() => {
								store.resume();
								clockLit++;
							}}
						>
							<span class="disc">
								<svg viewBox="0 0 24 24" aria-hidden="true">
									<path
										class="fill"
										d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.8l-10-6.5A1 1 0 0 0 8 5.5z"
									/>
								</svg>
							</span>
							<span class="cap">Continue</span>
						</button>
					{:else}
						<button class="round main" onclick={() => store.pause()}>
							<span class="disc">
								<svg viewBox="0 0 24 24" aria-hidden="true">
									<rect class="fill" x="6" y="5" width="4" height="14" rx="1.5" /><rect
										class="fill"
										x="14"
										y="5"
										width="4"
										height="14"
										rx="1.5"
									/>
								</svg>
							</span>
							<span class="cap">Pause</span>
						</button>
					{/if}
					<button
						class="round"
						onpointerdown={plus.down}
						onpointerup={plus.up}
						onpointercancel={plus.up}
						onpointerleave={plus.up}
						oncontextmenu={(e) => e.preventDefault()}
						onclick={plus.click}
						aria-label="Add one minute. Hold to add five at a time"
					>
						<span class="disc">
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path class="line" d="M6 12h12M12 6v12" />
							</svg>
						</span>
						<span class="cap">{holdingPlus ? `+ ${BIG_STEP} min` : '+ 1 min'}</span>
					</button>
				</div>
			{/if}
			{#if !overrun}
				<div class="row second">
					<button class="round small" onclick={() => store.skipStep()}>
						<span class="disc">
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path
									class="fill"
									d="M5 5.5v13a1 1 0 0 0 1.5.9l8-6.5a1 1 0 0 0 0-1.8l-8-6.5A1 1 0 0 0 5 5.5z"
								/><rect class="fill" x="16.5" y="5" width="3" height="14" rx="1.2" />
							</svg>
						</span>
						<span class="cap">{next ? 'Next dilator' : 'Finish now'}</span>
					</button>
					<button class="round small quiet" onclick={stopSession}>
						<span class="disc">
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<rect class="fill" x="5" y="5" width="14" height="14" rx="2" />
							</svg>
						</span>
						<span class="cap">Stop</span>
					</button>
				</div>
			{/if}
		</div>
	{:else if s.phase === 'start'}
		{const first = $derived(currentStep(s))}
		<div class="stage startstage">
			<div class="hero">
				<span class="startmascot">
					<Mascot mood="happy" size={110} />
					{#if justStarted}<Twinkles radius={58} count={7} />{/if}
				</span>
				<!-- the first dilator glides in, twice, then rests (and waits for the ears, like the swap icon) -->
				<div
					class={['trade bringin', { hold: store.cueActive }]}
					aria-hidden="true"
					data-testid="bring-icon"
				>
					<span class="pill" style:--c={first.color}></span>
					<span class="arrows">⇠</span>
				</div>
			</div>
			<p class="title">Let's get started ♡</p>
			<p class="big swap">
				Bring in
				<strong><DilatorName label={first.label} nickname={first.nickname} /></strong>
			</p>
			{#if first.diameterMm}<p class="muted hint">{first.diameterMm} mm</p>{/if}
			<p class="muted hint calmhint">The dilation timer only starts when you press Go.</p>
			{#if store.settings.showStartTimer !== false}
				<p
					class={['countdown', { dim: isWaitPaused(s) }]}
					data-testid="start-clock"
					aria-label="Time since you started"
				>
					{formatClock(waitedMs(s, store.now))}
				</p>
				{#if isWaitPaused(s)}<p class="muted hint pausedtag">Paused</p>{/if}
				<div class="row second waitrow">
					<button class="round small" onclick={() => store.restartWait()} data-testid="wait-reset">
						<span class="disc">
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path class="line" d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4" /><path
									class="line"
									d="M4 4.5v4.2h4.2"
								/>
							</svg>
						</span>
						<span class="cap">Reset</span>
					</button>
					{#if isWaitPaused(s)}
						<button class="round small" onclick={() => store.resume()} data-testid="wait-resume">
							<span class="disc">
								<svg viewBox="0 0 24 24" aria-hidden="true">
									<path
										class="fill"
										d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.8l-10-6.5A1 1 0 0 0 8 5.5z"
									/>
								</svg>
							</span>
							<span class="cap">Continue</span>
						</button>
					{:else}
						<button class="round small" onclick={() => store.pause()} data-testid="wait-pause">
							<span class="disc">
								<svg viewBox="0 0 24 24" aria-hidden="true">
									<rect class="fill" x="6" y="5" width="4" height="14" rx="1.5" /><rect
										class="fill"
										x="14"
										y="5"
										width="4"
										height="14"
										rx="1.5"
									/>
								</svg>
							</span>
							<span class="cap">Pause</span>
						</button>
					{/if}
				</div>
			{/if}
		</div>
		<div class="pad">
			<button
				class="btn huge breathe"
				onclick={() => {
					store.confirm();
					clockLit++; // the first dilator's clock lights up as it starts
				}}
			>
				Go!
			</button>
			<button class="btn ghost more" onclick={stopSession}>Stop</button>
		</div>
	{:else if s.phase === 'switch'}
		<div class="stage">
			<div class="hero">
				<Mascot mood={escalated ? 'alert' : 'happy'} size={110} />
				<!-- two dilators trade places, so this cannot be taken for a timer at a glance. They wait until the bunny's ears
			     have gone back down, trade again when it turns urgent, and again after "Chill out", so the screen asks
			     for a look every time it needs one -->
				{#key escalated}
					<div
						class={['trade', { hold: store.cueActive }]}
						aria-hidden="true"
						data-testid="swap-icon"
					>
						<span class="pill a" style:--c={current.color}></span>
						<span class="arrows">⇄</span>
						<span class="pill b" style:--c={next?.color ?? current.color}></span>
					</div>
				{/key}
			</div>
			<p class="title">{escalated ? 'Psst! Time to switch!' : 'Time to switch ♡'}</p>
			<p class="big swap">
				Swap to
				<strong><DilatorName label={next?.label ?? ''} nickname={next?.nickname} /></strong>
			</p>
			{#if next?.diameterMm}
				<p class="muted hint" data-testid="size">
					{next.diameterMm} mm{swapSize ? ` (${swapSize})` : ''}
				</p>
			{/if}
			{#if !store.swapCountdown}
				<!-- no countdown and no nudging: only how long the swap has taken, which goes into the statistics,
				     and not even that on screen when the clock is turned off too -->
				{#if store.swapTimerShown}
					<p class="muted hint">Swapping for</p>
					<p class="countdown quiet" data-testid="swap-timer">{formatClock(overtime)}</p>
				{:else}
					<p class="muted hint" data-testid="no-swap-timer">Take your time ♡</p>
				{/if}
			{:else if escalated}
				<p class="muted hint">Overtime</p>
				<p class="countdown over">{formatClock(overtime)}</p>
			{:else}
				<p class="muted hint">
					{#if store.swappingToNewDilator}
						First time with this size. Take your time ♡
					{:else}
						No rush to swap, I'll nudge you louder in
					{/if}
				</p>
				{#key lit}
					<p class={['countdown', { lit: lit > 0 }]}>{formatClock(store.switchWindowLeft)}</p>
				{/key}
			{/if}
		</div>
		<div class="pad">
			<button
				class={['btn huge', { blink: escalated, breathe: !escalated }]}
				onclick={() => {
					store.confirm();
					clockLit++; // the next dilator's clock lights up as it starts
				}}
			>
				I switched ✓
			</button>
			<div class="swap-actions">
				{#if store.swapCountdown && escalated}
					<button class="btn ghost more" onclick={() => store.chill()}>
						Chill out, I'm on it!
					</button>
				{:else if store.swapCountdown}
					<button
						class="btn ghost more"
						onclick={() => {
							store.addSwitchMinute();
							lit++;
						}}
						aria-label="Add one minute before the louder nudge"
					>
						+ 1 min
					</button>
				{/if}
				<button class="btn ghost" onclick={stopSession}>Stop</button>
			</div>
			<p class="muted hint">The next timer starts when you press "I switched".</p>
		</div>
	{:else}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="stage" onpointerdown={() => (autoClosing = false)}>
			<div class={asked || gentle ? 'compact-finish' : 'full-finish'}>
				<Mascot mood={gentle ? 'happy' : 'done'} size={asked || gentle ? 64 : 120} />
				<p class="title">{gentle ? 'Thank you for showing up ♡' : 'All done, you did it! 🎉'}</p>
				<p class="big">Take the last one out 🌸</p>
			</div>
			{#each conquered as d (d.id)}
				<div class="conquered" data-testid="conquered">
					<Swatch color={d.color} size={44} />
					<div>
						<p class="won">
							You conquered <DilatorName label={d.name} nickname={d.nickname} />! 🏆
						</p>
						<p class="muted hint">
							{d.diameterMm ? `${d.diameterMm} mm, ` : ''}the first time you've done it. I'm so
							proud of you ♡
						</p>
					</div>
				</div>
			{/each}
			{#if bubble && conquered.length === 0}<Bubble text={bubble} />{/if}
			{#if summary}
				<section class="summary" data-testid="session-summary" aria-label="Your session in numbers">
					<dl class="facts">
						<div>
							<dt>With the dilators</dt>
							<dd>{describeSeconds(summary.heldSeconds)}</dd>
						</div>
						{#if summary.readySeconds !== undefined}
							<div>
								<dt>Ready after</dt>
								<dd>{describeSeconds(summary.readySeconds)}</dd>
							</div>
						{/if}
						{#if summary.averageSwapSeconds !== undefined}
							<div>
								<dt>Average swap</dt>
								<dd>{describeSeconds(summary.averageSwapSeconds)}</dd>
							</div>
						{/if}
					</dl>
					{#if summary.swaps.length > 0}
						<ul class="swaps">
							{#each summary.swaps as w, i (i)}
								<li>
									<span>Swap to <DilatorName label={w.label} nickname={w.nickname} /></span>
									<strong>{describeSeconds(w.seconds)}</strong>
								</li>
							{/each}
						</ul>
					{/if}
					{#each praised as line (line)}<p class="praise">{line}</p>{/each}
				</section>
			{/if}
		</div>
		<div class="pad">
			{#if asked}
				<section
					class="checkin"
					data-testid="checkin-card"
					aria-label="How did it go?"
					onpointerdown={() => (autoClosing = false)}
				>
					<p class="ask">How did it go?</p>
					<CheckinForm fields={questions(store.settings)} bind:answers />
				</section>
			{/if}
			<button
				class="btn huge yay"
				data-testid="yay"
				data-closing={autoClosing ? 'true' : undefined}
				style:--auto-close="{AUTO_CLOSE_MS}ms"
				onclick={() => finishNow(true)}
			>
				{#if autoClosing}{#key autoRun}<span class="fill" aria-hidden="true"></span>{/key}{/if}
				<span class="words">{gentle ? 'Done ♡' : 'Yay! ♡'}</span>
			</button>
			<button class="btn ghost more" onclick={moreStatistics} data-testid="more-stats">
				More statistics
			</button>
		</div>
	{/if}
</section>

{#if overviewOpen}
	<SessionOverview {asked} onclose={() => (overviewOpen = false)} />
{/if}

<style>
	.timer {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.9rem;
		text-align: center;
		padding: 1.1rem min(1rem, 5vw) 1.4rem;
		border-radius: 36px;
		background: linear-gradient(
			180deg,
			var(--surface) 0%,
			color-mix(in srgb, var(--accent-soft) 30%, var(--surface)) 100%
		);
		border: 3px solid var(--line);
		box-shadow:
			0 6px 0 var(--line),
			var(--shadow),
			inset 0 3px 0 var(--hilite);
	}
	/* on a phone the card fills the screen: strip on top, clock in the middle, controls under the thumb */
	@media (max-width: 600px) {
		.timer {
			min-height: calc(100dvh - 4.2rem - env(safe-area-inset-top) - env(safe-area-inset-bottom));
		}
	}
	.timer.alert {
		border-color: var(--warn);
	}
	/* the start, swap and end screens are a warmer, stronger pink-to-peach (like the first page of Your 2026) than the
	   session's pale pink, so it is plain at a glance that no timer is running */
	.timer.waiting {
		background: linear-gradient(
			160deg,
			color-mix(in srgb, #ff6fae 45%, var(--surface)),
			color-mix(in srgb, #ffb27a 30%, var(--surface))
		);
		border-color: color-mix(in srgb, #ff6fae 60%, var(--line));
	}
	/* in the dark, peach turns to mud: it goes from rose to plum instead */
	@media (prefers-color-scheme: dark) {
		.timer.waiting {
			background: linear-gradient(
				160deg,
				color-mix(in srgb, #ff6fae 34%, var(--surface)),
				color-mix(in srgb, #9b6cff 22%, var(--surface))
			);
			border-color: color-mix(in srgb, #ff6fae 55%, var(--line));
		}
	}
	.timer.waiting.alert {
		border-color: var(--warn);
	}
	.trade {
		position: relative;
		width: 8rem;
		height: 3.6rem;
	}
	.trade .arrows {
		position: absolute;
		left: 50%;
		top: 50%;
		translate: -50% -50%;
		font-size: 1.9rem;
		font-weight: 900;
		line-height: 1;
		color: var(--accent-strong);
		animation: arrows 2.4s ease-in-out infinite;
	}
	.trade .pill {
		position: absolute;
		top: 0.2rem;
		left: 0;
		width: 1.3rem;
		height: 3.2rem;
		/* the same dilator shape as the little swatches: a rounded tip at the top, a flat base */
		border-radius: 0.65rem 0.65rem 0.2rem 0.2rem;
		background: linear-gradient(90deg, color-mix(in srgb, var(--c) 70%, white), var(--c));
		box-shadow:
			inset 0 0 0 1.5px rgba(90, 40, 80, 0.22),
			0 2px 4px rgba(90, 40, 80, 0.2);
		animation: trade-a 10s ease-in-out infinite;
	}
	.trade .pill.b {
		left: auto;
		right: 0;
		animation-name: trade-b;
	}
	/* the first dilator: one pill in the middle that glides in from the side, and an arrow pointing the way it came from */
	.bringin .pill {
		left: calc(50% - 0.65rem);
		animation-name: bring;
	}
	.bringin .arrows {
		left: auto;
		right: 0.4rem;
		translate: 0 -50%;
	}
	@keyframes bring {
		0% {
			transform: translate(4.5rem, 0) rotate(14deg);
			opacity: 0;
		}
		11% {
			transform: translate(0, 0) rotate(0);
			opacity: 1;
		}
		18% {
			transform: translate(0, 0) rotate(0);
			opacity: 1;
		}
		21% {
			transform: translate(0, 0) rotate(0);
			opacity: 0;
		}
		24% {
			transform: translate(4.5rem, 0) rotate(14deg);
			opacity: 0;
		}
		35% {
			transform: translate(0, 0) rotate(0);
			opacity: 1;
		}
		48%,
		96% {
			transform: translate(0, 0) rotate(0);
			opacity: 1;
		}
		100% {
			transform: translate(0, 0) rotate(0);
			opacity: 0;
		}
	}
	/* the two dilators glide past each other (one over, one under) and swap places twice, rest for a good while, and do it
	   all again: 10 seconds, of which about 5 move (the keyframes below are two 2.4 s trades back to back) */
	@keyframes trade-a {
		0%,
		3.6%,
		24%,
		27.6%,
		48%,
		100% {
			transform: translate(0, 0) rotate(0);
		}
		7.7%,
		31.7% {
			transform: translate(3.35rem, -0.9rem) rotate(20deg);
		}
		12%,
		15.6%,
		36%,
		39.6% {
			transform: translate(6.7rem, 0) rotate(0);
		}
		19.7%,
		43.7% {
			transform: translate(3.35rem, -0.9rem) rotate(-20deg);
		}
	}
	@keyframes trade-b {
		0%,
		3.6%,
		24%,
		27.6%,
		48%,
		100% {
			transform: translate(0, 0) rotate(0);
		}
		7.7%,
		31.7% {
			transform: translate(-3.35rem, 0.9rem) rotate(-20deg);
		}
		12%,
		15.6%,
		36%,
		39.6% {
			transform: translate(-6.7rem, 0) rotate(0);
		}
		19.7%,
		43.7% {
			transform: translate(-3.35rem, 0.9rem) rotate(20deg);
		}
	}
	@keyframes arrows {
		50% {
			opacity: 0.4;
		}
	}
	/* still while the ears are up, then it begins */
	.trade.hold .arrows,
	.trade.hold .pill {
		animation: none;
	}
	:global(html.calm) .trade .arrows,
	:global(html.calm) .trade .pill {
		animation: none;
	}

	/* a soft sheen glides across the card once, like light moving over a glossy button */
	.timer.sheen::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		pointer-events: none;
		background: linear-gradient(105deg, transparent 38%, var(--sheen) 50%, transparent 62%);
		background-size: 300% 100%;
		animation: sheen 1.5s 0.15s ease-out both;
	}
	@keyframes sheen {
		from {
			background-position: 100% 0;
			opacity: 1;
		}
		80% {
			opacity: 1;
		}
		to {
			background-position: 0% 0;
			opacity: 0;
		}
	}
	/* the dial draws itself in: the ring runs round once, then the face, the friend and the arc fade up */
	.ring.draw .track {
		stroke-dasharray: 1;
		animation: draw 1s cubic-bezier(0.3, 0.6, 0.3, 1) both;
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 1;
		}
		to {
			stroke-dashoffset: 0;
		}
	}
	.ring.draw::before {
		animation: dial-in 0.7s 0.2s ease-out both;
	}
	.ring.draw .prog {
		animation: dial-in 0.6s 0.55s ease-out both;
	}
	.ring.draw .inside {
		animation: dial-in 0.7s 0.3s ease-out both;
	}
	@keyframes dial-in {
		from {
			opacity: 0;
		}
	}
	.startmascot {
		position: relative;
		display: grid;
		place-items: center;
	}
	/* The dilator animation sits in the middle of the page, and the bunny beside it on the right, higher than the dilators
	   and tilted towards them, as if looking down at them. (It is mirrored, so the tilt goes the other way round.) */
	.hero {
		--mascot-size: 6.8rem;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: end;
		width: 100%;
	}
	.hero > .trade {
		grid-column: 2;
		grid-row: 1;
	}
	.hero > :global(svg.mascot),
	.hero > .startmascot {
		grid-column: 3;
		grid-row: 1;
		justify-self: start;
		width: min(var(--mascot-size), 90%);
		margin-left: 10%;
		margin-bottom: 2rem;
	}
	.startmascot :global(svg.mascot) {
		width: 100%;
	}
	.hero :global(svg.mascot) {
		height: auto;
		rotate: -14deg;
		scale: -1 1;
	}
	/* the glow breathes by fading a layer in and out, not by animating a big blurred shadow */
	.timer.alert::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		pointer-events: none;
		box-shadow: 0 0 34px 8px color-mix(in srgb, var(--warn) 55%, transparent);
		opacity: 0;
		animation: glow 0.9s ease-in-out infinite;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		width: 100%;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: inherit;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}
	.top:active {
		opacity: 0.7;
	}
	.top:focus-visible {
		outline: 3px solid var(--accent);
		outline-offset: 4px;
		border-radius: 999px;
	}
	.top.solo {
		justify-content: center;
	}
	.chev {
		flex: none;
		color: var(--accent-strong);
		font-size: 1.1rem;
		line-height: 1;
	}
	.eta {
		flex: none;
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		height: 1.9rem;
		padding: 0 0.6rem;
		border-radius: 999px;
		border: 2px solid var(--line);
		background: var(--accent-soft);
		color: var(--muted);
		font-size: 0.78rem;
		font-weight: 800;
		white-space: nowrap;
	}
	.eta strong {
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}
	.stage {
		flex: 1;
		width: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
	}
	.pad {
		width: 100%;
		container-type: inline-size;
		display: grid;
		justify-items: center;
		gap: 1rem;
	}
	.steps {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		justify-content: flex-start;
		max-width: 100%;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.steps .chip {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		min-width: 1.9rem;
		height: 1.9rem;
		padding: 0 min(0.45rem, 2vw);
		border-radius: 999px;
		border: 2px solid var(--line);
		color: var(--muted);
		font-size: 0.8rem;
		font-weight: 800;
	}
	/* five or more dilators: smaller chips and no "3/4", so they and the ETA pill share the row */
	.steps.many {
		gap: 0.2rem;
	}
	.steps.many .chip {
		min-width: 1.5rem;
		height: 1.6rem;
		padding: 0 0.2rem;
		gap: 0;
	}
	.steps.many .pos {
		display: none;
	}
	.steps .chip.done {
		background: var(--ok);
		color: var(--ok-ink);
		border-color: var(--ok);
	}
	.steps .chip.current {
		border-color: var(--accent);
		background: var(--accent-soft);
		color: var(--ink);
	}
	.ring {
		container-type: inline-size;
		position: relative;
		width: min(82vw, 44dvh, 350px);
		aspect-ratio: 1;
	}
	.ring svg {
		width: 100%;
		height: 100%;
		transform: rotate(-90deg);
	}
	.track,
	.prog {
		fill: none;
		stroke-width: 12;
	}
	.track {
		stroke: url(#ring-track);
	}
	.track-end {
		stop-color: var(--accent-soft);
	}
	@supports (color: color-mix(in srgb, red, blue)) {
		.track-end {
			stop-color: color-mix(in srgb, var(--accent-soft) 55%, var(--surface));
		}
	}
	.prog {
		stroke: url(#ring-fill);
		stroke-linecap: round;
		transition: stroke-dashoffset 0.25s linear;
	}
	/* the face of the dial sits in the ring a little sunken: shaded along the top, lit along the bottom */
	.ring::before {
		content: '';
		position: absolute;
		inset: 9.5%;
		border-radius: 50%;
		background: radial-gradient(
			circle at 50% 30%,
			var(--surface) 0%,
			var(--surface) 45%,
			color-mix(in srgb, var(--accent-soft) 45%, var(--surface)) 100%
		);
		box-shadow:
			inset 0 6px 12px var(--shade),
			inset 0 -3px 0 var(--hilite);
	}
	@supports not (color: color-mix(in srgb, red, blue)) {
		.timer,
		.ring::before {
			background: var(--surface);
		}
		.timer.waiting {
			background: var(--accent-soft);
			border-color: var(--accent);
		}
		.trade .pill {
			background: var(--c);
		}
	}
	.ring svg {
		position: relative;
	}
	/* the bunny or kitty is about a quarter of the dial across, whatever size the phone gives the dial */
	.pet :global(svg) {
		width: clamp(3.6rem, 27cqw, 6.6rem);
		height: auto;
	}
	.inside {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.1rem;
	}
	.clock {
		position: relative;
		font-size: clamp(2.8rem, 15vw, 4.2rem);
		font-weight: 900;
		font-variant-numeric: tabular-nums;
		line-height: 1;
		color: var(--accent-strong);
	}
	.clock.lit {
		animation: clocklit 0.9s ease-out;
	}
	.clock.lit::after {
		content: '✨';
		position: absolute;
		top: -0.5rem;
		right: -1.2rem;
		font-size: 1.6rem;
		animation: sparkle 0.9s ease-out forwards;
	}
	@keyframes clocklit {
		25% {
			color: var(--accent);
			text-shadow:
				0 0 14px color-mix(in srgb, var(--accent) 80%, transparent),
				0 0 34px color-mix(in srgb, var(--accent) 60%, transparent);
		}
	}
	.label {
		color: var(--muted);
		font-weight: 700;
	}
	.soundhint,
	.menuhint {
		width: 100%;
		padding: 0.4rem 0.8rem;
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--ink);
		font-size: 0.85rem;
		font-weight: 800;
	}
	/* round controls: icon in a disc, its name underneath (the name hangs below, so the discs line up) */
	.row {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 1.6rem;
		padding-bottom: 1.5rem;
	}
	.row.second {
		gap: 3.2rem;
	}
	.round {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		height: 5.4rem;
		appearance: none;
		background: none;
		border: 0;
		padding: 0;
		font: inherit;
		color: var(--muted);
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		/* holding a button is a thing here: no text selection or callout while the finger rests on it */
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		/* tapping one of these again and again (+ 1 min) must never count as a double tap that zooms the page, and a
		   finger resting on one must not start scrolling or panning: they are not on a scrolling part of the screen */
		touch-action: none;
	}
	.disc {
		display: grid;
		place-items: center;
		width: 3.7rem;
		height: 3.7rem;
		border-radius: 50%;
		border: 2px solid var(--line);
		background: var(--surface);
		color: var(--accent-strong);
		box-shadow: 0 3px 0 var(--line);
		transition:
			transform 0.12s ease,
			box-shadow 0.12s ease;
	}
	.round.main .disc {
		width: 5.4rem;
		height: 5.4rem;
		border-color: transparent;
		background: linear-gradient(180deg, var(--accent), var(--accent-strong));
		color: var(--accent-ink);
		box-shadow:
			var(--shadow),
			inset 0 2px 0 rgba(255, 255, 255, 0.45);
	}
	.round.small {
		height: 3rem;
	}
	.round.small .disc {
		width: 3rem;
		height: 3rem;
	}
	.round:active:not(:disabled) .disc {
		transform: translateY(2px);
		box-shadow: 0 1px 0 var(--line);
	}
	.round:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.round:focus-visible .disc {
		outline: 3px solid var(--accent);
		outline-offset: 3px;
	}
	.round.quiet .disc {
		color: var(--muted);
	}
	.cap {
		position: absolute;
		top: calc(100% + 0.35rem);
		left: 50%;
		transform: translateX(-50%);
		white-space: nowrap;
		font-size: 0.78rem;
		font-weight: 800;
	}
	.disc svg {
		width: 46%;
		height: 46%;
		overflow: visible;
	}
	.round.main .disc svg {
		width: 44%;
		height: 44%;
	}
	.disc .fill {
		fill: currentColor;
	}
	.disc .line {
		fill: none;
		stroke: currentColor;
		stroke-width: 3;
		stroke-linecap: round;
	}
	.ring.paused .prog {
		opacity: 0.45;
	}
	.ring.paused .clock {
		animation: pulse 1.6s ease-in-out infinite;
	}
	@keyframes pulse {
		50% {
			opacity: 0.45;
		}
	}
	.title {
		font-size: 1.2rem;
		font-weight: 800;
		color: var(--accent-strong);
	}
	.swap {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.big {
		font-size: 1.5rem;
	}
	.hint {
		font-size: 0.9rem;
	}
	.calmhint {
		text-wrap: balance;
	}
	.conquered {
		display: flex;
		align-items: center;
		gap: 0.8rem;
		text-align: left;
		padding: 0.7rem 1rem;
		border-radius: var(--radius);
		border: 3px solid var(--accent);
		background: color-mix(in srgb, var(--accent-soft) 60%, var(--surface));
		animation: pop 0.6s ease-out;
	}
	.won {
		font-size: 1.15rem;
		font-weight: 900;
		color: var(--accent-strong);
	}
	@keyframes pop {
		0% {
			transform: scale(0.8);
			opacity: 0;
		}
		70% {
			transform: scale(1.05);
		}
		100% {
			transform: scale(1);
			opacity: 1;
		}
	}
	:global(html.calm) .conquered {
		animation: none;
	}

	.full-finish {
		display: contents;
	}
	.compact-finish {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		column-gap: 0.65rem;
		text-align: left;
		text-wrap: balance;
		line-height: 1.2;
	}
	.compact-finish :global(.mascot) {
		grid-row: span 2;
		rotate: -12deg;
	}
	.compact-finish .big {
		font-size: 1.2rem;
	}
	.summary {
		width: 100%;
		display: grid;
		gap: 0.6rem;
		padding: 0.8rem 0.9rem;
		border-radius: 20px;
		background: var(--bg);
		text-align: left;
	}
	.pad:has(.checkin) {
		grid-template-columns: minmax(0, 1fr);
	}
	.checkin {
		grid-template-columns: minmax(0, 1fr);
		width: 100%;
		display: grid;
		gap: 0.5rem;
		padding: 0.8rem 0.9rem;
		border-radius: 20px;
		background: var(--bg);
		text-align: left;
	}
	.ask {
		font-weight: 900;
		color: var(--accent-strong);
	}
	.facts {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem 1rem;
	}
	.facts dt {
		font-size: 0.75rem;
		color: var(--muted);
	}
	.facts dd {
		margin: 0;
		font-size: 1.15rem;
		font-weight: 900;
		color: var(--accent-strong);
		font-variant-numeric: tabular-nums;
	}
	.swaps {
		list-style: none;
		margin: 0;
		padding: 0.5rem 0 0;
		border-top: 2px dashed var(--line);
		display: grid;
		gap: 0.25rem;
		font-size: 0.9rem;
	}
	.swaps li {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		color: var(--muted);
	}
	.swaps strong {
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}
	.praise {
		font-size: 0.9rem;
		font-weight: 800;
		color: var(--accent-strong);
		text-align: center;
	}
	/* extra time on the last dilator: the clock counts up in the soft pink, with a plus in front */
	.clock.extra {
		color: var(--accent-strong);
		/* the plus makes it wider: size it by the ring, so even 100+ minutes stay inside it on small phones */
		font-size: min(4.2rem, 16cqw);
	}
	/* the time that was planned, kept above the extra time that counts up from it */
	.planned {
		margin: 0;
		color: var(--muted);
		font-size: clamp(1.3rem, 7vw, 1.8rem);
		font-weight: 900;
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}
	/* the start screen's clock, and the swap clock that only counts up: big, but in the soft grey of secondary text since
	   nothing is running out; the start screen's is fainter still while paused */
	.startstage .countdown,
	.countdown.quiet {
		color: var(--muted);
	}
	.countdown.dim {
		opacity: 0.45;
	}
	.pausedtag {
		margin-top: -0.4rem;
		font-weight: 800;
	}
	/* the calm countdown is just big pink numbers; only the overtime one sits in a pill */
	.countdown {
		position: relative;
		padding: 0.1rem 0.4rem;
		color: var(--accent-strong);
		font-size: clamp(2.6rem, 14vw, 3.6rem);
		font-weight: 900;
		font-variant-numeric: tabular-nums;
		line-height: 1.1;
	}
	.countdown.over {
		padding: 0.3rem 1.4rem;
		border-radius: 999px;
		border: 3px solid var(--warn);
		background: var(--accent-soft);
		color: var(--warn);
	}
	.countdown.lit {
		animation: clocklit 0.9s ease-out;
	}
	.countdown.lit::after {
		content: '✨';
		position: absolute;
		top: -0.4rem;
		right: -0.9rem;
		font-size: 1.6rem;
		animation: sparkle 0.9s ease-out forwards;
	}
	@keyframes sparkle {
		0% {
			opacity: 0;
		}
		30% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}
	:global(html.calm) .clock.lit,
	:global(html.calm) .clock.lit::after,
	:global(html.calm) .countdown.lit,
	:global(html.calm) .countdown.lit::after {
		animation: none;
	}

	.huge {
		width: 100%;
		padding: 1.5rem 1rem;
		font-size: 1.6rem;
	}
	.swap-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		width: 100%;
		gap: 0.5rem;
	}
	.swap-actions .more {
		flex: 1 1 5em;
		width: auto;
		min-width: 0;
		padding-inline: 0.5rem;
		overflow-wrap: normal;
	}
	.swap-actions .btn:not(.more) {
		flex: none;
		white-space: nowrap;
		padding-inline: 0.8rem;
	}
	.more {
		width: 100%;
		padding: 1.1rem 1rem;
		font-size: 1.25rem;
	}
	/* the Yay button fills up while the all-done screen is about to close by itself */
	.yay {
		position: relative;
		overflow: hidden;
	}
	.yay .fill {
		position: absolute;
		inset: 0;
		transform-origin: left center;
		background: rgba(255, 255, 255, 0.38);
		animation: autoclose var(--auto-close, 10s) linear forwards;
	}
	.yay .words {
		position: relative;
	}
	@keyframes autoclose {
		from {
			transform: scaleX(0);
		}
		to {
			transform: scaleX(1);
		}
	}
	.breathe {
		animation: breathe 3.5s ease-in-out 2;
	}
	.blink {
		position: relative;
	}
	.blink::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		pointer-events: none;
		box-shadow: 0 0 0 10px color-mix(in srgb, var(--warn) 30%, transparent);
		opacity: 0;
		animation: blinkring 0.7s ease-in-out infinite;
	}
	@keyframes breathe {
		50% {
			transform: scale(1.02);
		}
	}
	@keyframes blinkring {
		50% {
			opacity: 1;
		}
	}
	@keyframes glow {
		50% {
			opacity: 1;
		}
	}
	@media (max-width: 600px) and (max-height: 820px) {
		.timer {
			gap: 0.5rem;
			padding-top: 0.8rem;
		}
		.stage {
			gap: 0.6rem;
		}
		.ring {
			width: min(70vw, 36dvh, 280px);
		}
		.pad {
			gap: 0.6rem;
		}
		.row {
			gap: 1.2rem;
			padding-bottom: 1.3rem;
		}
		.row.second {
			gap: 2.6rem;
		}
		.round {
			height: 4.4rem;
		}
		.round.main .disc {
			width: 4.4rem;
			height: 4.4rem;
		}
		.disc {
			width: 3.1rem;
			height: 3.1rem;
		}
		.round.small {
			height: 2.9rem;
		}
		.round.small .disc {
			width: 2.9rem;
			height: 2.9rem;
		}
	}
	/* the smallest screens: the clock matters more than the bunny inside the ring */
	@media (max-width: 600px) and (max-height: 680px) {
		.pet {
			display: none;
		}
		.ring {
			width: min(64vw, 31dvh, 240px);
		}
		.clock {
			font-size: clamp(2.4rem, 13vw, 3.4rem);
		}
	}
	/* The start screen has more on it than the running timer, so on any window that is not tall (a phone, but
	   also a browser window) it gets a smaller bunny and clock, to keep Go and Stop in view. */
	@media (max-height: 880px) {
		.startstage {
			gap: 0.4rem;
		}
		.hero {
			--mascot-size: 5.5rem;
		}
		.startstage .countdown {
			font-size: clamp(2.4rem, 12vw, 3rem);
		}
	}
	@media (max-height: 700px) {
		.hero {
			--mascot-size: 4rem;
		}
		.calmhint,
		.menuhint {
			display: none;
		}
	}
	/* Sideways, the friend peeks over the dial or the dilators, with the controls beside them. */
	@media (orientation: landscape) and (max-height: 540px) {
		.timer {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			grid-template-areas: 'hint hint' 'top top' 'stage pad';
			align-items: center;
			column-gap: min(1.5rem, 3vw);
			row-gap: 0;
			min-height: calc(100dvh - 2.4rem - env(safe-area-inset-top) - env(safe-area-inset-bottom));
			padding: 0.6rem min(1.2rem, 3.5vw) 0.7rem;
			border-radius: 28px;
		}
		.soundhint {
			grid-area: hint;
			margin-bottom: 0.4rem;
		}
		.top {
			grid-area: top;
			margin-bottom: 0.3rem;
		}
		.stage {
			grid-area: stage;
			gap: 0.5rem;
		}
		.pad {
			grid-area: pad;
			gap: 0.6rem;
		}
		.stage:has(.compact-finish) {
			align-self: start;
			position: sticky;
			top: calc(0.6rem + env(safe-area-inset-top));
		}
		.pad:has(.checkin) {
			align-self: start;
		}
		.full-finish > :global(.mascot),
		.stage > :global(.mascot) {
			display: none;
		}
		.pet {
			display: block;
			position: absolute;
			top: -2%;
			right: -9%;
			width: 34%;
			rotate: -20deg;
			scale: -1 1;
		}
		.pet :global(svg) {
			width: 100%;
		}
		.hero {
			align-items: center;
		}
		.hero > .startmascot,
		.hero > :global(svg.mascot) {
			margin: 0;
		}
		.ring {
			width: min(100%, 64dvh, 300px);
		}
		.clock {
			font-size: clamp(2.2rem, 12dvh, 3.6rem);
		}
		.row {
			gap: 1.2rem;
			padding-bottom: 1.3rem;
		}
		.row.second {
			gap: 2.6rem;
		}
		.round {
			height: 4.4rem;
		}
		.round.main .disc {
			width: 4.4rem;
			height: 4.4rem;
		}
		.disc {
			width: 3.1rem;
			height: 3.1rem;
		}
		.round.small {
			height: 2.9rem;
		}
		.round.small .disc {
			width: 2.9rem;
			height: 2.9rem;
		}
		.title {
			font-size: 1.05rem;
		}
		.big {
			font-size: 1.2rem;
		}
		.hint {
			font-size: 0.8rem;
		}
		.startstage .countdown,
		.countdown {
			padding: 0.1rem 1rem;
			font-size: clamp(2rem, 11dvh, 2.8rem);
		}
		.swaps {
			display: none;
		}
		.huge {
			padding: 0.9rem 1rem;
			font-size: 1.35rem;
		}
		.more {
			padding: 0.7rem 1rem;
			font-size: 1.05rem;
		}
		.conquered {
			padding: 0.4rem 0.8rem;
		}
	}
	/* Leave the wait controls in reach even on a short phone. */
	@media (orientation: landscape) and (max-height: 390px) {
		.stage:has(.hero) {
			gap: clamp(0.1rem, 8dvh - 1.5rem, 0.5rem);
			line-height: 1.2;
		}
		.hero {
			--mascot-size: 12dvh;
			height: 10dvh;
			grid-template-columns: minmax(0, 1fr) 4.4rem minmax(0, 1fr);
			grid-template-rows: 100%;
		}
		.trade {
			justify-self: center;
			scale: 0.55;
		}
		.startstage .countdown {
			font-size: 9dvh;
		}
		.pausedtag {
			margin-top: 0;
		}
	}
	/* The pad may share a short screen with the clock. Size its buttons to the column. */
	@container (width < 14rem) {
		.row {
			gap: 9cqw;
		}
		.row.second {
			gap: 23cqw;
		}
		.round {
			height: 33cqw;
		}
		.round .disc,
		.round.small,
		.round.small .disc {
			width: 23cqw;
			height: 23cqw;
		}
		.round.main .disc {
			width: 33cqw;
			height: 33cqw;
		}
		.cap {
			font-size: min(0.78rem, 6.6cqw);
		}
	}
	:global(html.calm) .timer.sheen::before,
	:global(html.calm) .ring.draw .track,
	:global(html.calm) .ring.draw::before,
	:global(html.calm) .ring.draw .prog,
	:global(html.calm) .ring.draw .inside,
	:global(html.calm) .breathe,
	:global(html.calm) .blink,
	:global(html.calm) .blink::after,
	:global(html.calm) .timer.alert::after {
		animation: none;
	}
	/* still say "it is time" without any movement: a steady glow and ring */
	:global(html.calm) .blink::after,
	:global(html.calm) .timer.alert::after {
		opacity: 0.7;
	}
</style>
