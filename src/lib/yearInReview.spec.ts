import { describe, expect, it } from 'vitest';
import { defaultSettings } from './defaults';
import { at } from './arrays';
import type { LogEntry, SlotId } from './types';
import { reviewYear, yearFlavour, yearInReview, yearTitle, yearToOffer } from './yearInReview';

const settings = defaultSettings(new Date(2026, 0, 1));

const session = (
	date: string,
	slot: SlotId | null,
	labels: string[] = ['Small'],
	extra: Partial<LogEntry['steps'][number]> = {}
): LogEntry => ({
	id: `${date}-${slot}-${labels.join()}`,
	date,
	slot,
	startedAt: 0,
	finishedAt: 1,
	steps: labels.map((label) => ({ label, plannedMinutes: 10, actualSeconds: 600, ...extra }))
});

describe('reviewYear', () => {
	it('looks back on this year in December and on the last one in January', () => {
		expect(reviewYear('2026-12-01')).toBe(2026);
		expect(reviewYear('2027-01-31')).toBe(2026);
	});

	it('has nothing to look back on the rest of the year', () => {
		expect(reviewYear('2026-11-30')).toBeNull();
		expect(reviewYear('2027-02-01')).toBeNull();
	});
});

describe('yearTitle', () => {
	it('follows the little friend you picked', () => {
		expect(yearTitle(2026, 'bunny')).toBe('Your 2026 in Bunny Stretches');
		expect(yearTitle(2026, 'kitty')).toBe('Your 2026 in Kitty Stretches');
	});
});

describe('yearFlavour', () => {
	it('is the line under the title', () => {
		expect(yearFlavour('bunny')).toBe('in Bunny Stretches');
		expect(yearFlavour('kitty')).toBe('in Kitty Stretches');
	});
});

describe('yearToOffer', () => {
	const log = [session('2026-03-02', 'morning')];

	it('offers the year in December and January, when it has a finished session', () => {
		expect(yearToOffer('2026-12-10', log)).toBe(2026);
		expect(yearToOffer('2027-01-05', log)).toBe(2026);
	});

	it('offers nothing in the other months, for an empty year, or when everything was skipped', () => {
		expect(yearToOffer('2026-06-10', log)).toBeNull();
		expect(yearToOffer('2026-12-10', [])).toBeNull();
		expect(yearToOffer('2026-12-10', [{ ...at(log, 0), skipped: true }])).toBeNull();
	});
});

describe('yearInReview', () => {
	it('is nothing without a session in the year', () => {
		expect(yearInReview(settings, [], 2026, '2026-12-20')).toBeNull();
		expect(
			yearInReview(settings, [session('2025-12-20', 'morning')], 2026, '2026-12-20')
		).toBeNull();
	});

	it('adds up the sessions and the time, and leaves skipped ones out', () => {
		const skipped = { ...session('2026-03-03', 'morning'), skipped: true };
		const log = [
			skipped,
			session('2026-03-02', 'morning', ['A', 'B']),
			session('2026-02-01', 'evening')
		];
		const r = yearInReview(settings, log, 2026, '2026-12-20');
		expect(r).toMatchObject({ sessions: 2, seconds: 1800 });
	});

	it('names the busiest month by the time spent, only when there is more than one month', () => {
		const one = [session('2026-03-02', 'morning'), session('2026-03-03', 'morning')];
		expect(yearInReview(settings, one, 2026, '2026-12-20')).toMatchObject({ busiestMonth: null });
		// March has two short sessions, April one that is longer than both together
		const long = session('2026-04-03', 'evening');
		at(long.steps, 0).actualSeconds = 3000;
		const log = [long, session('2026-03-03', 'morning'), session('2026-03-02', 'morning')];
		const r = yearInReview(settings, log, 2026, '2026-12-20');
		expect(r?.busiestMonth).toEqual({ month: 3, seconds: 3000 });
		expect(r?.monthSeconds).toEqual([0, 0, 1200, 3000, 0, 0, 0, 0, 0, 0, 0, 0]);
	});

	it('finds the earliest start and the latest finish, past midnight too', () => {
		const timed = (date: string, from: [number, number], to: [number, number], later = 0) => {
			const [y, m, d] = date.split('-').map(Number);
			return {
				...session(date, 'morning'),
				startedAt: new Date(y ?? 0, (m ?? 1) - 1, d, ...from).getTime(),
				finishedAt: new Date(y ?? 0, (m ?? 1) - 1, (d ?? 1) + later, ...to).getTime()
			};
		};
		const log = [
			timed('2026-05-03', [20, 30], [0, 40], 1),
			timed('2026-05-02', [6, 15], [7, 0]),
			timed('2026-05-01', [9, 0], [10, 0])
		];
		const r = yearInReview(settings, log, 2026, '2026-12-20');
		expect(r?.earliest).toMatchObject({ date: '2026-05-02' });
		expect(r?.latest).toMatchObject({ date: '2026-05-03' });
		expect(r?.earliest?.time).toMatch(/6:15|06:15/);
		expect(r?.latest?.time).toMatch(/12:40|00:40/);
	});

	it('has no earliest or latest with fewer than three timed sessions', () => {
		const r = yearInReview(settings, [session('2026-05-01', 'morning')], 2026, '2026-12-20');
		expect(r).toMatchObject({ earliest: null, latest: null });
	});

	it('finds the dilators stepped up to this year, not the first ones and not the ones from before', () => {
		const log = [
			session('2026-06-01', 'morning', ['Small', 'Medium', 'Large']),
			session('2026-05-01', 'morning', ['Small', 'Medium']),
			session('2026-04-01', 'morning', ['Small']),
			session('2025-12-01', 'morning', ['Small', 'Tiny'])
		];
		const r = yearInReview(settings, log, 2026, '2026-12-20');
		expect(r?.steppedUp.map((d) => [d.label, d.date])).toEqual([
			['Medium', '2026-05-01'],
			['Large', '2026-06-01']
		]);
	});

	it('ranks the dilators by the time spent, the most first', () => {
		const log = [
			session('2026-05-01', 'morning', ['Small', 'Big']),
			session('2026-04-01', 'morning', ['Big'])
		];
		at(at(log, 0).steps, 1).actualSeconds = 1200;
		expect(
			yearInReview(settings, log, 2026, '2026-12-20')?.topDilators.map((d) => [d.label, d.seconds])
		).toEqual([
			['Big', 1800],
			['Small', 600]
		]);
	});

	it('ranks at most five', () => {
		const labels = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
		const r = yearInReview(
			settings,
			[session('2026-05-01', 'morning', labels)],
			2026,
			'2026-12-20'
		);
		expect(r?.topDilators).toHaveLength(5);
	});

	it('notices that swapping got quicker, but only when it clearly did', () => {
		const days = Array.from({ length: 12 }, (_, i) => `2026-03-${String(i + 1).padStart(2, '0')}`);
		const swaps = (slow: number, fast: number) =>
			days
				.map((d, i) => session(d, 'morning', ['A', 'B'], { switchSeconds: i < 6 ? slow : fast }))
				.reverse();
		expect(yearInReview(settings, swaps(60, 20), 2026, '2026-12-20')?.swaps).toEqual({
			first: 60,
			last: 20
		});
		expect(yearInReview(settings, swaps(60, 55), 2026, '2026-12-20')?.swaps).toBeNull();
		expect(yearInReview(settings, swaps(20, 60), 2026, '2026-12-20')?.swaps).toBeNull();
	});
});
