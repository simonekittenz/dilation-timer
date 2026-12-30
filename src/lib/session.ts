import { at } from './arrays';
import type { ActiveSession, LogEntry, SessionStep, SlotId } from './types';

export const WARN_MS = 10_000;
export const ADJUST_MS = 60_000;

/**
 * The gentle switch window: one number for every swap, or a function that gives the window before each
 * dilator (so it can depend on how long you usually take to switch to it).
 */
export type SwitchWindows = number | ((toStep: number) => number);
const windowBefore = (windows: SwitchWindows, step: number) =>
	typeof windows === 'function' ? windows(step) : windows;

export function startSession(
	steps: SessionStep[],
	slot: SlotId | null,
	date: string,
	now: number,
	id: string = crypto.randomUUID()
): ActiveSession {
	const first = at(steps, 0);
	return {
		id,
		date,
		slot,
		startedAt: now,
		steps,
		stepIndex: 0,
		stepStartedAt: now,
		phase: 'running',
		warned: false,
		pausedAt: null,
		adjustMs: 0,
		alertSince: null,
		records: [
			{
				...(first.dilatorId ? { dilatorId: first.dilatorId } : {}),
				label: first.label,
				nickname: first.nickname,
				color: first.color,
				plannedMinutes: first.minutes,
				startedAt: now,
				endedAt: null
			}
		]
	};
}

/**
 * A new session as the app starts it: waiting on the start screen, or (with the start screen switched
 * off in Settings) with the first timer running straight away, as it used to.
 */
export function newSession(
	steps: SessionStep[],
	slot: SlotId | null,
	date: string,
	now: number,
	withStartScreen: boolean,
	id?: string,
	keepGoing = false
): ActiveSession {
	const s = {
		...startSession(steps, slot, date, now, id),
		...(keepGoing ? { keepGoing: true } : {})
	};
	return withStartScreen ? getReady(s) : s;
}

/** The last dilator's planned time is up, and (the setting) the clock runs on as extra time until Finish. */
export function isOverrun(s: ActiveSession, now: number): boolean {
	return s.phase === 'running' && !!s.keepGoing && isLastStep(s) && remainingMs(s, now) <= 0;
}

/**
 * A just-started session waits on a "bring in this dilator" screen: the first timer only runs once
 * you press Ready. How long that took is noted, quietly.
 */
export function getReady(s: ActiveSession): ActiveSession {
	return { ...s, phase: 'start' };
}

/**
 * How long the wait for "Ready" has run: what the quiet clock on the start screen shows, and what is
 * saved as the time it took. It stops while paused, and Reset starts it over.
 */
export function waitedMs(s: ActiveSession, now: number): number {
	return Math.max(0, (s.pausedAt ?? now) - (s.waitSince ?? s.startedAt));
}

/** The start screen's clock is paused. */
export const isWaitPaused = (s: ActiveSession) => s.phase === 'start' && s.pausedAt != null;

/** Reset on the start screen: the clock goes back to zero (and stays paused, if it was). */
export function restartWait(s: ActiveSession, now: number): ActiveSession {
	if (s.phase !== 'start') return s;
	return { ...s, waitSince: s.pausedAt ?? now };
}

/** "Ready" — the first timer starts now, and the wait before it is noted. */
export function ready(s: ActiveSession, now: number): ActiveSession {
	if (s.phase !== 'start') return s;
	const readyAfterMs = waitedMs(s, now);
	return {
		...s,
		phase: 'running',
		warned: false,
		pausedAt: null,
		stepStartedAt: now,
		records: s.records.map((r, i) =>
			i === s.stepIndex ? { ...r, startedAt: now, readyAfterMs } : r
		)
	};
}

/** The step being worked on: a session always has one at `stepIndex`. */
export function currentStep(s: ActiveSession): SessionStep {
	return at(s.steps, s.stepIndex);
}

/** Length of the current step, including any +/- minute adjustments. */
export function stepDurationMs(s: ActiveSession): number {
	return currentStep(s).minutes * 60_000 + (s.adjustMs ?? 0);
}

export function plannedEnd(s: ActiveSession): number {
	return s.stepStartedAt + stepDurationMs(s);
}

export function isPaused(s: ActiveSession): boolean {
	return s.phase === 'running' && s.pausedAt != null;
}

/** Positive while counting down. A paused timer is frozen at the moment it was paused. */
export function remainingMs(s: ActiveSession, now: number): number {
	return plannedEnd(s) - (s.pausedAt ?? now);
}

/** When the "time to switch" state began: the planned end, or the moment you skipped ahead. */
export function alertStart(s: ActiveSession): number {
	return s.alertSince ?? plannedEnd(s);
}

export function overtimeMs(s: ActiveSession, now: number): number {
	return Math.max(0, now - alertStart(s));
}

/**
 * When the gentle switch window ends and the alarm escalates: the switch window after the timer
 * ended, pushed back by any "+1 min" presses, or by "Chill out, I'm on it" (whichever is later).
 */
export function escalateAt(s: ActiveSession, switchWindowMs: number): number {
	return Math.max(alertStart(s) + switchWindowMs + (s.windowExtraMs ?? 0), s.quietUntil ?? 0);
}

/** Time left in the switch window after the timer ended (<= 0 once the alarm should escalate). */
export function switchWindowLeftMs(s: ActiveSession, now: number, switchWindowMs: number): number {
	return escalateAt(s, switchWindowMs) - now;
}

/** Only the "swap to the next dilator" prompt escalates; finishing the last dilator never nags. */
export function isEscalated(s: ActiveSession, now: number, switchWindowMs: number): boolean {
	return s.phase === 'switch' && switchWindowLeftMs(s, now, switchWindowMs) <= 0;
}

export const ADD_WINDOW_MS = 60_000;
/** If the switch window is set to 0, "Chill out" still buys this long. */
export const MIN_CHILL_MS = 60_000;

/** "+1 min" on the switch screen: more gentle time for this one switch, not the setting itself. */
export function extendSwitchWindow(
	s: ActiveSession,
	now: number,
	switchWindowMs: number
): ActiveSession {
	if (s.phase !== 'switch' || isEscalated(s, now, switchWindowMs)) return s;
	// after "Chill out" the time the nudge waits for is `quietUntil`, which is later than the normal window:
	// adding to the window alone would change nothing, so a quiet time moves back by the same minute
	return {
		...s,
		windowExtraMs: (s.windowExtraMs ?? 0) + ADD_WINDOW_MS,
		...(s.quietUntil != null ? { quietUntil: s.quietUntil + ADD_WINDOW_MS } : {})
	};
}

/**
 * "Chill out, I'm on it!": ends the nagging and waits a fresh switch window before nudging again.
 * Only meaningful once the alarm has escalated.
 */
export function chillOut(s: ActiveSession, now: number, switchWindowMs: number): ActiveSession {
	if (!isEscalated(s, now, switchWindowMs)) return s;
	return { ...s, quietUntil: now + (switchWindowMs > 0 ? switchWindowMs : MIN_CHILL_MS) };
}

/**
 * When the whole session should be over, as a timestamp, or null once it already is.
 * It adds up the time left on this dilator and the planned time of the ones after it, as if you
 * carried on right now, plus an allowance for each swap still to come: the gentle switch window from
 * Settings (`switchWindowMs`). While you are waiting to switch, the swap in progress counts only what
 * is left of that window. While paused the estimate moves on with the clock.
 */
export function estimatedFinish(
	s: ActiveSession,
	now: number,
	windows: SwitchWindows = 0
): number | null {
	if (s.phase === 'finished') return null;
	const later = s.steps.slice(s.stepIndex + 1);
	const laterMs = later.reduce((sum, step) => sum + step.minutes * 60_000, 0);
	// the window before dilator `i`, for each of the swaps still to come
	const window = (from: number) =>
		s.steps.slice(from).reduce((sum, _, k) => sum + windowBefore(windows, from + k), 0);
	let swaps: number;
	let thisOne: number;
	if (s.phase === 'start') {
		// the first timer has not started: all of it is still to come
		thisOne = stepDurationMs(s);
		swaps = window(s.stepIndex + 1);
	} else if (s.phase === 'running') {
		thisOne = Math.max(0, remainingMs(s, now));
		swaps = window(s.stepIndex + 1); // one swap before every dilator still to come
	} else {
		// 'switch': this dilator is done; the swap to the next one is happening now
		thisOne = Math.max(0, switchWindowLeftMs(s, now, windowBefore(windows, s.stepIndex + 1)));
		swaps = window(s.stepIndex + 2);
	}
	return now + thisOne + swaps + laterMs;
}

export function isLastStep(s: ActiveSession): boolean {
	return s.stepIndex === s.steps.length - 1;
}

/** Advances a running session to `switch` / `finished` once its timer elapses. */
export function tick(s: ActiveSession, now: number): ActiveSession {
	if (s.phase !== 'running' || s.pausedAt != null) return s;
	const left = remainingMs(s, now);
	if (left <= 0) {
		// with "keep going", the last timer does not end the session: it runs on until Finish
		if (isLastStep(s) && s.keepGoing) return s.overrun ? s : { ...s, overrun: true };
		return { ...s, phase: isLastStep(s) ? 'finished' : 'switch', alertSince: plannedEnd(s) };
	}
	if (left <= WARN_MS && !s.warned) return { ...s, warned: true };
	return s;
}

export function pause(s: ActiveSession, now: number): ActiveSession {
	if ((s.phase !== 'running' && s.phase !== 'start') || s.pausedAt != null) return s;
	return { ...s, pausedAt: now };
}

/** Continues a paused timer; the time spent paused doesn't count towards the step. */
export function resume(s: ActiveSession, now: number): ActiveSession {
	if ((s.phase !== 'running' && s.phase !== 'start') || s.pausedAt == null) return s;
	const gap = now - s.pausedAt;
	if (s.phase === 'start') {
		// the wait before Ready: its clock carries on from where it stopped
		return { ...s, pausedAt: null, waitSince: (s.waitSince ?? s.startedAt) + gap };
	}
	return {
		...s,
		pausedAt: null,
		stepStartedAt: s.stepStartedAt + gap,
		records: s.records.map((r, i) =>
			i === s.stepIndex ? { ...r, startedAt: r.startedAt + gap } : r
		)
	};
}

/** Adds or removes time on the current step. Refuses to cut it down to nothing. */
export function adjust(s: ActiveSession, deltaMs: number, now: number): ActiveSession {
	if (s.phase !== 'running' || isOverrun(s, now)) return s;
	if (remainingMs(s, now) + deltaMs < 1000) return s;
	const next = { ...s, adjustMs: (s.adjustMs ?? 0) + deltaMs };
	return { ...next, warned: remainingMs(next, now) <= WARN_MS ? s.warned : false };
}

/** Before Stop trims the plan, compare time held (without swaps or pauses) with the whole routine. */
function beforeHalfway(s: ActiveSession, end: number) {
	const held = s.records.reduce(
		(sum, r) => sum + (r.endedAt ?? end) - r.startedAt - (r.switchedAfterMs ?? 0),
		0
	);
	const planned = s.steps.reduce((sum, step) => sum + step.minutes * 60_000, 0);
	return held < planned / 2;
}

/** Ends the current timer right now (e.g. "next dilator" or "I'm done early"). */
export function skipStep(s: ActiveSession, now: number): ActiveSession {
	if (s.phase !== 'running') return s;
	const end = s.pausedAt ?? now;
	return {
		...s,
		...(isLastStep(s) ? { shortFinish: beforeHalfway(s, end) } : {}),
		pausedAt: null,
		phase: isLastStep(s) ? 'finished' : 'switch',
		// finishing while paused ends it where it was paused: the pause is not part of the time
		alertSince: end
	};
}

/** Stop and save: the current dilator becomes the last one. No new record or swap is started. */
export function finishEarly(s: ActiveSession, now: number): ActiveSession {
	if (s.phase !== 'running' && s.phase !== 'switch') return s;
	// A timer may have expired while the question was open, before the next tick.
	const stopped = skipStep(tick(s, now), now);
	return {
		...stopped,
		shortFinish: stopped.shortFinish ?? beforeHalfway(stopped, alertStart(stopped)),
		phase: 'finished',
		steps: s.steps.slice(0, s.stepIndex + 1),
		finishScreenAt: now
	};
}

function closeCurrent(s: ActiveSession, now: number) {
	return s.records.map((r, i) => (i === s.stepIndex ? { ...r, endedAt: now } : r));
}

/**
 * "I switched the dilator" — closes the current step and starts the next timer.
 * The swap is noted with how long it took and whether the nudge had started (given the switch window
 * that was in force) and whether you asked for more time, so the app can tell a slow swap from a forgotten one.
 */
export function confirmSwitch(
	s: ActiveSession,
	now: number,
	switchWindowMs?: number
): ActiveSession {
	if (s.phase !== 'switch') return s;
	const next = s.steps[s.stepIndex + 1];
	if (!next) return s;
	const switchedAfterMs = Math.max(0, now - alertStart(s));
	// "Chill out" only exists once the nudge has happened, so it counts as nudged even though it moves the time
	const nudged =
		switchWindowMs !== undefined &&
		(s.quietUntil != null || now >= escalateAt({ ...s, quietUntil: null }, switchWindowMs));
	const askedMore = (s.windowExtraMs ?? 0) > 0 || s.quietUntil != null;
	return {
		...s,
		phase: 'running',
		warned: false,
		pausedAt: null,
		adjustMs: 0,
		alertSince: null,
		windowExtraMs: 0,
		quietUntil: null,
		stepIndex: s.stepIndex + 1,
		stepStartedAt: now,
		records: [
			...closeCurrent(s, now),
			{
				...(next.dilatorId ? { dilatorId: next.dilatorId } : {}),
				label: next.label,
				nickname: next.nickname,
				color: next.color,
				plannedMinutes: next.minutes,
				startedAt: now,
				endedAt: null,
				switchedAfterMs,
				...(nudged ? { switchNudged: true } : {}),
				...(askedMore ? { switchAskedMore: true } : {})
			}
		]
	};
}

export function finish(s: ActiveSession, now: number): LogEntry {
	const records = closeCurrent(s, now);
	return {
		id: s.id,
		date: s.date,
		slot: s.slot,
		...(s.custom ? { custom: true } : {}),
		startedAt: s.startedAt,
		finishedAt: now,
		steps: records.map((r) => ({
			...(r.dilatorId ? { dilatorId: r.dilatorId } : {}),
			label: r.label,
			nickname: r.nickname,
			color: r.color,
			plannedMinutes: r.plannedMinutes,
			actualSeconds: Math.round(((r.endedAt ?? now) - r.startedAt) / 1000),
			...(r.readyAfterMs !== undefined ? { readySeconds: Math.round(r.readyAfterMs / 1000) } : {}),
			...(r.switchedAfterMs !== undefined
				? { switchSeconds: Math.round(r.switchedAfterMs / 1000) }
				: {}),
			...(r.switchNudged ? { switchNudged: true } : {}),
			...(r.switchAskedMore ? { switchAskedMore: true } : {})
		}))
	};
}

export type OverviewStatus = 'done' | 'now' | 'later';

export interface OverviewRow {
	label: string;
	nickname?: string;
	color: string;
	/** Planned length, including any minutes added or taken off the dilator being timed. */
	minutes: number;
	status: OverviewStatus;
	startAt: number;
	endAt: number;
	/** The times come from a guess (the dilator hasn't started, or hasn't ended yet), not from the clock. */
	estimated: boolean;
	/** How long the swap to this dilator took (every dilator after the first), once it is done. */
	swapSeconds?: number;
	/** The first dilator only: how long it took from starting the session to pressing Ready. */
	readySeconds?: number;
}

export interface Overview {
	rows: OverviewRow[];
	startedAt: number;
	/** When the session should be done, or null once it is. */
	finishAt: number | null;
	plannedMinutes: number;
}

/** What the row for step `i` shows: finished, being timed right now, or still to come. */
function rowStatus(s: ActiveSession, i: number): OverviewRow['status'] {
	const timing = s.phase === 'running' || s.phase === 'start';
	if (i < s.stepIndex || (!timing && i === s.stepIndex)) return 'done';
	return timing && i === s.stepIndex ? 'now' : 'later';
}

function rowBase(s: ActiveSession, step: SessionStep, i: number) {
	const record = s.records[i];
	const swapMs = record?.switchedAfterMs;
	return {
		label: step.label,
		nickname: step.nickname,
		color: step.color,
		...(i > 0 && swapMs !== undefined ? { swapSeconds: Math.round(swapMs / 1000) } : {}),
		...(i === 0 && record?.readyAfterMs !== undefined
			? { readySeconds: Math.round(record.readyAfterMs / 1000) }
			: {})
	};
}

/** A dilator that is done: when it really ran (the last one ended when its timer did). */
function doneRow(s: ActiveSession, now: number, step: SessionStep, i: number): OverviewRow {
	const record = s.records[i];
	const startAt = record?.startedAt ?? now;
	// it ended when its timer did: the swap to the next one is shown on that one, not here
	const swapAfter = s.records[i + 1]?.switchedAfterMs ?? 0;
	const ended = record?.endedAt ?? (i === s.stepIndex ? alertStart(s) : startAt);
	return {
		...rowBase(s, step, i),
		minutes: step.minutes + (i === s.stepIndex ? (s.adjustMs ?? 0) / 60_000 : 0),
		status: 'done',
		startAt,
		endAt: Math.max(startAt, ended - swapAfter),
		estimated: false
	};
}

/** The dilator being timed; before "Ready" its timer has not started, so it will run from now. */
function nowRow(s: ActiveSession, now: number, step: SessionStep, i: number): OverviewRow {
	const waiting = s.phase === 'start';
	return {
		...rowBase(s, step, i),
		minutes: stepDurationMs(s) / 60_000,
		status: 'now',
		startAt: waiting ? now : (s.records[i]?.startedAt ?? s.stepStartedAt),
		endAt: now + (waiting ? stepDurationMs(s) : Math.max(0, remainingMs(s, now))),
		estimated: true
	};
}

/** Where the next planned dilator starts: when this row ends, plus the gentle window before it. */
function cursorAfter(
	s: ActiveSession,
	now: number,
	windows: SwitchWindows,
	i: number,
	row: OverviewRow
): number {
	if (row.status !== 'done') return row.endAt + windowBefore(windows, i + 1);
	if (s.phase === 'finished') return row.endAt;
	return now + Math.max(0, switchWindowLeftMs(s, now, windowBefore(windows, s.stepIndex + 1)));
}

/** A dilator that has not started yet: planned back to back from `startAt`. */
function laterRow(s: ActiveSession, step: SessionStep, i: number, startAt: number): OverviewRow {
	return {
		...rowBase(s, step, i),
		minutes: step.minutes,
		status: 'later',
		startAt,
		endAt: startAt + step.minutes * 60_000,
		estimated: true
	};
}

/**
 * The whole session at a glance: every dilator with its length and its start and end time. Dilators that
 * are done show when they really ran; the one being timed ends when its timer does; the ones after it are
 * planned back to back, with the gentle switch window between them (the same guess as `estimatedFinish`).
 */
export function sessionOverview(
	s: ActiveSession,
	now: number,
	windows: SwitchWindows = 0
): Overview {
	const rows: OverviewRow[] = [];
	let cursor = now;
	s.steps.forEach((step, i) => {
		const status = rowStatus(s, i);
		let row: OverviewRow;
		if (status === 'done') row = doneRow(s, now, step, i);
		else if (status === 'now') row = nowRow(s, now, step, i);
		else row = laterRow(s, step, i, cursor);
		rows.push(row);
		cursor = cursorAfter(s, now, windows, i, row);
	});
	const plannedMinutes = Math.round(rows.reduce((sum, r) => sum + r.minutes, 0) * 10) / 10;
	return {
		rows,
		startedAt: s.startedAt,
		finishAt: s.phase === 'finished' ? null : (rows.at(-1)?.endAt ?? null),
		plannedMinutes
	};
}
