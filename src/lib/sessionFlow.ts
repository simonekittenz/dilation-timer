import { resolveSteps } from './dilators';
import { CELEBRATE_TIMES, FANFARE_GAP, FANFARE_LENGTH } from './sounds';
import {
	alertStart,
	confirmSwitch,
	finish,
	isEscalated,
	newSession,
	overtimeMs,
	ready,
	tick
} from './session';
import type { ActiveSession, LogEntry, Phase, Settings, SlotId, Step } from './types';

/**
 * What the app decides about a session, apart from doing it: when to play a sound, when to ring the alarm,
 * when to let the screen sleep, when to file the session away. The store takes these answers and does
 * the playing, ringing and saving, so the decisions can be tried out without a browser.
 */

/** The end screen waits this long to be tapped away, then the session is filed anyway. */
export const FINISH_SCREEN_MS = 30 * 60_000;
/** A sound for something that happened longer ago than this (the app was asleep) would only be confusing. */
export const FRESH_MS = 10_000;

/**
 * - `celebrate`: the last timer ended.
 * - `ping`: a timer ended (or the last one's planned time is up and the session carries on), with the mascot's
 *   ears perking up for a moment.
 * - `chime`: ten seconds left.
 */
export type StepCue = 'celebrate' | 'ping' | 'chime';

export interface StepPlan {
	/** The session after this moment (the very same object when nothing changed). */
	next: ActiveSession;
	changed: boolean;
	cue: StepCue | null;
	/** The last timer ended: nothing is left to time, so the screen may go to sleep while the summary is up. */
	releaseScreen: boolean;
	/** The end screen has been up long enough: file the session. */
	file: boolean;
	/** What the alarm says while it is going, or null for no alarm. */
	alarm: string | null;
}

function cueFor(was: ActiveSession, next: ActiveSession, now: number): StepCue | null {
	if (next === was) return null;
	// only for what just happened, not when catching up after the app was asleep
	const fresh = overtimeMs(next, now) < FRESH_MS;
	if (next.phase !== was.phase) {
		if (!fresh) return null;
		return next.phase === 'finished' ? 'celebrate' : 'ping';
	}
	if (next.warned && !was.warned) return 'chime';
	// the last dilator's planned time is up but the session carries on: a soft ping, no fanfare
	if (next.overrun && !was.overrun && fresh) return 'ping';
	return null;
}

/** The alarm rings while the switch window has run out and there is a dilator to switch to. */
function alarmFor(s: ActiveSession, now: number, windowMs: number): string | null {
	const next = s.steps[s.stepIndex + 1];
	if (s.phase !== 'switch' || !next || !isEscalated(s, now, windowMs)) return null;
	return `Switch to ${next.label}`;
}

/** What to do about the running session at this moment (the app asks every quarter of a second). */
export function stepSession(s: ActiveSession, now: number, windowMs: number): StepPlan {
	const next = tick(s, now);
	const filed =
		next.phase === 'finished' &&
		now - (next.finishScreenAt ?? alertStart(next)) >= FINISH_SCREEN_MS;
	return {
		next,
		changed: next !== s,
		cue: cueFor(s, next, now),
		releaseScreen: next !== s && next.phase === 'finished' && s.phase !== 'finished',
		file: filed,
		alarm: filed ? null : alarmFor(next, now, windowMs)
	};
}

/** True while the fanfare that began at `startedAt` (or null: none did) is still playing, so there is something to fade. */
export const fanfarePlaying = (startedAt: number | null, now: number): boolean =>
	startedAt !== null &&
	now - startedAt < ((CELEBRATE_TIMES - 1) * FANFARE_GAP + FANFARE_LENGTH) * 1000;

/** "Go!" or "I switched": the next timer starts. `cue` is the sound for it (after the alarm has been silenced). */
export function confirmStep(
	s: ActiveSession,
	now: number,
	windowMs: number
): { next: ActiveSession; cue: 'go' | 'switched' | null } {
	if (s.phase === 'start') return { next: ready(s, now), cue: 'go' };
	if (s.phase === 'switch') return { next: confirmSwitch(s, now, windowMs), cue: 'switched' };
	return { next: s, cue: null };
}

function buildSession(
	settings: Settings,
	steps: Step[],
	slot: SlotId | null,
	date: string,
	now: number,
	id?: string
): ActiveSession {
	return newSession(
		resolveSteps(settings.dilators, steps),
		slot,
		date,
		now,
		settings.startScreen !== false,
		id,
		settings.keepGoingOnLast === true
	);
}

/** Today's routine (or yesterday's evening one), started now. Nothing when there is no routine to start. */
export function beginSession(
	settings: Settings,
	phase: Phase | undefined,
	slot: SlotId | null,
	date: string,
	now: number,
	id?: string
): ActiveSession | null {
	if (!phase || phase.steps.length === 0) return null;
	return buildSession(settings, phase.steps, slot, date, now, id);
}

/** The steps of a made-up session that can actually be timed: a dilator and some minutes. */
export function usableSteps(steps: Step[]): Step[] {
	return steps
		.map((s) => ({ dilatorId: s.dilatorId, minutes: Number(s.minutes) }))
		.filter((s) => Number.isFinite(s.minutes) && s.minutes > 0);
}

/** A session made up on the spot, instead of today's routine. Nothing when no step is usable. */
export function beginCustomSession(
	settings: Settings,
	steps: Step[],
	slot: SlotId | null,
	date: string,
	now: number,
	id?: string
): ActiveSession | null {
	const usable = usableSteps(steps);
	if (usable.length === 0) return null;
	return { ...buildSession(settings, usable, slot, date, now, id), custom: true };
}

/** The sound when a session begins: a sparkle for the start screen, or the "Go!" trill when the timer runs at once. */
export const beginCue = (s: ActiveSession): 'sparkle' | 'go' =>
	s.phase === 'start' ? 'sparkle' : 'go';

/** The last dilator is done: the session goes on top of the history, ending when its timer did. */
export const fileSession = (log: LogEntry[], s: ActiveSession): LogEntry[] => [
	finish(s, alertStart(s)),
	...log
];

/** A slot skipped on purpose, as the history keeps it. */
export const skippedEntry = (slot: SlotId, date: string, now: number, id: string): LogEntry => ({
	id,
	date,
	slot,
	startedAt: now,
	finishedAt: now,
	skipped: true,
	steps: []
});

/** Why a backup cannot replace everything right now, or null when it can. */
export const restoreBlockedBy = (active: ActiveSession | null): string | null =>
	active ? 'Finish or stop the session that is running first.' : null;
