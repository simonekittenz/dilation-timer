import { dateParts, dayNumber, toDateString } from './dates';
import { consistency, dayCells, formatMinutesOfDay, holdSeconds, swapStats } from './stats';
import { computeStreak } from './streak';
import type { LogEntry, MascotKind, Settings } from './types';

export interface YearDilator {
	label: string;
	nickname?: string;
	color?: string;
}

/** A look back on one calendar year, worked out on the phone from the log. */
export interface YearInReview {
	year: number;
	sessions: number;
	/** Time with the dilators, in seconds. */
	seconds: number;
	activeDays: number;
	perfectDays: number;
	plannedDays: number;
	/** The longest run of perfect days within the year. */
	bestStreak: number;
	/** Time with the dilators in each month, in seconds, January first. */
	monthSeconds: number[];
	/** The month with the most time (0 for January). Only given when more than one month had sessions. */
	busiestMonth: { month: number; seconds: number } | null;
	/** The earliest start and the latest finish of a day, with the day. Only given with a few sessions to compare. */
	earliest: { time: string; date: string } | null;
	latest: { time: string; date: string } | null;
	/** Dilators first used this year, not counting the ones of the very first session. */
	steppedUp: (YearDilator & { date: string })[];
	/** The dilators you spent the most time with, the most first (at most five). */
	topDilators: (YearDilator & { seconds: number })[];
	/** Swapping got quicker: the average swap (in seconds) in the first half of the year's sessions, and in the second. */
	swaps: { first: number; last: number } | null;
}

/** The one-time hint that says this year's look back has been seen (or put away). */
export const yearHint = (year: number) => `year-${year}`;

/** What the look back is called: it follows the little friend you picked. */
export const yearFlavour = (mascot: MascotKind) =>
	`in ${mascot === 'kitty' ? 'Kitty' : 'Bunny'} Stretches`;

export const yearTitle = (year: number, mascot: MascotKind) =>
	`Your ${year} ${yearFlavour(mascot)}`;

/** December and January look back on the year that is (or just was) over; the rest of the year there is nothing to show. */
export function reviewYear(today: string): number | null {
	const [year, month] = dateParts(today);
	if (month === 12) return year;
	if (month === 1) return year - 1;
	return null;
}

/** The year to offer a look back on today: December or January, and only when that year has a finished session. */
export function yearToOffer(today: string, log: LogEntry[]): number | null {
	const year = reviewYear(today);
	return year !== null && log.some((e) => !e.skipped && e.date.startsWith(`${year}-`))
		? year
		: null;
}

const inThisYear = (year: number) => (e: LogEntry) => e.date.startsWith(`${year}-`);

const heldSeconds = (e: LogEntry) =>
	e.steps.reduce((sum, _, i) => sum + holdSeconds(e.steps, i), 0);

/** Minutes after midnight; a session that ran past midnight counts as 24:30 and so on (as in the statistics). */
const minutesOfDay = (ms: number, daysLater = 0) => {
	const d = new Date(ms);
	return daysLater * 1440 + d.getHours() * 60 + d.getMinutes();
};

/** The earliest start and the latest finish of any day. */
function extremes(done: LogEntry[]): Pick<YearInReview, 'earliest' | 'latest'> {
	const timed = done.filter((e) => e.finishedAt > e.startedAt);
	if (timed.length < 3) return { earliest: null, latest: null };
	const starts = timed.map((e) => ({ e, at: minutesOfDay(e.startedAt) }));
	const ends = timed.map((e) => ({
		e,
		at: minutesOfDay(
			e.finishedAt,
			Math.max(0, dayNumber(e.date, toDateString(new Date(e.finishedAt))) - 1)
		)
	}));
	const early = starts.reduce((a, b) => (b.at < a.at ? b : a));
	const late = ends.reduce((a, b) => (b.at > a.at ? b : a));
	return {
		earliest: { time: formatMinutesOfDay(early.at), date: early.e.date },
		latest: { time: formatMinutesOfDay(late.at), date: late.e.date }
	};
}

function tally(done: LogEntry[]) {
	const monthSeconds = Array.from({ length: 12 }, () => 0);
	const perLabel = new Map<string, YearDilator & { seconds: number }>();
	for (const e of done) {
		const month = dateParts(e.date)[1] - 1;
		monthSeconds[month] = (monthSeconds[month] ?? 0) + heldSeconds(e);
		e.steps.forEach((st, i) => {
			const mine = perLabel.get(st.label) ?? {
				label: st.label,
				nickname: st.nickname,
				color: st.color,
				seconds: 0
			};
			mine.seconds += holdSeconds(e.steps, i);
			perLabel.set(st.label, mine);
		});
	}
	const top = Math.max(...monthSeconds);
	const busiest = monthSeconds.indexOf(top);
	return {
		monthSeconds,
		busiestMonth:
			monthSeconds.filter((x) => x > 0).length > 1 ? { month: busiest, seconds: top } : null,
		topDilators: [...perLabel.values()].sort((a, b) => b.seconds - a.seconds).slice(0, 5)
	};
}

/** Both logs are newest first. */
function steppedUpIn(log: LogEntry[], done: LogEntry[], first: string): YearInReview['steppedUp'] {
	const everDone = log.filter((e) => !e.skipped);
	const known = new Set(everDone.at(-1)?.steps.map((s) => s.label));
	for (const e of everDone) if (e.date < first) e.steps.forEach((s) => known.add(s.label));
	const steppedUp: YearInReview['steppedUp'] = [];
	for (const e of [...done].reverse()) {
		for (const st of e.steps) {
			if (known.has(st.label)) continue;
			known.add(st.label);
			steppedUp.push({ label: st.label, nickname: st.nickname, color: st.color, date: e.date });
		}
	}
	return steppedUp;
}

/** Only when there were enough swaps in both halves, and the later ones were clearly quicker. */
function quickerSwaps(done: LogEntry[]): YearInReview['swaps'] {
	const half = Math.floor(done.length / 2);
	const late = swapStats(done.slice(0, half)).all;
	const early = swapStats(done.slice(half)).all;
	if (!early || !late || early.values.length < 5 || late.values.length < 5) return null;
	return late.average < early.average * 0.8 ? { first: early.average, last: late.average } : null;
}

export function yearInReview(
	settings: Settings,
	log: LogEntry[],
	year: number,
	today: string
): YearInReview | null {
	const yearLog = log.filter(inThisYear(year));
	const done = yearLog.filter((e) => !e.skipped);
	if (done.length === 0) return null;

	const first = `${year}-01-01`;
	const last = `${year}-12-31`;
	const end = today < last ? today : last;
	const days = consistency(dayCells(settings, log, end, Math.min(366, dayNumber(first, end))));

	return {
		year,
		sessions: done.length,
		seconds: done.reduce((sum, e) => sum + heldSeconds(e), 0),
		activeDays: days.activeDays,
		perfectDays: days.perfectDays,
		plannedDays: days.plannedDays,
		bestStreak: computeStreak(settings, yearLog, end).best,
		...tally(done),
		...extremes(done),
		steppedUp: steppedUpIn(log, done, first),
		swaps: quickerSwaps(done)
	};
}
