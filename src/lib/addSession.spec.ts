import { describe, expect, it } from 'vitest';
import { addDoneSession, missingSlots, usualTime } from './addSession';
import { defaultSettings } from './defaults';
import { computeStreak } from './streak';
import { finishStats, gapStats } from './stats';
import type { LogEntry } from './types';

// 2026-01-15 onwards: a morning and an evening session every day
const settings = defaultSettings(new Date(2026, 0, 1));
const now = new Date(2026, 0, 17, 12, 0).getTime();
const input = { date: '2026-01-16', slot: 'morning' as const, time: '08:00', id: 'new' };
const entry = (date: string, slot: 'morning' | 'evening', skipped = false): LogEntry => ({
	id: `${date}-${slot}`,
	date,
	slot,
	startedAt: new Date(`${date}T${slot === 'morning' ? '08' : '20'}:00:00`).getTime(),
	finishedAt: new Date(`${date}T${slot === 'morning' ? '09' : '21'}:00:00`).getTime(),
	skipped,
	steps: []
});

describe('putting a session in the history that was done but never made it', () => {
	it('lists what is still missing on that day, including a skipped one', () => {
		expect(missingSlots(settings, '2026-01-16', []).map((s) => s.slot)).toEqual([
			'morning',
			'evening'
		]);
		const log = [entry('2026-01-16', 'morning'), entry('2026-01-16', 'evening', true)];
		expect(missingSlots(settings, '2026-01-16', log).map((s) => s.slot)).toEqual(['evening']);
		expect(missingSlots(settings, '2026-01-05', [])).toEqual([]);
	});

	it("fills it in from that day's schedule, at the time given, marked as added", () => {
		const result = addDoneSession(settings, [], input, now, '2026-01-17');
		if (!result.ok) throw new Error(result.error);
		const [added] = result.log;
		expect(added).toMatchObject({ id: 'new', date: '2026-01-16', slot: 'morning', added: true });
		expect(added?.startedAt).toBe(new Date(2026, 0, 16, 8, 0).getTime());
		const minutes = added?.steps.reduce((sum, st) => sum + st.plannedMinutes, 0) ?? 0;
		expect(minutes).toBeGreaterThan(0);
		expect(added?.finishedAt).toBe(new Date(2026, 0, 16, 8, 0).getTime() + minutes * 60_000);
		expect(added?.steps.every((st) => st.actualSeconds === st.plannedMinutes * 60)).toBe(true);
	});

	it('keeps the history newest first, and lets a skip give way to the real thing', () => {
		const log = [entry('2026-01-16', 'evening'), entry('2026-01-16', 'morning', true)];
		const result = addDoneSession(settings, log, input, now, '2026-01-17');
		if (!result.ok) throw new Error(result.error);
		expect(result.replaced).toBe('2026-01-16-morning');
		expect(result.log.map((e) => e.id)).toEqual(['2026-01-16-evening', 'new']);
	});

	it('cannot be in the future, before the schedule, twice, or on a day without that session', () => {
		const bad = (over: object, log: LogEntry[] = []) => {
			const result = addDoneSession(settings, log, { ...input, ...over }, now, '2026-01-17');
			return result.ok ? 'ok' : result.error;
		};
		expect(bad({ date: '2026-01-18' })).toContain("hasn't happened");
		expect(bad({ date: '2026-01-17', time: '18:00' })).toContain("hasn't happened");
		expect(bad({ date: '2025-12-30' })).toContain('before your schedule');
		expect(bad({ date: '2026-01-05' })).toContain('already in your history');
		expect(bad({}, [entry('2026-01-16', 'morning')])).toContain('already in your history');
		expect(bad({ time: '' })).toContain('Pick');
		expect(bad({ time: '25:00' })).toContain('Pick');
		expect(bad({ date: 'tomorrow' })).toContain('Pick');
	});

	it('mends a streak, and keeps its made-up times out of the finish times and gaps', () => {
		const days = ['2026-01-15', '2026-01-17'].flatMap((d) => [
			entry(d, 'morning'),
			entry(d, 'evening')
		]);
		const evening = { ...input, slot: 'evening' as const, time: '20:00', id: 'e' };
		const first = addDoneSession(settings, days, input, now, '2026-01-17');
		if (!first.ok) throw new Error(first.error);
		const both = addDoneSession(settings, first.log, evening, now, '2026-01-17');
		if (!both.ok) throw new Error(both.error);
		expect(computeStreak(settings, days, '2026-01-18').current).toBe(1);
		expect(computeStreak(settings, both.log, '2026-01-18').current).toBe(3);
		const real = days.filter((e) => !e.added);
		expect(finishStats(both.log)).toEqual(finishStats(real));
		expect(gapStats(both.log)).toEqual(gapStats(real));
	});

	it('starts from the time of day people usually do it', () => {
		expect(usualTime('morning')).toBe('08:00');
		expect(usualTime('evening')).toBe('20:00');
		expect(usualTime('daily')).toBe('10:00');
		expect(usualTime('afternoon')).toBe('14:00');
	});
});
