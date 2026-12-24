import { describe, expect, it } from 'vitest';
import { defaultSettings } from './defaults';
import { MAX_SAVERS, SAVER_EVERY, computeStreak } from './streak';
import type { LogEntry, SlotId } from './types';

// 2026-01-15 onwards is week 2: a morning and an evening session every day
const settings = defaultSettings(new Date(2026, 0, 1));

const entry = (date: string, slot: SlotId | null, skipped = false): LogEntry => ({
	id: `${date}-${slot}-${skipped}`,
	date,
	slot,
	startedAt: 0,
	finishedAt: 1,
	skipped,
	steps: []
});
const full = (date: string) => [entry(date, 'morning'), entry(date, 'evening')];

describe('three sessions a day', () => {
	const three = defaultSettings(new Date(2026, 0, 1));
	three.phases = three.phases.map((p) => ({ ...p, slots: ['morning', 'afternoon', 'evening'] }));
	const all = (date: string) => [
		entry(date, 'morning'),
		entry(date, 'afternoon'),
		entry(date, 'evening')
	];

	it('needs all three for a day to count', () => {
		const partial = [
			...all('2026-01-15'),
			entry('2026-01-16', 'morning'),
			entry('2026-01-16', 'evening')
		];
		expect(computeStreak(three, partial, '2026-01-17').current).toBe(0);
		expect(
			computeStreak(three, [...all('2026-01-15'), ...all('2026-01-16')], '2026-01-17').current
		).toBe(2);
	});

	it('is ended by a skipped one, like it is with two', () => {
		const log = [
			...all('2026-01-14'),
			entry('2026-01-15', 'morning'),
			entry('2026-01-15', 'afternoon', true),
			entry('2026-01-15', 'evening')
		];
		expect(computeStreak(three, log, '2026-01-16')).toMatchObject({ current: 0, best: 1 });
	});
});

describe('computeStreak', () => {
	it('is nothing without any sessions', () => {
		expect(computeStreak(settings, [], '2026-01-16')).toEqual({
			current: 0,
			best: 0,
			todayPending: true,
			savers: 0,
			lastSaved: null
		});
	});

	it('counts days where every session was done', () => {
		const log = [...full('2026-01-15'), ...full('2026-01-16'), ...full('2026-01-17')];
		expect(computeStreak(settings, log, '2026-01-17')).toEqual({
			current: 3,
			best: 3,
			todayPending: false,
			savers: 0,
			lastSaved: null
		});
	});

	it('does not hold an unfinished today against you, but says it can still grow', () => {
		const log = [...full('2026-01-15'), ...full('2026-01-16'), entry('2026-01-17', 'morning')];
		expect(computeStreak(settings, log, '2026-01-17')).toEqual({
			current: 2,
			best: 2,
			todayPending: true,
			savers: 0,
			lastSaved: null
		});
	});

	it('is ended by a skipped session or a day with a session missing', () => {
		const skipped = [
			...full('2026-01-15'),
			entry('2026-01-16', 'morning'),
			entry('2026-01-16', 'evening', true),
			...full('2026-01-17')
		];
		expect(computeStreak(settings, skipped, '2026-01-17')).toMatchObject({ current: 1, best: 1 });
		const missed = [...full('2026-01-15'), entry('2026-01-16', 'morning'), ...full('2026-01-17')];
		expect(computeStreak(settings, missed, '2026-01-17')).toMatchObject({ current: 1, best: 1 });
	});

	it('remembers the best run after one has ended', () => {
		const log = [
			...full('2026-01-15'),
			...full('2026-01-16'),
			...full('2026-01-17'),
			...full('2026-01-19')
		]; // the 18th was missed
		expect(computeStreak(settings, log, '2026-01-19')).toMatchObject({ current: 1, best: 3 });
	});

	it('passes over rest days without counting or breaking', () => {
		// 2026-01-07 is still the rest week; the schedule starts on the 8th with one daily session
		const log = [entry('2026-01-08', 'daily'), entry('2026-01-09', 'daily')];
		expect(computeStreak(settings, log, '2026-01-09')).toMatchObject({ current: 2 });
		const rest = defaultSettings(new Date(2026, 0, 1));
		expect(computeStreak(rest, [], '2026-01-03')).toEqual({
			current: 0,
			best: 0,
			todayPending: false,
			savers: 0,
			lastSaved: null
		});
	});

	it('ignores extra sessions that stand for no slot', () => {
		const log = [entry('2026-01-15', null), entry('2026-01-15', 'morning')];
		expect(computeStreak(settings, log, '2026-01-16')).toMatchObject({ current: 0 });
	});

	it('gives a past day still to be finished a chance (late night)', () => {
		const log = [
			...full('2026-01-15'),
			entry('2026-01-16', 'morning') // last night's evening is still open at 1 am on the 17th
		];
		expect(computeStreak(settings, log, '2026-01-17', '2026-01-16')).toMatchObject({ current: 1 });
		expect(computeStreak(settings, log, '2026-01-17')).toMatchObject({ current: 0 });
	});

	it('counts a late-night session logged on the previous day', () => {
		const log = [...full('2026-01-15'), ...full('2026-01-16')];
		expect(computeStreak(settings, log, '2026-01-17', null)).toMatchObject({ current: 2 });
	});
});

describe('streak savers', () => {
	const week = (from: string, days: number) =>
		Array.from({ length: days }, (_, i) => {
			const d = new Date(`${from}T12:00:00Z`);
			d.setUTCDate(d.getUTCDate() + i);
			return full(d.toISOString().slice(0, 10));
		}).flat();

	it('earns one for every seven days with everything done, and keeps at most two', () => {
		expect(SAVER_EVERY).toBe(7);
		expect(computeStreak(settings, week('2026-01-15', 6), '2026-01-21').savers).toBe(0);
		expect(computeStreak(settings, week('2026-01-15', 7), '2026-01-21')).toMatchObject({
			current: 7,
			savers: 1
		});
		expect(computeStreak(settings, week('2026-01-15', 21), '2026-02-04').savers).toBe(MAX_SAVERS);
	});

	it('covers a missed day: the streak stays, the saver is used up, and the day is remembered', () => {
		const log = [...week('2026-01-15', 7), ...week('2026-01-23', 2)]; // the 22nd is missing
		expect(computeStreak(settings, log, '2026-01-24')).toMatchObject({
			current: 9,
			best: 9,
			savers: 0,
			lastSaved: '2026-01-22'
		});
	});

	it('does not count the covered day itself, and a skipped session is covered too', () => {
		const log = [
			...week('2026-01-15', 7),
			entry('2026-01-22', 'morning'),
			entry('2026-01-22', 'evening', true),
			...week('2026-01-23', 1)
		];
		expect(computeStreak(settings, log, '2026-01-23')).toMatchObject({ current: 8, savers: 0 });
	});

	it('ends the streak when a second day is missed with no saver left', () => {
		const log = [...week('2026-01-15', 7), ...week('2026-01-23', 1), ...week('2026-01-25', 1)];
		// the 22nd is covered by the saver, the 24th is not
		expect(computeStreak(settings, log, '2026-01-25')).toMatchObject({ current: 1, best: 8 });
	});

	it('never holds today against you, and a day still open as a late-night one waits', () => {
		const log = week('2026-01-15', 7);
		expect(computeStreak(settings, log, '2026-01-22')).toMatchObject({
			savers: 1,
			todayPending: true
		});
		expect(computeStreak(settings, log, '2026-01-23', '2026-01-22')).toMatchObject({
			current: 7,
			savers: 1
		});
	});
});
