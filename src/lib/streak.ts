import { plannedPhase, slotsForDate } from './schedule';
import { addDays, dayNumber } from './dates';
import type { LogEntry, Settings } from './types';

/** A streak saver is earned for every this many days with everything done, and this many can be kept. */
export const SAVER_EVERY = 7;
export const MAX_SAVERS = 2;

export interface Streak {
	/** Days in a row with every scheduled session done. Rest days and days off neither add to it nor break it. */
	current: number;
	/** The longest run there has been. */
	best: number;
	/** Today has sessions that are not all done yet (so the streak can still grow today). */
	todayPending: boolean;
	/** Streak savers in hand now. */
	savers: number;
	/** The last day a streak saver covered, or null. */
	lastSaved: string | null;
}

/**
 * A day counts when all of its scheduled sessions were done. A day that was not covers itself with a streak saver when
 * there is one (the streak stays where it was, and the saver is used up); with none, the run ends. A saver is earned
 * after every seven counted days, and two can be kept. Rest days, days off in "every other day" or "chosen days"
 * phases (and days before the schedule or outside any phase) are passed over. Today is
 * never held against you: while it is unfinished the streak stands at what it was yesterday.
 * `graceDate` is a past day that may still be finished, for instance last night's evening session
 * (see `lateNightSession`), and is treated the same way.
 */
export function computeStreak(
	settings: Settings,
	log: LogEntry[],
	today: string,
	graceDate: string | null = null
): Streak {
	const none: Streak = { current: 0, best: 0, todayPending: false, savers: 0, lastSaved: null };
	const days = dayNumber(settings.startDate, today);
	if (!Number.isFinite(days) || days < 1) return none;

	let current = 0;
	let best = 0;
	let todayPending = false;
	let savers = 0;
	let lastSaved: string | null = null;
	let sinceEarned = 0;
	// walk back from today only as far as the first log entry could matter
	const first = log.reduce((min, e) => (e.date < min ? e.date : min), today);
	const from = first < settings.startDate ? settings.startDate : first;
	for (let date = from; date <= today; date = addDays(date, 1)) {
		if (!plannedPhase(settings, date)) continue;
		const slots = slotsForDate(settings, date, '00:00', log);
		if (slots.every((s) => s.status === 'done')) {
			current++;
			best = Math.max(best, current);
			if (++sinceEarned === SAVER_EVERY) {
				sinceEarned = 0;
				savers = Math.min(MAX_SAVERS, savers + 1);
			}
		} else if (date === today) {
			todayPending = true;
		} else if (date !== graceDate) {
			if (savers > 0) {
				savers--;
				lastSaved = date;
			} else {
				current = 0;
				sinceEarned = 0;
			}
		}
	}
	return { current, best, todayPending, savers, lastSaved };
}
