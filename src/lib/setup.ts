import { addDays, dayNumber } from './dates';
import { wihPhases } from './defaults';
import { daysUntilDilation, isRestPhase, phaseForDay } from './schedule';
import type { Phase, ProgramId, Settings } from './types';

export type WeekState =
	/** Surgery hasn't happened yet. */
	| 'before-surgery'
	/** A rest phase (e.g. the 7 days before dilation starts). */
	| 'rest'
	/** A phase with sessions. */
	| 'dilation'
	/** The date is so long ago (or the plan so short) that no phase covers today. */
	| 'beyond';

export interface WeekSummary {
	state: WeekState;
	/** Today's day number; below 1 means surgery is still ahead. */
	day: number;
	surgeryDate: string;
	phase?: Phase;
	/** The calendar dates of the current phase. `phaseEnd` is null when it keeps going. */
	phaseStart?: string;
	phaseEnd?: string | null;
	/** Before surgery: how many days to go. */
	daysUntilSurgery?: number;
	/** On a rest day: days until sessions start, and that date. */
	daysUntilDilation?: number | null;
	firstDilationDate?: string;
	/** On a dilation day. */
	sessionsPerDay?: number;
	minutesPerSession?: number;
}

/** Describes where `today` falls in the schedule, for the "does this look right?" question. */
export function summarizeWeek(settings: Settings, today: string): WeekSummary {
	const surgeryDate = settings.startDate;
	const day = dayNumber(surgeryDate, today);
	if (day < 1) {
		return { state: 'before-surgery', day, surgeryDate, daysUntilSurgery: 1 - day };
	}
	const phase = phaseForDay(settings.phases, day);
	if (!phase) return { state: 'beyond', day, surgeryDate };

	const base = {
		day,
		surgeryDate,
		phase,
		phaseStart: addDays(surgeryDate, phase.fromDay - 1),
		phaseEnd: phase.toDay === null ? null : addDays(surgeryDate, phase.toDay - 1)
	};
	if (isRestPhase(phase)) {
		const until = daysUntilDilation(settings.phases, day);
		return {
			...base,
			state: 'rest',
			daysUntilDilation: until,
			firstDilationDate: until === null ? undefined : addDays(today, until)
		};
	}
	return {
		...base,
		state: 'dilation',
		sessionsPerDay: phase.slots.length,
		minutesPerSession: Math.round(phase.steps.reduce((sum, s) => sum + s.minutes, 0) * 10) / 10
	};
}

/** The first run is not finished yet: Today is asking questions instead of showing the day. */
export const isSettingUp = (settings: Pick<Settings, 'setup'>): boolean =>
	(settings.setup ?? 'done') !== 'done';

/*
 * The questions of the first run, one at a time. Each gives the new settings, or null when this is not the
 * moment for that answer (so a stray tap does nothing).
 */

/** Which ready-made schedule to start from. Next comes the surgery date. */
export function chooseProgram(settings: Settings, program: ProgramId): Settings | null {
	if (settings.setup !== 'ask-program') return null;
	return { ...settings, phases: wihPhases(program), setup: 'ask-date' };
}

/** The surgery date, as YYYY-MM-DD. Next comes the question about the streak. */
export function chooseSurgeryDate(settings: Settings, date: string): Settings | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
	return { ...settings, startDate: date, setup: 'ask-streak' };
}

/** Whether they want the day streak. Next comes "does this look right?". */
export function chooseStreak(settings: Settings, on: boolean): Settings | null {
	if (settings.setup !== 'ask-streak') return null;
	return { ...settings, streak: on, setup: 'confirm' };
}

/** They answered "does this look right?" (yes, or "no, I'll fix it in Settings"). */
export function finishSetup(settings: Settings): Settings | null {
	return isSettingUp(settings) ? { ...settings, setup: 'done' } : null;
}
