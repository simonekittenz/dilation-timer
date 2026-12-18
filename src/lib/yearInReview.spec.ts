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

	it('names the busiest month and the favourite part of the day only when there is something to compare', () => {
		const one = [session('2026-03-02', 'morning'), session('2026-03-03', 'morning')];
		expect(yearInReview(settings, one, 2026, '2026-12-20')).toMatchObject({
			busiestMonth: null,
			favouritePart: null
		});
		const log = [
			session('2026-04-03', 'evening'),
			session('2026-03-03', 'morning'),
			session('2026-03-02', 'morning')
		];
		const r = yearInReview(settings, log, 2026, '2026-12-20');
		expect(r?.busiestMonth).toEqual({ month: 2, sessions: 2 });
		expect(r?.favouritePart).toEqual({ label: 'Morning', sessions: 2 });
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

	it('says which dilator you spent the most time with', () => {
		const log = [
			session('2026-05-01', 'morning', ['Small', 'Big']),
			session('2026-04-01', 'morning', ['Big'])
		];
		at(at(log, 0).steps, 1).actualSeconds = 1200;
		expect(yearInReview(settings, log, 2026, '2026-12-20')?.mostTime).toMatchObject({
			label: 'Big',
			seconds: 1800
		});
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
