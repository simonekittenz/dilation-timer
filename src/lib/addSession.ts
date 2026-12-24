import { resolveSteps } from './dilators';
import { dateParts, timeParts } from './dates';
import { plannedPhase, slotsForDate } from './schedule';
import type { LogEntry, SlotId, SlotView, Settings } from './types';

/**
 * "I did one that isn't here": a session that was done but never made it into the history (a flight, a phone that died, a
 * forgotten tap) put in afterwards. It is filled in from the schedule of that day, with the times it would have had, and
 * marked as added so the finish times and gaps in Statistics do not count made-up times.
 */

/** About when each part of the day usually is, as the time to start from. */
const USUAL: Record<SlotId, string> = {
	morning: '08:00',
	afternoon: '14:00',
	evening: '20:00',
	daily: '10:00'
};
export const usualTime = (slot: SlotId): string => USUAL[slot];

/** The sessions planned for that day that are not done yet (a skipped one can still be put right). */
export function missingSlots(settings: Settings, date: string, log: LogEntry[]): SlotView[] {
	return slotsForDate(settings, date, '00:00', log).filter((s) => s.status !== 'done');
}

export type Added = { ok: true; log: LogEntry[]; replaced?: string } | { ok: false; error: string };

const sorted = (log: LogEntry[]) =>
	[...log].sort(
		(a, b) => Math.max(b.finishedAt, b.startedAt) - Math.max(a.finishedAt, a.startedAt)
	);

/** The log with this session in it, or why not. `now` and `today` are given so this can be tried at any moment. */
export function addDoneSession(
	settings: Settings,
	log: LogEntry[],
	input: { date: string; slot: SlotId; time: string; id: string },
	now: number,
	today: string
): Added {
	const { date, slot, time, id } = input;
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}:\d{2}$/.test(time)) {
		return { ok: false, error: 'Pick a day and a time.' };
	}
	if (date > today) return { ok: false, error: "That day hasn't happened yet." };
	if (date < settings.startDate) return { ok: false, error: 'That is before your schedule began.' };
	const phase = plannedPhase(settings, date);
	const open = missingSlots(settings, date, log).find((s) => s.slot === slot);
	if (!phase || !open) return { ok: false, error: 'That session is already in your history.' };
	const [y, m, d] = dateParts(date);
	const [h, min] = timeParts(time);
	const startedAt = new Date(y, m - 1, d, h, min).getTime();
	if (!Number.isFinite(startedAt) || h > 23 || min > 59)
		return { ok: false, error: 'Pick a time.' };
	if (startedAt > now) return { ok: false, error: "That time hasn't happened yet." };
	const steps = resolveSteps(settings.dilators, phase.steps);
	const minutes = steps.reduce((sum, st) => sum + st.minutes, 0);
	const entry: LogEntry = {
		id,
		date,
		slot,
		added: true,
		startedAt,
		finishedAt: Math.min(now, startedAt + minutes * 60_000),
		steps: steps.map((st) => ({
			...(st.dilatorId ? { dilatorId: st.dilatorId } : {}),
			label: st.label,
			nickname: st.nickname,
			color: st.color,
			plannedMinutes: st.minutes,
			actualSeconds: Math.round(st.minutes * 60)
		}))
	};
	// a session that was skipped on purpose is put right: the skip gives way to it
	const replaced = open.entry?.skipped ? open.entry.id : undefined;
	return {
		ok: true,
		log: sorted([entry, ...log.filter((e) => e.id !== replaced)]),
		...(replaced ? { replaced } : {})
	};
}
