import { dayNumber, weekdayIndex } from './dates';
import type { DayPattern, Phase } from './types';

export const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Whether `date` is one of the days of `phase` that has sessions. A missing pattern is every day. */
export function onPatternDay(phase: Phase, startDate: string, date: string): boolean {
	const pattern = phase.days;
	if (!pattern) return true;
	if (pattern.kind === 'every-other') return (dayNumber(startDate, date) - phase.fromDay) % 2 === 0;
	return pattern.days.includes(weekdayIndex(date));
}

/** The weekdays in order, as 'Mon, Wed, Fri'. */
export const weekdayNames = (days: readonly number[]): string =>
	[...days]
		.sort((a, b) => a - b)
		.map((d) => WEEKDAY_NAMES[d])
		.join(', ');

/** In a few words, for lines like "1 session a day, every other day". */
export function describePattern(pattern: DayPattern | undefined): string {
	if (!pattern) return 'every day';
	if (pattern.kind === 'every-other') return 'every other day';
	const n = pattern.days.length;
	const times = n === 1 ? 'once a week' : n === 2 ? 'twice a week' : `${n} times a week`;
	return `${times} (${weekdayNames(pattern.days)})`;
}

/**
 * What a saved or typed pattern really means: every day (undefined) for anything that is not a usable one, and the
 * weekdays sorted, without repeats, and never empty (a phase with no days at all is a rest phase, which is a choice
 * of its own). All seven days is every day.
 */
export function cleanPattern(raw: unknown): DayPattern | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { kind, days } = raw as { kind?: unknown; days?: unknown };
	if (kind === 'every-other') return { kind };
	if (kind !== 'weekdays' || !Array.isArray(days)) return undefined;
	const valid = [
		...new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
	] as number[];
	valid.sort((a, b) => a - b);
	return valid.length === 0 || valid.length === 7 ? undefined : { kind, days: valid };
}

/** The weekdays with one switched on or off. The last one cannot be switched off, and all seven mean every day. */
export function toggleWeekday(
	pattern: DayPattern | undefined,
	day: number
): DayPattern | undefined {
	const now = pattern?.kind === 'weekdays' ? pattern.days : [];
	const next = now.includes(day) ? now.filter((d) => d !== day) : [...now, day];
	return cleanPattern({ kind: 'weekdays', days: next.length === 0 ? now : next });
}

export type DaysChoice = 'every' | 'every-other' | 'weekdays';

/** The ways to choose which days have sessions, as chips. */
export const DAY_CHOICES: { value: DaysChoice; label: string; icon: string }[] = [
	{ value: 'every', label: 'Every day', icon: '📅' },
	{ value: 'every-other', label: 'Every other day', icon: '🔁' },
	{ value: 'weekdays', label: 'Chosen days', icon: '🗓️' }
];

export const daysChoice = (pattern: DayPattern | undefined): DaysChoice => pattern?.kind ?? 'every';

/** The pattern for a chip. "Chosen days" starts on Monday, Wednesday and Friday, to be changed. */
export function patternForChoice(choice: DaysChoice): DayPattern | undefined {
	if (choice === 'every-other') return { kind: 'every-other' };
	return choice === 'weekdays' ? { kind: 'weekdays', days: [0, 2, 4] } : undefined;
}
