import { describe, expect, it } from 'vitest';
import {
	cleanPattern,
	describePattern,
	onPatternDay,
	toggleWeekday,
	weekdayNames
} from './dayPattern';
import type { DayPattern, Phase } from './types';

// 2026-01-01 is day 1 and a Thursday
const START = '2026-01-01';
const phase = (days?: DayPattern, fromDay = 1): Phase => ({
	id: 'p',
	label: 'P',
	fromDay,
	toDay: null,
	slots: ['daily'],
	steps: [{ dilatorId: 'd0', minutes: 10 }],
	...(days ? { days } : {})
});

describe('which days of a phase have sessions', () => {
	it('is every day when there is no pattern', () => {
		for (const date of ['2026-01-01', '2026-01-02', '2026-03-09'])
			expect(onPatternDay(phase(), START, date)).toBe(true);
	});

	it('is every other day from the first day of the phase', () => {
		const alternate = phase({ kind: 'every-other' });
		expect(
			['01', '02', '03', '04', '05'].map((d) => onPatternDay(alternate, START, `2026-01-${d}`))
		).toEqual([true, false, true, false, true]);
	});

	it('counts every other day from where the phase starts, not from the surgery', () => {
		const later = phase({ kind: 'every-other' }, 4); // starts on 2026-01-04
		expect(onPatternDay(later, START, '2026-01-04')).toBe(true);
		expect(onPatternDay(later, START, '2026-01-05')).toBe(false);
		expect(onPatternDay(later, START, '2026-01-06')).toBe(true);
	});

	it('is the chosen weekdays, Monday to Sunday as 0 to 6', () => {
		const monWedFri = phase({ kind: 'weekdays', days: [0, 2, 4] });
		// 2026-01-05 is a Monday
		const week = ['05', '06', '07', '08', '09', '10', '11'].map((d) =>
			onPatternDay(monWedFri, START, `2026-01-${d}`)
		);
		expect(week).toEqual([true, false, true, false, true, false, false]);
	});
});

describe('saying it in words', () => {
	it('describes each pattern', () => {
		expect(describePattern(undefined)).toBe('every day');
		expect(describePattern({ kind: 'every-other' })).toBe('every other day');
		expect(describePattern({ kind: 'weekdays', days: [3] })).toBe('once a week (Thu)');
		expect(describePattern({ kind: 'weekdays', days: [0, 3] })).toBe('twice a week (Mon, Thu)');
		expect(describePattern({ kind: 'weekdays', days: [4, 0, 2] })).toBe(
			'3 times a week (Mon, Wed, Fri)'
		);
	});

	it('names weekdays in order', () => {
		expect(weekdayNames([6, 0])).toBe('Mon, Sun');
	});
});

describe('cleaning up a pattern', () => {
	it('keeps good ones, sorted and without repeats', () => {
		expect(cleanPattern({ kind: 'every-other' })).toEqual({ kind: 'every-other' });
		expect(cleanPattern({ kind: 'weekdays', days: [4, 0, 4, 2] })).toEqual({
			kind: 'weekdays',
			days: [0, 2, 4]
		});
	});

	it('treats anything unusable as every day', () => {
		for (const bad of [
			null,
			undefined,
			3,
			'x',
			{},
			{ kind: 'weekly' },
			{ kind: 'weekdays' },
			{ kind: 'weekdays', days: [] },
			{ kind: 'weekdays', days: [9, -1, 1.5, 'a'] }
		])
			expect(cleanPattern(bad)).toBeUndefined();
	});

	it('treats all seven days as every day', () => {
		expect(cleanPattern({ kind: 'weekdays', days: [0, 1, 2, 3, 4, 5, 6] })).toBeUndefined();
	});

	it('ignores the days that are not weekdays, and keeps the real ones', () => {
		expect(cleanPattern({ kind: 'weekdays', days: [1, 7, 3] })).toEqual({
			kind: 'weekdays',
			days: [1, 3]
		});
	});
});

describe('switching a weekday on and off', () => {
	it('starts a list from nothing, and adds and removes', () => {
		const one = toggleWeekday(undefined, 2);
		expect(one).toEqual({ kind: 'weekdays', days: [2] });
		const two = toggleWeekday(one, 5);
		expect(two).toEqual({ kind: 'weekdays', days: [2, 5] });
		expect(toggleWeekday(two, 2)).toEqual({ kind: 'weekdays', days: [5] });
	});

	it('does not let the last day go, because a phase with no days is something else', () => {
		expect(toggleWeekday({ kind: 'weekdays', days: [3] }, 3)).toEqual({
			kind: 'weekdays',
			days: [3]
		});
	});

	it('goes back to every day when all seven are on', () => {
		const six: DayPattern = { kind: 'weekdays', days: [0, 1, 2, 3, 4, 5] };
		expect(toggleWeekday(six, 6)).toBeUndefined();
	});

	it('starts from the chosen days when it was every other day', () => {
		expect(toggleWeekday({ kind: 'every-other' }, 1)).toEqual({ kind: 'weekdays', days: [1] });
	});
});
