import { addDays, dayNumber } from './dates';
import { programPhases } from './defaults';
import { setOf, withSet, type DilatorSet } from './dilatorSets';
import { dilatorsUsed, matchBySize, swapDilators, type Swap } from './dilatorSwap';
import { describePattern } from './dayPattern';
import { daysUntilDilation, isRestPhase, phaseForDay, plannedPhase } from './schedule';
import { wihDilators } from './dilators';
import type { Dilator, Phase, ProgramId, Settings, SetupStage } from './types';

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
	/** "every other day", "3 times a week (Mon, Wed, Fri)": only when the phase does not have sessions every day. */
	pattern?: string;
	/** Today is one of the days with sessions. */
	sessionToday?: boolean;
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
		pattern: phase.days ? describePattern(phase.days) : undefined,
		sessionToday: plannedPhase(settings, today) !== undefined,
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

/** Which ready-made schedule to start from. Next comes which dilators they have. */
export function chooseProgram(settings: Settings, program: ProgramId): Settings | null {
	if (settings.setup !== 'ask-program') return null;
	return {
		...settings,
		phases: programPhases(program),
		setupProgram: program,
		setup: 'ask-dilators'
	};
}

/** What to swap to, for the dilators the schedule uses that are not in the sets they have (found by id). */
export interface DilatorPlan {
	/** Their dilators, smallest first: what a swapped one can become. */
	options: Dilator[];
	/** The dilators of the schedule that are not theirs, in the order the schedule uses them. */
	leaving: Dilator[];
	/** For each one in `leaving`, the dilator of theirs it becomes. */
	swap: Swap;
}

/**
 * For someone who has these sets: each dilator the schedule uses that is not in them, and the one of theirs to use
 * instead. That is the nearest size, and for one with no near size (the smallest, mostly) their smallest dilator,
 * so no one is left with a dilator they do not have. Everything is as it is when the schedule already uses only
 * dilators they have.
 */
export function planDilators(settings: Settings, owned: readonly DilatorSet[]): DilatorPlan {
	const options = owned.reduce<Dilator[]>((list, set) => withSet(list, set), []);
	const mine = new Set(options.map((d) => d.id));
	const used = dilatorsUsed(settings.phases, () => true);
	const leaving = settings.dilators.filter((d) => used.has(d.id) && !mine.has(d.id));
	const matched = matchBySize(leaving, options);
	const smallest = options[0];
	const swap: Swap = {};
	for (const d of leaving) {
		const to = matched[d.id] ?? smallest?.id;
		if (to) swap[d.id] = to;
	}
	return { options, leaving, swap };
}

/**
 * They said which sets they have, and what takes the place of each dilator of the schedule that is not theirs.
 * Their sets are put in the list, the schedule is swapped, and a set's dilators that no phase uses any more are
 * dropped, so the list is theirs. Next comes the streak question.
 */
export function chooseDilators(
	settings: Settings,
	owned: readonly DilatorSet[],
	swap: Swap
): Settings | null {
	if (settings.setup !== 'ask-dilators' || owned.length === 0) return null;
	const list = owned.reduce((all, set) => withSet(all, set), settings.dilators);
	const phases = swapDilators(settings.phases, swap, () => true).phases;
	const used = dilatorsUsed(phases, () => true);
	const theirs = new Set(owned.flatMap((set) => set.dilators.map((d) => d.id)));
	const dilators = list.filter((d) => theirs.has(d.id) || used.has(d.id) || !setOf(d));
	return { ...settings, dilators, phases, setup: 'ask-streak' };
}

/** Older saves already at the date question have picked their program and dilators. */
export function chooseSurgeryDate(settings: Settings, date: string): Settings | null {
	if (settings.setup !== 'ask-date' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
	return {
		...settings,
		startDate: date,
		setupDateChosen: true,
		setup: settings.setupProgram ? 'ask-streak' : 'ask-program'
	};
}

/** Whether they want the day streak. Next comes the sound check. */
export function chooseStreak(settings: Settings, on: boolean): Settings | null {
	if (settings.setup !== 'ask-streak') return null;
	return { ...settings, streak: on, setup: 'ask-sound' };
}

/** Sound changes take effect as they are tried. Continuing is also possible with sound off. */
export function finishSoundCheck(settings: Settings): Settings | null {
	return settings.setup === 'ask-sound' ? { ...settings, setup: 'confirm' } : null;
}

/** They answered "does this look right?" (yes, or "no, I'll fix it in Settings"). */
export function finishSetup(settings: Settings): Settings | null {
	return isSettingUp(settings)
		? { ...settings, setup: 'done', setupProgram: undefined, setupDateChosen: undefined }
		: null;
}

const QUESTION_BEFORE: Partial<Record<SetupStage, SetupStage>> = {
	'ask-program': 'ask-date',
	'ask-dilators': 'ask-program',
	'ask-streak': 'ask-dilators',
	'ask-sound': 'ask-streak',
	confirm: 'ask-sound'
};

/**
 * Back to the question before this one, or null on the first (and when setup is over). Answers are kept, except
 * that going back to the dilators undoes what they did: the program's own schedule and the WIH dilators come back,
 * so the question can be answered again from the start.
 */
export function goBack(settings: Settings): Settings | null {
	const stage = settings.setup ?? 'done';
	const before = QUESTION_BEFORE[stage];
	if (!before) return null;
	if (stage === 'ask-program') return { ...settings, setupProgram: undefined, setup: before };
	if (stage !== 'ask-streak') return { ...settings, setup: before };
	return {
		...settings,
		phases: programPhases(settings.setupProgram),
		setupDateChosen: true,
		dilators: wihDilators(),
		setup: before
	};
}
