import { FALLBACK_COLOR } from './dilators';
import { migrateLog, migrateSettings, normalizeSlot } from './migrate';
import type { ActiveSession, LogEntry, Settings } from './types';

/** What the app keeps on the device between visits. */
export interface Saved {
	settings: Settings;
	log: LogEntry[];
	/** A session that was still running when the app was left. */
	active: ActiveSession | null;
}

/**
 * What was saved (the text from `localStorage`), made safe to use: older formats brought up to date, and
 * nothing at all when it cannot be read. `hasData` says whether anything was there, even if it was broken,
 * because the start page is only for visitors with nothing on the device. All or nothing: a broken
 * save never leaves the settings of one visit and the history of another.
 */
export function readSaved(raw: string | null): { hasData: boolean; saved: Saved | null } {
	if (raw === null) return { hasData: false, saved: null };
	if (raw === '') return { hasData: true, saved: null };
	try {
		const parsed = JSON.parse(raw) as Partial<Saved>;
		const active = parsed.active
			? {
					...parsed.active,
					slot: normalizeSlot(parsed.active.slot),
					steps: parsed.active.steps.map((step) => ({
						...step,
						color: step.color ?? FALLBACK_COLOR
					}))
				}
			: null;
		const settings = migrateSettings(parsed.settings);
		return {
			hasData: true,
			saved: { settings, log: migrateLog(parsed.log ?? [], settings.dilators), active }
		};
	} catch {
		return { hasData: true, saved: null };
	}
}

export const writeSaved = (saved: Saved): string => JSON.stringify(saved);

/** A saved list of words (the messages already dismissed), or null when there is none or it is broken. */
export function readStrings(raw: string | null): string[] | null {
	try {
		const parsed: unknown = JSON.parse(raw ?? '[]');
		return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : null;
	} catch {
		return null;
	}
}

/** Adds to a list that only has to remember the most recent `keep` of them. */
export const remember = (
	list: readonly string[],
	more: readonly string[],
	keep: number
): string[] => [...list, ...more].slice(-keep);
