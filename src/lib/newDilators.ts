import { addDays, dayNumber } from './dates';
import { must } from './must';
import { pushBackPhase } from './phases';
import { isRestPhase, phaseForDay } from './schedule';
import { alertStart } from './session';
import type { ActiveSession, Dilator, LogEntry, Phase, Settings } from './types';

/** How many days into a phase its "new dilator" message is still offered, if it wasn't answered. */
export const INTRO_FOR_DAYS = 3;

export interface NewDilator {
	dilator: Dilator;
	/** Minutes with this dilator in one session of the phase that introduces it. */
	minutes: number;
}

export interface DilatorIntro {
	phase: Phase;
	/** The sessions in this phase per day. */
	sessionsPerDay: number;
	dilators: NewDilator[];
}

/** What the user has already answered, per dilator. Includes the surgery date like milestones do. */
export function introKey(startDate: string, dilatorId: string): string {
	return `${startDate}:${dilatorId}`;
}

/**
 * The dilators a phase uses that no earlier phase used: its first appearance in the schedule.
 * Rest weeks use nothing, so a dilator that only shows up after a rest week is new again only if
 * it never appeared before.
 */
export function newDilatorIds(phases: Phase[], phase: Phase): string[] {
	if (isRestPhase(phase)) return [];
	const used = new Set(
		phases
			.filter((p) => p.id !== phase.id && p.fromDay < phase.fromDay && !isRestPhase(p))
			.flatMap((p) => p.steps.map((s) => s.dilatorId))
	);
	return [...new Set(phase.steps.map((s) => s.dilatorId))].filter((id) => !used.has(id));
}

/**
 * The "new dilator appears!" message to show today, or null. It is only for a phase that brings in a
 * dilator for the first time, not for any phase change, and only in the first few days of that phase.
 */
export function pendingIntro(
	settings: Settings,
	today: string,
	answered: readonly string[] = []
): DilatorIntro | null {
	const day = dayNumber(settings.startDate, today);
	const phase = phaseForDay(settings.phases, day);
	if (!phase || day - phase.fromDay > INTRO_FOR_DAYS) return null;
	const dilators: NewDilator[] = [];
	for (const id of newDilatorIds(settings.phases, phase)) {
		const dilator = settings.dilators.find((d) => d.id === id);
		if (!dilator || answered.includes(introKey(settings.startDate, id))) continue;
		const minutes = phase.steps
			.filter((s) => s.dilatorId === id)
			.reduce((sum, s) => sum + s.minutes, 0);
		dilators.push({ dilator, minutes });
	}
	if (dilators.length === 0) return null;
	return { phase, sessionsPerDay: phase.slots.length, dilators };
}

/** "once a day", "twice a day", "three times a day", "4 times a day". */
export function timesPerDay(n: number): string {
	if (n === 1) return 'once a day';
	if (n === 2) return 'twice a day';
	if (n === 3) return 'three times a day';
	return `${n} times a day`;
}

/** Dilators count as done when a step ran for at least this much of its planned time. */
const CONQUERED_SHARE = 0.5;

/**
 * The dilators this finished session got you through for the first time: ones the schedule brings in
 * with this session's phase, that were not done in any earlier session. A step you skipped through
 * (less than half its time) doesn't count. Custom sessions never do.
 */
export function conqueredDilators(
	settings: Settings,
	log: LogEntry[],
	session: ActiveSession
): Dilator[] {
	if (session.custom || session.phase !== 'finished') return [];
	const phase = phaseForDay(settings.phases, dayNumber(settings.startDate, session.date));
	if (!phase) return [];
	const endedAt = alertStart(session);
	return newDilatorIds(settings.phases, phase).flatMap((id) => {
		const dilator = settings.dilators.find((d) => d.id === id);
		if (!dilator) return [];
		const doneNow = session.records.some(
			(r) =>
				r.label === dilator.name &&
				((r.endedAt ?? endedAt) - r.startedAt) / 60_000 >= r.plannedMinutes * CONQUERED_SHARE
		);
		const doneBefore = log.some(
			(e) =>
				!e.skipped &&
				e.steps.some(
					(st) =>
						st.label === dilator.name &&
						st.actualSeconds / 60 >= st.plannedMinutes * CONQUERED_SHARE
				)
		);
		return doneNow && !doneBefore ? [dilator] : [];
	});
}

/** The ids that say these new dilators were answered ("Okay, here we go"), so the message is not shown again. */
export const introKeys = (settings: Settings, intro: DilatorIntro): string[] =>
	intro.dilators.map((n) => introKey(settings.startDate, n.dilator.id));

/** What "push back" just did, for the note on Today and its Undo. Not saved: it is gone on reload. */
export interface PushBackNote {
	phaseLabel: string;
	days: number;
	/** The date the phase starts on now. */
	startsOn: string;
	before: Phase[];
}

/**
 * "Not sure": the phase that brings in the new dilator starts `days` later, and everything after it moves too.
 * Gives the new phases and the note for Today, or null when nothing moved.
 */
export function pushBackIntro(
	settings: Settings,
	intro: DilatorIntro,
	days: number
): { phases: Phase[]; note: PushBackNote } | null {
	const before = settings.phases;
	const phases = pushBackPhase(before, intro.phase.id, days);
	if (phases === before) return null;
	const moved = must(
		phases.find((p) => p.id === intro.phase.id),
		'the phase that was pushed back'
	);
	const startsOn = addDays(settings.startDate, moved.fromDay - 1);
	return { phases, note: { phaseLabel: intro.phase.label, days, startsOn, before } };
}
