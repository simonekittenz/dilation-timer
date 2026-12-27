import { addDays, addMonths, dateParts, weekdayIndex } from './dates';
import { consistency, dayCells, type DayCell } from './stats';
import { STORAGE_KEYS } from './storageKeys';
import type { LogEntry, Settings } from './types';

type HistoryView = 'list' | 'calendar';

export function readHistoryView(): HistoryView {
	try {
		return localStorage.getItem(STORAGE_KEYS.historyView) === 'calendar' ? 'calendar' : 'list';
	} catch {
		return 'list';
	}
}

export function saveHistoryView(view: HistoryView) {
	try {
		localStorage.setItem(STORAGE_KEYS.historyView, view);
	} catch {
		// The switch still works for this visit if storage is unavailable.
	}
}

export interface HistoryMonth {
	title: string;
	days: DayCell[];
	offset: number;
	previous: string;
	next: string;
	sessions: number;
	seconds: number;
	perfectDays: number;
}

/** Use the same schedule and hold durations as Statistics, grouped by the session's assigned day. */
export function historyMonth(
	settings: Settings,
	log: LogEntry[],
	selected: string,
	today: string
): HistoryMonth {
	const [year, month] = dateParts(selected);
	const first = selected.slice(0, 8) + '01';
	const last = addDays(addMonths(first, 1), -1);
	const days = dayCells(settings, log, today, dateParts(last)[2], last);
	const elapsed = days.filter((d) => d.date <= today);
	return {
		title: new Date(year, month - 1, 1).toLocaleDateString(undefined, {
			month: 'long',
			year: 'numeric'
		}),
		days,
		offset: weekdayIndex(first),
		previous: addMonths(selected, -1),
		next: addMonths(selected, 1),
		sessions: elapsed.reduce((n, d) => n + d.sessions, 0),
		seconds: elapsed.reduce((n, d) => n + d.seconds, 0),
		perfectDays: consistency(elapsed).perfectDays
	};
}
