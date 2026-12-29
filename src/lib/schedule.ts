import { addDays, dayNumber } from './dates';
import { onPatternDay, weekdayNames } from './dayPattern';
import type { DayPattern, LogEntry, Phase, Settings, SlotId, SlotStatus, SlotView } from './types';

export const SLOT_LABELS: Record<SlotId, string> = {
	morning: 'Morning',
	afternoon: 'Afternoon',
	evening: 'Evening',
	daily: 'Today'
};

export const SLOT_EMOJI: Record<SlotId, string> = {
	morning: '☀️',
	afternoon: '🌤️',
	evening: '🌙',
	daily: '🌸'
};

/**
 * When each part of the day opens, and when (if ever) an open slot counts as overdue.
 * Evening and daily slots can't go overdue: the day just ends, and neither can an afternoon one that is
 * the last session of the day (see `statusFor`).
 */
const WINDOWS: Record<SlotId, { opensAt: string; overdueAt: string | null }> = {
	morning: { opensAt: '00:00', overdueAt: '12:00' },
	afternoon: { opensAt: '12:00', overdueAt: '17:00' },
	evening: { opensAt: '17:00', overdueAt: null },
	daily: { opensAt: '00:00', overdueAt: null }
};

/** The ways a phase can be planned: nothing, one session, two of the three parts of the day, or all three. */
export type SessionsChoice =
	| 'none'
	| 'one'
	| 'morning-evening'
	| 'morning-afternoon'
	| 'afternoon-evening'
	| 'morning-afternoon-evening';

/** How each choice is shown to the person: a name, and the little pictures of its parts of the day. */
export const SESSION_CHOICES: { value: SessionsChoice; label: string; icon: string }[] = [
	{ value: 'none', label: 'Rest days', icon: '😴' },
	{ value: 'one', label: 'Once a day', icon: SLOT_EMOJI.daily },
	{
		value: 'morning-evening',
		label: 'Morning & evening',
		icon: `${SLOT_EMOJI.morning}${SLOT_EMOJI.evening}`
	},
	{
		value: 'morning-afternoon',
		label: 'Morning & afternoon',
		icon: `${SLOT_EMOJI.morning}${SLOT_EMOJI.afternoon}`
	},
	{
		value: 'afternoon-evening',
		label: 'Afternoon & evening',
		icon: `${SLOT_EMOJI.afternoon}${SLOT_EMOJI.evening}`
	},
	{
		value: 'morning-afternoon-evening',
		label: 'Three times a day',
		icon: `${SLOT_EMOJI.morning}${SLOT_EMOJI.afternoon}${SLOT_EMOJI.evening}`
	}
];

/** The parts of the day when a phase has all three. */
const THREE: SlotId[] = ['morning', 'afternoon', 'evening'];

const PAIRS: Record<TwoSessions, SlotId[]> = {
	'morning-evening': ['morning', 'evening'],
	'morning-afternoon': ['morning', 'afternoon'],
	'afternoon-evening': ['afternoon', 'evening']
};

/**
 * Which choice a phase's parts of the day amount to. Anything unfamiliar counts as morning & evening for two
 * parts of the day, and as three times a day for more.
 */
export function sessionsChoice(slots: SlotId[]): SessionsChoice {
	if (slots.length === 0) return 'none';
	if (slots.length === 1) return 'one';
	if (slots.length >= 3) return 'morning-afternoon-evening';
	for (const [choice, pair] of Object.entries(PAIRS))
		if (pair[0] === slots[0] && pair[1] === slots[1]) return choice as SessionsChoice;
	return 'morning-evening';
}

/** A phase's routine as a short title: "2 sessions per day", "1 session every other day", "Rest days". */
export function routineTitle(slots: SlotId[], days: DayPattern | undefined): string {
	if (slots.length === 0) return 'Rest days';
	const sessions = `${slots.length} session${slots.length === 1 ? '' : 's'}`;
	if (days?.kind === 'every-other') return `${sessions} every other day`;
	if (days?.kind === 'weekdays') return `${sessions} on ${weekdayNames(days.days)}`;
	return `${sessions} per day`;
}

/** The parts of the day for a choice. Morning & evening is the usual one. */
export function slotsForChoice(choice: string): SlotId[] {
	if (choice === 'one') return ['daily'];
	if (choice === 'morning-afternoon-evening') return [...THREE];
	if (choice in PAIRS) return [...PAIRS[choice as keyof typeof PAIRS]];
	if (choice === 'none') return [];
	return [...PAIRS['morning-evening']];
}

/** The choices that are two of the three parts of the day. */
export type TwoSessions = Exclude<SessionsChoice, 'none' | 'one' | 'morning-afternoon-evening'>;

/** Those choices as the person sees them, for picking the two parts of the day for the whole schedule. */
export const PAIR_CHOICES = SESSION_CHOICES.filter((c) => c.value in PAIRS);

/**
 * Which two parts of the day the schedule uses, for the phases that have two sessions a day and are `included`:
 * the one they all share, 'mixed' when they differ, or null when none has two sessions (nothing to choose).
 */
export function sharedPair(
	phases: Phase[],
	included: (p: Phase) => boolean
): TwoSessions | 'mixed' | null {
	const choices = new Set(
		phases.filter((p) => included(p) && p.slots.length === 2).map((p) => sessionsChoice(p.slots))
	);
	if (choices.size === 0) return null;
	return choices.size === 1 ? ([...choices][0] as TwoSessions) : 'mixed';
}

/**
 * The same phases with every `included` phase that has two sessions a day moved to this pair. Rest phases and
 * once-a-day phases stay as they are, and so does everything else about a phase.
 */
export function withPair(
	phases: Phase[],
	pair: TwoSessions,
	included: (p: Phase) => boolean
): Phase[] {
	return phases.map((p) =>
		included(p) && p.slots.length === 2 ? { ...p, slots: slotsForChoice(pair) } : p
	);
}

export function phaseForDay(phases: Phase[], day: number): Phase | undefined {
	return phases.find((p) => day >= p.fromDay && (p.toDay === null || day <= p.toDay));
}

export function phaseForDate(settings: Settings, date: string): Phase | undefined {
	return phaseForDay(settings.phases, dayNumber(settings.startDate, date));
}

export type PhaseProgress = 'past' | 'current' | 'upcoming';

/** Where a phase sits relative to `day`. Only the phase that wins the lookup counts as current. */
export function phaseProgress(phases: Phase[], phase: Phase, day: number): PhaseProgress {
	if (phaseForDay(phases, day)?.id === phase.id) return 'current';
	if (phase.toDay !== null && day > phase.toDay) return 'past';
	return 'upcoming';
}

/** Whether a phase has anything to do (rest weeks have no sessions). */
/** The phase for `date` when it is a day with sessions: not a rest phase, and not a day off in "every other day" or "chosen days". */
export function plannedPhase(settings: Settings, date: string): Phase | undefined {
	const phase = phaseForDate(settings, date);
	return phase && !isRestPhase(phase) && onPatternDay(phase, settings.startDate, date)
		? phase
		: undefined;
}

/** The first day from `from` on that has sessions, or null when none is planned within about a year. */
export function nextSessionDate(settings: Settings, from: string, within = 400): string | null {
	for (let k = 0; k < within; k++) {
		const date = addDays(from, k);
		if (plannedPhase(settings, date)) return date;
	}
	return null;
}

/** The first planned session, including when the schedule starts with rest or selected weekdays. */
export function firstSessionDate(settings: Settings): string | null {
	if (!settings.startDate) return null;
	for (const phase of settings.phases) {
		if (isRestPhase(phase)) continue;
		// All supported patterns repeat within a week. Skip long breaks without a calendar limit.
		const start = addDays(settings.startDate, phase.fromDay - 1);
		const first = nextSessionDate(settings, start, 7);
		if (first) return first;
	}
	return null;
}

export function isRestPhase(p: Phase): boolean {
	return p.slots.length === 0 || p.steps.length === 0;
}

/** Days until the next phase with sessions begins (the first dilation day, when called on a rest day), or null if none is left. */
export function daysUntilDilation(phases: Phase[], day: number): number | null {
	const upcoming = phases
		.filter((p) => !isRestPhase(p) && p.fromDay > day)
		.map((p) => p.fromDay - day);
	return upcoming.length ? Math.min(...upcoming) : null;
}

/** `lastOfDay`: nothing comes after it, so it cannot be overdue (the day just ends). */
function statusFor(slot: SlotId, nowTime: string, lastOfDay: boolean): SlotStatus {
	const w = WINDOWS[slot];
	if (w.overdueAt && !(slot === 'afternoon' && lastOfDay) && nowTime >= w.overdueAt)
		return 'overdue';
	return nowTime >= w.opensAt ? 'due' : 'upcoming';
}

/** Today's slots with their status, derived from the log. */
export function slotsForDate(
	settings: Settings,
	date: string,
	nowTime: string,
	log: LogEntry[]
): SlotView[] {
	const phase = plannedPhase(settings, date);
	if (!phase) return [];
	const claimed = new Set<string>();
	return phase.slots.map((slot, index) => {
		const entry = log.find(
			(e) =>
				e.date === date &&
				!claimed.has(e.id) &&
				(slot === 'daily' ? e.slot !== null : e.slot === slot)
		);
		const label = SLOT_LABELS[slot];
		if (entry) {
			claimed.add(entry.id);
			return { slot, label, status: entry.skipped ? 'skipped' : 'done', entry };
		}
		return { slot, label, status: statusFor(slot, nowTime, index === phase.slots.length - 1) };
	});
}

/** Until this time of night, yesterday's evening session can still be done as a late-night one. */
export const LATE_NIGHT_UNTIL = '05:00';

export interface LateNight {
	/** Yesterday: the date the session is logged on. */
	date: string;
	phase: Phase;
}

/**
 * Just after midnight, yesterday's evening session if it was never done or skipped. A session
 * started then can count for it (logged on yesterday's date) instead of for the new day.
 */
export function lateNightSession(
	settings: Settings,
	today: string,
	nowTime: string,
	log: LogEntry[]
): LateNight | null {
	if (nowTime >= LATE_NIGHT_UNTIL) return null;
	const date = addDays(today, -1);
	const phase = plannedPhase(settings, date);
	if (!phase) return null;
	const evening = slotsForDate(settings, date, '23:59', log).find((s) => s.slot === 'evening');
	return evening && isOpen(evening) ? { date, phase } : null;
}

export function isOpen(s: SlotView): boolean {
	return s.status !== 'done' && s.status !== 'skipped';
}

export function nextOpenSlot(slots: SlotView[]): SlotView | undefined {
	return slots.find(isOpen);
}
