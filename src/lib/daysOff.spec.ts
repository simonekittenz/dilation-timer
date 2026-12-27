/**
 * Phases that do not have sessions every day: "every other day" and "chosen days". Everything that asks what is planned
 * for a date has to agree on the days off.
 */
import { describe, expect, it } from 'vitest';
import { at } from './arrays';
import { addDays } from './dates';
import { defaultSettings } from './defaults';
import { wihDilators } from './dilators';
import { migrateSettings } from './migrate';
import { atLocalTime, defaultReminders, planReminders } from './reminders';
import { firstSessionDate, nextSessionDate, plannedPhase, slotsForDate } from './schedule';
import { summarizeWeek } from './setup';
import { buildSettings, messagesToText } from './settingsDraft';
import { dayCells } from './stats';
import { computeStreak } from './streak';
import type { DayPattern, LogEntry, Phase, Settings, SlotId } from './types';

// 2026-01-05 is a Monday and day 1
const START = '2026-01-05';
const onDay = (n: number) => addDays(START, n - 1);
const steps = [{ dilatorId: 'd0', minutes: 20 }];
const phase = (id: string, fromDay: number, toDay: number | null, days?: DayPattern): Phase => ({
	id,
	label: id,
	fromDay,
	toDay,
	slots: ['morning', 'evening'],
	steps,
	...(days ? { days } : {})
});

/** Days 1 to 14 every other day, then Monday and Thursday for ever. */
function plan(
	phases: Phase[] = [
		phase('alternate', 1, 14, { kind: 'every-other' }),
		phase('weekly', 15, null, { kind: 'weekdays', days: [0, 3] })
	]
): Settings {
	return {
		...defaultSettings(),
		startDate: START,
		setup: 'done',
		dilators: wihDilators(),
		phases,
		reminders: defaultReminders()
	};
}

const entry = (date: string, slot: SlotId, skipped = false): LogEntry => ({
	id: `${date}-${slot}`,
	date,
	slot,
	startedAt: 0,
	finishedAt: 1,
	skipped,
	steps: []
});
const both = (date: string) => [entry(date, 'morning'), entry(date, 'evening')];

describe('what is planned on a date', () => {
	it('has sessions on the days of the pattern, and none on the days off', () => {
		const settings = plan();
		const planned = [1, 2, 3, 4, 5].map(
			(n) => slotsForDate(settings, onDay(n), '00:00', []).length
		);
		expect(planned).toEqual([2, 0, 2, 0, 2]);
		expect(plannedPhase(settings, onDay(2))).toBeUndefined();
		expect(plannedPhase(settings, onDay(3))?.id).toBe('alternate');
	});

	it('follows the chosen weekdays in a later phase', () => {
		const settings = plan();
		// day 15 is a Monday (2026-01-19), day 18 a Thursday
		const counts = [15, 16, 17, 18, 19, 20, 21, 22].map(
			(n) => slotsForDate(settings, onDay(n), '00:00', []).length
		);
		expect(counts).toEqual([2, 0, 0, 2, 0, 0, 0, 2]);
	});

	it('finds the next day with sessions', () => {
		const settings = plan();
		expect(nextSessionDate(settings, onDay(2))).toBe(onDay(3));
		expect(nextSessionDate(settings, onDay(3))).toBe(onDay(3));
		expect(nextSessionDate(settings, onDay(14))).toBe(onDay(15));
		expect(nextSessionDate(settings, onDay(19))).toBe(onDay(22));
	});

	it('finds the first scheduled session rather than assuming a fixed preparation week', () => {
		const rest = { ...phase('rest', 1, 2), slots: [] };
		const weekly = phase('weekly', 3, null, { kind: 'weekdays', days: [4] });
		expect(firstSessionDate(plan())).toBe(START);
		expect(firstSessionDate(plan([rest, weekly]))).toBe('2026-01-09');
		expect(firstSessionDate({ ...plan([rest, weekly]), startDate: '2026-01-08' })).toBe(
			'2026-01-16'
		);
		expect(firstSessionDate(plan([phase('later', 500, null)]))).toBe(onDay(500));
	});

	it('says there is none when nothing is planned', () => {
		const rest: Phase = { ...phase('rest', 1, null), slots: [], steps: [] };
		expect(nextSessionDate(plan([rest]), START)).toBeNull();
		expect(firstSessionDate(plan([rest]))).toBeNull();
		expect(firstSessionDate({ ...plan(), startDate: '' })).toBeNull();
		expect(
			firstSessionDate(plan([phase('short', 1, 2, { kind: 'weekdays', days: [4] })]))
		).toBeNull();
	});
});

describe('the streak, with days off', () => {
	it('is not broken by a day off, and does not grow on it', () => {
		const settings = plan();
		const log = [...both(onDay(1)), ...both(onDay(3)), ...both(onDay(5))];
		expect(computeStreak(settings, log, onDay(6))).toMatchObject({
			current: 3,
			best: 3,
			todayPending: false
		});
	});

	it('is broken by a planned day that was missed', () => {
		const settings = plan();
		const log = [...both(onDay(1)), entry(onDay(3), 'morning'), ...both(onDay(5))];
		expect(computeStreak(settings, log, onDay(6))).toMatchObject({ current: 1, best: 1 });
	});

	it('has nothing pending on a day off', () => {
		expect(computeStreak(plan(), both(onDay(1)), onDay(2))).toMatchObject({
			current: 1,
			best: 1,
			todayPending: false
		});
	});
});

describe('the days in History, with days off', () => {
	it('shows a day off as a rest day with nothing planned', () => {
		const cells = dayCells(plan(), both(onDay(1)), onDay(4), 4);
		expect(cells.map((c) => [c.kind, c.planned])).toEqual([
			['done', 2],
			['rest', 0],
			['missed', 2],
			['rest', 0]
		]);
	});

	it('still counts a session done on a day off', () => {
		const cells = dayCells(plan(), [entry(onDay(2), 'morning')], onDay(3), 2);
		expect(at(cells, 0)).toMatchObject({ kind: 'done', sessions: 1, planned: 0 });
	});
});

describe('reminders, with days off', () => {
	it('plans none for a day off', () => {
		const settings = plan();
		const early = atLocalTime(onDay(1), '06:00');
		const days = planReminders(settings, [], early, 5).map((r) => r.date);
		expect(new Set(days)).toEqual(new Set([onDay(1), onDay(3), onDay(5)]));
	});
});

describe('"does this look right?", with days off', () => {
	it('says how often, and that there is no session today', () => {
		const settings = plan();
		expect(summarizeWeek(settings, onDay(1))).toMatchObject({
			state: 'dilation',
			pattern: 'every other day',
			sessionToday: true
		});
		expect(summarizeWeek(settings, onDay(2))).toMatchObject({
			state: 'dilation',
			pattern: 'every other day',
			sessionToday: false
		});
	});

	it('says nothing about the pattern when it is every day', () => {
		const every = plan([phase('daily', 1, null)]);
		expect(summarizeWeek(every, onDay(2))).toMatchObject({
			pattern: undefined,
			sessionToday: true
		});
	});
});

describe('saving and opening, with days off', () => {
	it('keeps the pattern when settings are saved from the form and opened again', () => {
		const settings = plan();
		const built = buildSettings(structuredClone(settings), messagesToText(settings.messages));
		expect(built?.phases.map((p) => p.days)).toEqual([
			{ kind: 'every-other' },
			{ kind: 'weekdays', days: [0, 3] }
		]);
		expect(migrateSettings(built ?? undefined).phases.map((p) => p.days)).toEqual(
			built?.phases.map((p) => p.days)
		);
	});

	it('drops a pattern that makes no sense, and adds none to a phase that had none', () => {
		const settings = plan([
			phase('a', 1, null),
			{ ...phase('b', 1, null), days: { kind: 'weekdays', days: [] } }
		]);
		const built = buildSettings(structuredClone(settings), messagesToText(settings.messages));
		expect(built?.phases.every((p) => !('days' in p))).toBe(true);
		const saved = {
			...settings,
			phases: [{ ...phase('c', 1, null), days: 'sometimes' as unknown as DayPattern }]
		};
		expect(migrateSettings(saved).phases.every((p) => !('days' in p))).toBe(true);
	});
});
