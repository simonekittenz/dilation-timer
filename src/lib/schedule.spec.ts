import { describe, expect, it } from 'vitest';
import { dayNumber } from './dates';
import { WIH_PHASES, defaultSettings } from './defaults';
import { resolveSteps } from './dilators';
import {
	daysUntilDilation,
	isRestPhase,
	lateNightSession,
	nextOpenSlot,
	PAIR_CHOICES,
	phaseForDate,
	phaseProgress,
	routineTitle,
	sessionsChoice,
	sharedPair,
	slotsForChoice,
	SESSION_CHOICES,
	slotsForDate,
	withPair
} from './schedule';
import type { LogEntry, Phase } from './types';
import { at } from './arrays';

const settings = defaultSettings(new Date(2026, 0, 1));
const total = (id: string) =>
	WIH_PHASES.find((p) => p.id === id)!.steps.reduce((sum, s) => sum + s.minutes, 0);

describe('schedule', () => {
	it('numbers days from the start date', () => {
		expect(dayNumber('2026-01-01', '2026-01-01')).toBe(1);
		expect(dayNumber('2026-01-01', '2026-03-30')).toBe(89);
	});

	it('picks the phase for a date', () => {
		expect(phaseForDate(settings, '2026-01-01')?.id).toBe('wih-week-0');
		expect(phaseForDate(settings, '2026-01-07')?.id).toBe('wih-week-0');
		expect(phaseForDate(settings, '2026-01-08')?.id).toBe('wih-week-1-day-1');
		expect(phaseForDate(settings, '2026-01-14')?.id).toBe('wih-week-1-day-4-7');
		expect(phaseForDate(settings, '2026-01-15')?.id).toBe('wih-week-2');
		expect(phaseForDate(settings, '2026-03-18')?.id).toBe('wih-week-10');
		expect(phaseForDate(settings, '2026-03-19')?.id).toBe('wih-week-11-52');
		expect(phaseForDate(settings, '2025-12-31')).toBeUndefined();
	});

	it('starts with a rest week where nothing is scheduled', () => {
		const rest = WIH_PHASES[0];
		expect(rest!.fromDay).toBe(1);
		expect(rest!.toDay).toBe(7);
		expect(isRestPhase(rest!)).toBe(true);
		expect(slotsForDate(settings, '2026-01-03', '10:00', [])).toEqual([]);
		expect(WIH_PHASES.filter(isRestPhase).map((p) => p.id)).toEqual(['wih-week-0']);
	});

	it('labels phases as past, current or upcoming', () => {
		const progress = (day: number) =>
			Object.fromEntries(
				settings.phases.map((p) => [p.id, phaseProgress(settings.phases, p, day)])
			);
		const onDay10 = progress(10);
		expect(onDay10['wih-week-0']).toBe('past');
		expect(onDay10['wih-week-1-day-1']).toBe('past');
		expect(onDay10['wih-week-1-day-3']).toBe('current');
		expect(onDay10['wih-week-2']).toBe('upcoming');
		expect(Object.values(onDay10).filter((v) => v === 'current')).toHaveLength(1);
		// before day 1 nothing has happened yet
		expect(Object.values(progress(0)).every((v) => v === 'upcoming')).toBe(true);
	});

	it('counts the days until dilation starts', () => {
		expect(daysUntilDilation(settings.phases, 1)).toBe(7);
		expect(daysUntilDilation(settings.phases, 7)).toBe(1);
		expect(daysUntilDilation(settings.phases, 8)).toBe(1);
		expect(daysUntilDilation(settings.phases, 800)).toBeNull();
	});

	it('transcribes the WIH program without gaps or overlaps', () => {
		WIH_PHASES.slice(1).forEach((p, i) => {
			expect(p.fromDay).toBe((at(WIH_PHASES, i).toDay ?? 0) + 1);
		});
		expect(WIH_PHASES.at(-1)?.toDay).toBeNull();
	});

	it('keeps the per-session totals from the printed chart', () => {
		expect(total('wih-week-1-day-1')).toBe(30);
		expect(total('wih-week-1-day-4-7')).toBe(120);
		for (let n = 2; n <= 10; n++) expect(total(`wih-week-${n}`)).toBe(75);
		expect(total('wih-week-11-52')).toBe(75);
		expect(total('wih-year-2')).toBe(60);
		expect(total('wih-year-3-plus')).toBe(60);
	});

	it('ships Dilator 5 in the kit but not in the standard schedule', () => {
		expect(settings.dilators.map((d) => d.id)).toContain('d5');
		const used = new Set(WIH_PHASES.flatMap((p) => p.steps.map((st) => st.dilatorId)));
		expect(used.has('d5')).toBe(false);
		expect([...used].sort()).toEqual(['d0', 'd1', 'd2', 'd3', 'd4']);
	});

	it('resolves phase steps against the dilator list', () => {
		const phase = WIH_PHASES.find((p) => p.id === 'wih-week-4')!;
		const steps = resolveSteps(settings.dilators, phase.steps);
		expect(steps.map((x) => x.label)).toEqual(['Dilator 0', 'Dilator 1', 'Dilator 2']);
		expect(steps[2]).toMatchObject({ color: '#f2c94c', diameterMm: 26, minutes: 50 });
	});

	it('only calls the morning overdue once the morning is over', () => {
		const statusesAt = (t: string) =>
			slotsForDate(settings, '2026-01-15', t, []).map((x) => x.status);
		expect(statusesAt('09:00')).toEqual(['due', 'upcoming']);
		expect(statusesAt('13:00')).toEqual(['overdue', 'upcoming']);
		expect(statusesAt('18:00')).toEqual(['overdue', 'due']);
		expect(statusesAt('23:59')).toEqual(['overdue', 'due']);
	});

	it('never marks the evening or a daily session overdue', () => {
		const daily = slotsForDate(settings, '2026-01-09', '23:00', []);
		expect(daily.map((x) => x.status)).toEqual(['due']);
	});

	describe('late night', () => {
		const evening = (skipped = false): LogEntry => ({
			id: 'e',
			date: '2026-01-15',
			slot: 'evening',
			startedAt: 0,
			finishedAt: 1,
			skipped,
			steps: []
		});
		const late = (time: string, log: LogEntry[] = [], today = '2026-01-16') =>
			lateNightSession(settings, today, time, log);

		it("offers yesterday's open evening session after midnight", () => {
			expect(late('00:30')).toMatchObject({ date: '2026-01-15', phase: { id: 'wih-week-2' } });
			expect(late('04:59')).not.toBeNull();
		});

		it('stops offering it from 5:00', () => {
			expect(late('05:00')).toBeNull();
			expect(late('13:00')).toBeNull();
		});

		it('is not offered once the evening was done or skipped', () => {
			expect(late('01:00', [evening()])).toBeNull();
			expect(late('01:00', [evening(true)])).toBeNull();
		});

		it('is not offered after a rest day, or when the schedule has no evening', () => {
			expect(late('01:00', [], '2026-01-04')).toBeNull();
			expect(late('01:00', [], '2026-01-10')).toBeNull(); // yesterday was a once-a-day phase
		});
	});

	it('tracks done and skipped slots', () => {
		const entry = (slot: 'morning' | 'evening', skipped = false): LogEntry => ({
			id: slot,
			date: '2026-01-15',
			slot,
			startedAt: 0,
			finishedAt: 1,
			skipped,
			steps: []
		});
		const slots = slotsForDate(settings, '2026-01-15', '13:00', [entry('morning', true)]);
		expect(slots.map((s) => s.status)).toEqual(['skipped', 'upcoming']);
		const both = slotsForDate(settings, '2026-01-15', '21:00', [
			entry('morning'),
			entry('evening')
		]);
		expect(both.map((s) => s.status)).toEqual(['done', 'done']);
		expect(nextOpenSlot(slots)?.slot).toBe('evening');
		expect(nextOpenSlot(both)).toBeUndefined();
	});
});

describe('choosing which parts of the day get a session', () => {
	const withSlots = (slots: ('morning' | 'afternoon' | 'evening' | 'daily')[]) => {
		const s = defaultSettings(new Date(2026, 0, 1));
		s.phases = s.phases.map((p) => ({ ...p, slots }));
		return s;
	};
	const day = '2026-01-20';

	it('is morning and evening unless you choose otherwise', () => {
		const phase = phaseForDate(settings, day)!;
		expect(phase.slots).toEqual(['morning', 'evening']);
		expect(sessionsChoice(phase.slots)).toBe('morning-evening');
		expect(slotsForChoice('morning-evening')).toEqual(['morning', 'evening']);
	});

	it('goes both ways between a choice and the parts of the day', () => {
		for (const choice of [
			'none',
			'one',
			'morning-evening',
			'morning-afternoon',
			'afternoon-evening',
			'morning-afternoon-evening'
		] as const)
			expect(sessionsChoice(slotsForChoice(choice))).toBe(choice);
		expect(slotsForChoice('morning-afternoon-evening')).toEqual([
			'morning',
			'afternoon',
			'evening'
		]);
		expect(slotsForChoice('morning-afternoon')).toEqual(['morning', 'afternoon']);
		expect(slotsForChoice('afternoon-evening')).toEqual(['afternoon', 'evening']);
		expect(slotsForChoice('one')).toEqual(['daily']);
		expect(slotsForChoice('none')).toEqual([]);
	});

	it('labels the slots and opens the afternoon at noon', () => {
		const s = withSlots(['afternoon', 'evening']);
		const morning = slotsForDate(s, day, '09:00', []);
		expect(morning.map((v) => [v.label, v.status])).toEqual([
			['Afternoon', 'upcoming'],
			['Evening', 'upcoming']
		]);
		expect(slotsForDate(s, day, '13:00', []).map((v) => v.status)).toEqual(['due', 'upcoming']);
		// an afternoon session still open when the evening begins is overdue
		expect(slotsForDate(s, day, '18:00', []).map((v) => v.status)).toEqual(['overdue', 'due']);
	});

	it('morning and afternoon: the afternoon is the last of the day, so it never goes overdue', () => {
		const s = withSlots(['morning', 'afternoon']);
		expect(slotsForDate(s, day, '10:00', []).map((v) => v.status)).toEqual(['due', 'upcoming']);
		expect(slotsForDate(s, day, '14:00', []).map((v) => v.status)).toEqual(['overdue', 'due']);
		expect(slotsForDate(s, day, '23:30', []).map((v) => v.status)).toEqual(['overdue', 'due']);
	});

	it('matches an afternoon session in the log to the afternoon', () => {
		const s = withSlots(['afternoon', 'evening']);
		const e: LogEntry = {
			id: 'a',
			date: day,
			slot: 'afternoon',
			startedAt: 0,
			finishedAt: 1,
			steps: []
		};
		expect(slotsForDate(s, day, '15:00', [e]).map((v) => v.status)).toEqual(['done', 'upcoming']);
	});

	it('late night still counts for yesterday evening, and only when there is an evening session', () => {
		const withEvening = withSlots(['afternoon', 'evening']);
		expect(lateNightSession(withEvening, '2026-01-21', '01:00', [])?.date).toBe(day);
		const noEvening = withSlots(['morning', 'afternoon']);
		expect(lateNightSession(noEvening, '2026-01-21', '01:00', [])).toBeNull();
	});
});

describe('three times a day', () => {
	const day = '2026-01-20';
	const three = defaultSettings(new Date(2026, 0, 1));
	three.phases = three.phases.map((p) => ({
		...p,
		slots: slotsForChoice('morning-afternoon-evening')
	}));
	const done = (slot: 'morning' | 'afternoon' | 'evening', skipped = false): LogEntry => ({
		id: `${slot}-${skipped}`,
		date: day,
		slot,
		startedAt: 0,
		finishedAt: 1,
		skipped,
		steps: []
	});

	it('is a choice a person can make, and is shown with all three parts of the day', () => {
		const choice = SESSION_CHOICES.find((c) => c.value === 'morning-afternoon-evening');
		expect(choice?.label).toBe('Three times a day');
		expect(choice?.icon).toBe('☀️🌤️🌙');
	});

	it('counts any three or more parts of the day as three times a day', () => {
		expect(sessionsChoice(['evening', 'morning', 'afternoon'])).toBe('morning-afternoon-evening');
		expect(sessionsChoice(['morning', 'afternoon', 'evening', 'daily'])).toBe(
			'morning-afternoon-evening'
		);
	});

	it('shows three slots through the day: each opens in turn, and is overdue when the next one begins', () => {
		const statuses = (time: string, log: LogEntry[] = []) =>
			slotsForDate(three, day, time, log).map((v) => v.status);
		expect(slotsForDate(three, day, '09:00', []).map((v) => v.label)).toEqual([
			'Morning',
			'Afternoon',
			'Evening'
		]);
		expect(statuses('09:00')).toEqual(['due', 'upcoming', 'upcoming']);
		expect(statuses('13:00')).toEqual(['overdue', 'due', 'upcoming']);
		expect(statuses('18:00')).toEqual(['overdue', 'overdue', 'due']);
		expect(statuses('23:30')).toEqual(['overdue', 'overdue', 'due']);
	});

	it('matches each session in the log to its own part of the day', () => {
		const log = [done('morning'), done('evening', true)];
		const view = slotsForDate(three, day, '15:00', log);
		expect(view.map((v) => v.status)).toEqual(['done', 'due', 'skipped']);
		expect(nextOpenSlot(view)?.slot).toBe('afternoon');
	});

	it('has nothing left to do once all three are done', () => {
		const view = slotsForDate(three, day, '21:00', [
			done('morning'),
			done('afternoon'),
			done('evening')
		]);
		expect(view.every((v) => v.status === 'done')).toBe(true);
		expect(nextOpenSlot(view)).toBeUndefined();
	});

	it('still has a late-night evening session', () => {
		expect(lateNightSession(three, '2026-01-21', '01:00', [])?.date).toBe(day);
		expect(lateNightSession(three, '2026-01-21', '01:00', [done('evening')])).toBeNull();
	});

	it('is left alone by the shortcut for choosing the two parts of the day', () => {
		const phases: Phase[] = [
			{ id: 'a', label: 'a', fromDay: 1, toDay: 7, slots: ['morning', 'evening'], steps: [] },
			{
				id: 'b',
				label: 'b',
				fromDay: 8,
				toDay: null,
				slots: ['morning', 'afternoon', 'evening'],
				steps: []
			}
		];
		expect(sharedPair(phases, () => true)).toBe('morning-evening');
		const moved = withPair(phases, 'afternoon-evening', () => true);
		expect(moved.map((p) => p.slots)).toEqual([
			['afternoon', 'evening'],
			['morning', 'afternoon', 'evening']
		]);
		expect(sharedPair([phases[1] as Phase], () => true)).toBeNull();
		expect(PAIR_CHOICES.map((c) => c.value)).toEqual([
			'morning-evening',
			'morning-afternoon',
			'afternoon-evening'
		]);
	});
});

describe('one choice for the whole schedule', () => {
	const mk = (
		id: string,
		slots: ('morning' | 'afternoon' | 'evening' | 'daily')[],
		toDay: number | null
	): Phase => ({
		id,
		label: id,
		fromDay: 1,
		toDay,
		slots,
		steps: [{ dilatorId: 'x', minutes: 5 }]
	});
	const phases = [
		mk('rest', [], 7),
		mk('past', ['morning', 'evening'], 14),
		mk('now', ['morning', 'evening'], 28),
		mk('once', ['daily'], 40),
		mk('later', ['morning', 'evening'], null)
	];
	const notPast = (p: Phase) => p.id !== 'past';

	it('says which pair the phases share, or that they differ, or that there is nothing to choose', () => {
		expect(sharedPair(phases, notPast)).toBe('morning-evening');
		const mixed = withPair(phases, 'afternoon-evening', (p) => p.id === 'now');
		expect(sharedPair(mixed, notPast)).toBe('mixed');
		expect(sharedPair([mk('a', [], 3), mk('b', ['daily'], null)], () => true)).toBeNull();
	});

	it('moves every included phase with two sessions, and leaves rest, once-a-day and finished phases alone', () => {
		const out = withPair(phases, 'afternoon-evening', notPast);
		expect(out.map((p) => p.slots)).toEqual([
			[],
			['morning', 'evening'],
			['afternoon', 'evening'],
			['daily'],
			['afternoon', 'evening']
		]);
		expect(sharedPair(out, notPast)).toBe('afternoon-evening');
		// nothing else about a phase changes, and the original is not touched
		expect(out[2]).toMatchObject({ id: 'now', fromDay: 1, toDay: 28, steps: at(phases, 2).steps });
		expect(at(phases, 2).slots).toEqual(['morning', 'evening']);
	});

	it('works for morning & afternoon too', () => {
		const out = withPair(phases, 'morning-afternoon', () => true);
		expect(at(out, 1).slots).toEqual(['morning', 'afternoon']);
		expect(sharedPair(out, () => true)).toBe('morning-afternoon');
	});
});

describe('the title of a routine', () => {
	it('counts the sessions and says on which days', () => {
		expect(routineTitle([], undefined)).toBe('Rest days');
		expect(routineTitle(['daily'], undefined)).toBe('1 session per day');
		expect(routineTitle(['morning', 'evening'], undefined)).toBe('2 sessions per day');
		expect(routineTitle(['morning', 'evening'], { kind: 'every-other' })).toBe(
			'2 sessions every other day'
		);
		expect(routineTitle(['daily'], { kind: 'weekdays', days: [4, 0, 2] })).toBe(
			'1 session on Mon, Wed, Fri'
		);
	});
});
