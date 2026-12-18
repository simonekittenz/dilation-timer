import { addDays, dateParts, timeParts, toDateString } from './dates';
import { resolveSteps } from './dilators';
import { isOpen, isRestPhase, plannedPhase, SLOT_LABELS, slotsForDate } from './schedule';
import { isSettingUp } from './setup';
import type { LogEntry, Reminders, Settings, SlotId, SlotView } from './types';

/** Reminders get ids in this range, so they can all be found and cancelled again. */
export const REMINDER_ID = 42_000;
/** How many days ahead are scheduled. The plan is redone every time the app is opened. */
export const REMINDER_DAYS = 14;
export const SLOT_ORDER: readonly SlotId[] = ['morning', 'afternoon', 'evening', 'daily'];
/**
 * A day has at most three sessions, so a reminder's id depends on the day and on whether it is the first,
 * second or third session of that day, not on the part of the day. That keeps the ids (and what the iPhone has
 * to keep waiting) the same however the sessions are spread over the day.
 */
const IDS_PER_DAY = 3;
/** Every id a plan can use. */
export const REMINDER_IDS: readonly number[] = Array.from(
	{ length: REMINDER_DAYS * IDS_PER_DAY },
	(_, i) => REMINDER_ID + i
);
/** The "remind me again" notification. Only one exists at a time. */
export const SNOOZE_ID = 43_000;
export const SNOOZE_MINUTES = 30;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function defaultReminders(): Reminders {
	return {
		enabled: true,
		times: { morning: '08:00', afternoon: '14:00', evening: '20:00', daily: '10:00' }
	};
}

/** Reads reminders from storage or a backup, whatever shape they are in. */
export function normalizeReminders(raw: unknown): Reminders | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const r = raw as { enabled?: unknown; times?: Partial<Record<SlotId, unknown>> };
	const base = defaultReminders();
	const times = { ...base.times };
	for (const slot of SLOT_ORDER) {
		const t = r.times?.[slot];
		if (typeof t === 'string' && TIME.test(t)) times[slot] = t;
	}
	return { enabled: r.enabled === true, times };
}

/** The parts of the day the schedule has sessions in, in the order of the day. */
export function slotsInSchedule(settings: Settings): SlotId[] {
	const used = new Set(
		settings.phases.filter((p) => !isRestPhase(p)).flatMap((p) => p.slots as SlotId[])
	);
	return SLOT_ORDER.filter((s) => used.has(s));
}

/** The moment a local date (YYYY-MM-DD) and time (HH:MM) fall on. */
export function atLocalTime(date: string, time: string): number {
	const [y, m, d] = dateParts(date);
	const [hh, mm] = timeParts(time);
	return new Date(y, m - 1, d, hh, mm).getTime();
}

export interface PlannedReminder {
	id: number;
	at: number;
	slot: SlotId;
	date: string;
	title: string;
	body: string;
}

const TITLES: Record<SlotId, string> = {
	morning: 'Time for your morning session ♡',
	afternoon: 'Time for your afternoon session ♡',
	evening: 'Time for your evening session ♡',
	daily: 'Time for your session ♡'
};

/**
 * The reminders to hand to the phone: one for every session in the next `REMINDER_DAYS` days that
 * is still to come, at the time chosen for its part of the day. Rest days get none, and neither does
 * a session that is already done or skipped. While a session is running nothing is planned at all.
 */
export function planReminders(
	settings: Settings,
	log: LogEntry[],
	now: number,
	days = REMINDER_DAYS,
	sessionRunning = false
): PlannedReminder[] {
	const reminders = settings.reminders;
	if (!reminders?.enabled || isSettingUp(settings)) return [];
	// the plan is made again when the session ends, so only the reminders that were due meanwhile are lost
	if (sessionRunning) return [];
	const today = toDateString(new Date(now));
	const planned: PlannedReminder[] = [];
	for (let k = 0; k < days; k++) {
		const date = addDays(today, k);
		const phase = plannedPhase(settings, date);
		if (!phase) continue;
		const body = resolveSteps(settings.dilators, phase.steps)
			.map((s) => `${s.label} · ${s.minutes} min`)
			.join(', ');
		for (const [position, view] of slotsForDate(settings, date, '00:00', log).entries()) {
			if (view.status === 'done' || view.status === 'skipped') continue;
			const at = atLocalTime(date, reminders.times[view.slot]);
			if (at <= now) continue;
			planned.push({
				id: REMINDER_ID + k * IDS_PER_DAY + Math.min(position, IDS_PER_DAY - 1),
				at,
				slot: view.slot,
				date,
				title: TITLES[view.slot],
				body
			});
		}
	}
	return planned;
}

/** Today's "Set up reminders" button: the phone app only, and only until they were set up or turned off. */
export const canOfferReminders = (settings: Settings, notificationsAvailable: boolean): boolean =>
	notificationsAvailable && settings.reminders === undefined && !isSettingUp(settings);

/** The buttons on a reminder (and tapping the reminder itself, which is "open"). */
export type ReminderTap = 'start' | 'snooze' | 'off' | 'open';

/** What a tap on a reminder should do. Every one of them opens the app first, so this is only what comes next. */
export interface ReminderTapPlan {
	/** Take down the reminders still showing, and (for all but a plain tap) the snooze still waiting. */
	clearSnooze: boolean;
	/** Start this part of the day's session now. */
	start: SlotId | null;
	/** Go to Today. */
	openToday: boolean;
	/** Remind again in a while: this part of the day, on this date. */
	snooze: { slot: SlotId; date: string } | null;
	/** Say this on Today. */
	say: string | null;
	/** Nothing more to see: the app goes back where it was. */
	background: boolean;
}

export function planReminderTap(
	tap: ReminderTap,
	extra: { slot?: string; date?: string },
	today: string,
	slots: SlotView[],
	sessionRunning: boolean
): ReminderTapPlan {
	const slot = SLOT_ORDER.find((id) => id === extra.slot) ?? null;
	const date = extra.date;
	// a reminder from yesterday, or for a part of the day that is not on today's schedule, is out of date
	const current = slot !== null && date === today;
	const plan: ReminderTapPlan = {
		clearSnooze: tap !== 'open',
		start: null,
		openToday: false,
		snooze: null,
		say: null,
		background: false
	};
	if (tap === 'start') {
		const view = slots.find((s) => s.slot === slot);
		const canStart = current && view !== undefined && isOpen(view) && !sessionRunning;
		return { ...plan, start: canStart ? slot : null, openToday: true };
	}
	if (tap === 'snooze') return current ? { ...plan, snooze: { slot, date } } : plan;
	if (tap === 'off') {
		return { ...plan, say: 'Okay, no more reminders for this session ♡', background: true };
	}
	return { ...plan, openToday: true };
}

/** The words on a snoozed reminder. */
export const snoozeBody = (slot: SlotId): string =>
	slot === 'daily'
		? 'Time for your session ♡'
		: `Time for your ${SLOT_LABELS[slot].toLowerCase()} session ♡`;

/** What to say after "remind me again", once the phone has said whether it could. */
export const snoozeSaid = (worked: boolean): string =>
	worked
		? `Okay, I'll remind you again in ${SNOOZE_MINUTES} minutes ♡`
		: "Couldn't set that reminder. Check that notifications are allowed for this app.";

/** Saving happens a lot (every timer change), so the phone is only bothered when the plan really is different. */
export const reminderSyncKey = (
	plan: PlannedReminder[],
	quiet: boolean,
	soundPack?: string
): string => JSON.stringify([plan, quiet, soundPack ?? null]);
