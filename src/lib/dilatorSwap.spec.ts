import { describe, expect, it } from 'vitest';
import { WIH_PHASES } from './defaults';
import { SOUL_SOURCE, placeBySize } from './dilatorSets';
import { WIH_DILATORS } from './dilators';
import { addDilator, dilatorsUsed, matchBySize, swapDilators } from './dilatorSwap';
import type { Dilator, Phase } from './types';

const phase = (
	id: string,
	steps: [string, number][],
	fromDay = 1,
	toDay: number | null = null
): Phase => ({
	id,
	label: id,
	fromDay,
	toDay,
	slots: ['morning', 'evening'],
	steps: steps.map(([dilatorId, minutes]) => ({ dilatorId, minutes }))
});
const all = () => true;
const phaseById = (phases: Phase[], id: string) => {
	const found = phases.find((p) => p.id === id);
	if (!found) throw new Error(`no phase ${id}`);
	return found;
};
const minutesOf = (p: Phase) => p.steps.reduce((sum, s) => sum + s.minutes, 0);
const mid: Dilator = { id: 'mid', name: 'Mine 28', color: '#fff', diameterMm: 28 };
const dilators = placeBySize(WIH_DILATORS, mid);

describe('which dilators a schedule uses', () => {
	it('counts the phases each one is in, only among the ones that count', () => {
		const phases = [
			phase('a', [
				['d1', 5],
				['d2', 5]
			]),
			phase('b', [['d2', 5]], 8),
			phase('c', [['d3', 5]], 20)
		];
		expect([...dilatorsUsed(phases, all)]).toEqual([
			['d1', 1],
			['d2', 2],
			['d3', 1]
		]);
		expect([...dilatorsUsed(phases, (p) => p.fromDay >= 8)]).toEqual([
			['d2', 1],
			['d3', 1]
		]);
	});

	it('counts a dilator once for a phase even when two steps use it', () => {
		expect(
			dilatorsUsed(
				[
					phase('a', [
						['d1', 5],
						['d1', 5]
					])
				],
				all
			).get('d1')
		).toBe(1);
	});
});

describe('swapping one dilator for another', () => {
	it('replaces it in every phase that counts, and leaves the minutes and the other dilators alone', () => {
		const phases = [
			phase('a', [
				['d2', 10],
				['d3', 50]
			]),
			phase('b', [['d3', 30]], 8)
		];
		const out = swapDilators(phases, { d3: 'ss-1' }, all);
		expect(out.phases.map((p) => p.steps)).toEqual([
			[
				{ dilatorId: 'd2', minutes: 10 },
				{ dilatorId: 'ss-1', minutes: 50 }
			],
			[{ dilatorId: 'ss-1', minutes: 30 }]
		]);
		expect(out).toMatchObject({ changed: 2, merged: 0 });
	});

	it('leaves the phases that do not count exactly as they were, the very same objects', () => {
		const phases = [phase('past', [['d3', 50]]), phase('now', [['d3', 50]], 8)];
		const out = swapDilators(phases, { d3: 'ss-1' }, (p) => p.id === 'now');
		expect(out.phases[0]).toBe(phases[0]);
		expect(out.changed).toBe(1);
	});

	it('does not touch the phases it was given', () => {
		const phases = [phase('a', [['d3', 50]])];
		swapDilators(phases, { d3: 'ss-1' }, all);
		expect(phases[0]?.steps[0]?.dilatorId).toBe('d3');
	});

	it('makes two steps one when they would be the same dilator, adding their minutes where the first was', () => {
		const phases = [
			phase('a', [
				['d0', 10],
				['d1', 15],
				['d2', 50]
			])
		];
		const out = swapDilators(phases, { d0: 'ss-p1', d1: 'ss-p1' }, all);
		expect(phaseById(out.phases, 'a').steps).toEqual([
			{ dilatorId: 'ss-p1', minutes: 25 },
			{ dilatorId: 'd2', minutes: 50 }
		]);
		expect(out).toMatchObject({ changed: 1, merged: 1 });
		expect(minutesOf(phaseById(out.phases, 'a'))).toBe(75);
	});

	it('makes a step and one that was already that dilator one too', () => {
		const out = swapDilators(
			[
				phase('a', [
					['d1', 10],
					['ss-p1', 5]
				])
			],
			{ d1: 'ss-p1' },
			all
		);
		expect(phaseById(out.phases, 'a').steps).toEqual([{ dilatorId: 'ss-p1', minutes: 15 }]);
		expect(out.merged).toBe(1);
	});

	it('can trade two dilators for each other, because each step is swapped once', () => {
		const out = swapDilators(
			[
				phase('a', [
					['d1', 10],
					['d2', 20]
				])
			],
			{ d1: 'd2', d2: 'd1' },
			all
		);
		expect(phaseById(out.phases, 'a').steps).toEqual([
			{ dilatorId: 'd2', minutes: 10 },
			{ dilatorId: 'd1', minutes: 20 }
		]);
		expect(out.merged).toBe(0);
	});

	it('does nothing for a swap that changes nothing', () => {
		const phases = [phase('a', [['d1', 10]])];
		const out = swapDilators(phases, { d1: 'd1', zz: 'd2' }, all);
		expect(out).toEqual({ phases, changed: 0, merged: 0 });
		expect(out.phases[0]).toBe(phases[0]);
	});

	it('swaps a real schedule: WIH dilator 3 for SS 1 in every phase from week 6 on, and none before', () => {
		const out = swapDilators(WIH_PHASES, { d3: 'ss-1' }, (p) => p.fromDay >= 43);
		expect(phaseById(out.phases, 'wih-week-6').steps.map((s) => s.dilatorId)).toEqual([
			'd0',
			'd1',
			'd2',
			'ss-1'
		]);
		expect(phaseById(out.phases, 'wih-week-5').steps.map((s) => s.dilatorId)).toContain('d3');
		for (const later of out.phases.filter((p) => p.fromDay >= 43))
			expect(later.steps.some((s) => s.dilatorId === 'd3')).toBe(false);
	});
});

describe('matching a set to another by size', () => {
	const name = (id: string) =>
		[...WIH_DILATORS, ...SOUL_SOURCE].find((d) => d.id === id)?.name ?? id;
	const named = (swap: Record<string, string>) =>
		Object.fromEntries(Object.entries(swap).map(([from, to]) => [name(from), name(to)]));

	it('finds the closest Soul Source dilator for each WIH one, with none used twice', () => {
		expect(named(matchBySize(WIH_DILATORS, SOUL_SOURCE))).toEqual({
			'Dilator 1': 'SS P1', // 23 -> 22
			'Dilator 2': 'SS P2', // 26 -> 25
			'Dilator 3': 'SS 1', // 29 -> 29
			'Dilator 4': 'SS 2', // 32 -> 32
			'Dilator 5': 'SS 3' // 36 -> 35
			// Dilator 0 (20 mm) has nothing within 4 mm that is not already taken: it stays
		});
	});

	it('goes the other way too', () => {
		expect(named(matchBySize(SOUL_SOURCE, WIH_DILATORS))).toEqual({
			'SS P1': 'Dilator 1', // 22 -> 23
			'SS P2': 'Dilator 2', // 25 -> 26
			'SS 1': 'Dilator 3',
			'SS 2': 'Dilator 4',
			'SS 3': 'Dilator 5' // 35 -> 36; SS 4 (38) is left, Dilator 5 is taken
		});
	});

	it('decides the closest pairs first, so a perfect match is never given away', () => {
		const used: Dilator[] = [
			{ id: 'a', name: 'A', color: '', diameterMm: 24 },
			{ id: 'b', name: 'B', color: '', diameterMm: 26 }
		];
		const target: Dilator[] = [{ id: 't', name: 'T', color: '', diameterMm: 26 }];
		expect(matchBySize(used, target)).toEqual({ b: 't' });
	});

	it('leaves out dilators with no size, anything too far away, and one that is already in the target set', () => {
		const used: Dilator[] = [
			{ id: 'none', name: 'No size', color: '' },
			{ id: 'far', name: 'Far', color: '', diameterMm: 50 },
			{ id: 'ss-1', name: 'SS 1', color: '', diameterMm: 29 }
		];
		expect(matchBySize(used, SOUL_SOURCE)).toEqual({});
	});

	it('gives nothing for an empty target', () => {
		expect(matchBySize(WIH_DILATORS, [])).toEqual({});
	});
});

describe('adding a dilator in between', () => {
	const week6 = () => phaseById(WIH_PHASES, 'wih-week-6');

	it('puts a 28 mm dilator between the 26 and the 29, and takes its time from the 29 so the session stays as long', () => {
		const out = addDilator([week6()], dilators, 'mid', { minutes: 5, keepLength: true }, all);
		const added = phaseById(out.phases, 'wih-week-6');
		expect(added.steps.map((s) => [s.dilatorId, s.minutes])).toEqual([
			['d0', 5],
			['d1', 10],
			['d2', 10],
			['mid', 5],
			['d3', 45]
		]);
		expect(minutesOf(added)).toBe(minutesOf(week6()));
		expect(out).toMatchObject({ added: 1, skipped: 0 });
	});

	it('adds it on top when the session may get longer', () => {
		const out = addDilator([week6()], dilators, 'mid', { minutes: 8, keepLength: false }, all);
		const added = phaseById(out.phases, 'wih-week-6');
		expect(added.steps.find((s) => s.dilatorId === 'd3')?.minutes).toBe(50);
		expect(minutesOf(added)).toBe(minutesOf(week6()) + 8);
	});

	it('only goes into phases that have a smaller and a bigger dilator', () => {
		const out = addDilator(WIH_PHASES, dilators, 'mid', { minutes: 5, keepLength: true }, all);
		const gets = out.phases
			.filter((p) => p.steps.some((s) => s.dilatorId === 'mid'))
			.map((p) => p.id);
		// week 2 and 3 have nothing bigger than 26; year 2 and later have nothing smaller than 29
		expect(gets).toContain('wih-week-6');
		expect(gets).toContain('wih-week-11-52');
		expect(gets).not.toContain('wih-week-2');
		expect(gets).not.toContain('wih-week-3');
		expect(gets).not.toContain('wih-year-2');
		expect(gets).not.toContain('wih-week-1-day-1');
	});

	it('only goes into the phases that count', () => {
		const out = addDilator(
			WIH_PHASES,
			dilators,
			'mid',
			{ minutes: 5, keepLength: true },
			(p) => p.fromDay >= 100
		);
		for (const earlier of out.phases.filter((p) => p.fromDay < 100))
			expect(earlier.steps.some((s) => s.dilatorId === 'mid')).toBe(false);
	});

	it('is not added twice to a phase that has it already', () => {
		const once = addDilator([week6()], dilators, 'mid', { minutes: 5, keepLength: true }, all);
		const twice = addDilator(once.phases, dilators, 'mid', { minutes: 5, keepLength: true }, all);
		expect(twice.added).toBe(0);
		expect(twice.phases[0]).toBe(once.phases[0]);
	});

	it('does not take more than the next dilator can spare, and skips a phase where it has nothing to give', () => {
		const tight = phase('tight', [
			['d2', 10],
			['d3', 3]
		]);
		const took = addDilator([tight], dilators, 'mid', { minutes: 5, keepLength: true }, all);
		expect(phaseById(took.phases, 'tight').steps.map((s) => s.minutes)).toEqual([10, 2, 1]);
		const none = phase('none', [
			['d2', 10],
			['d3', 1]
		]);
		const skipped = addDilator([none], dilators, 'mid', { minutes: 5, keepLength: true }, all);
		expect(skipped).toMatchObject({ added: 0, skipped: 1 });
		expect(skipped.phases[0]).toBe(none);
	});

	it('goes by where it is in the list, not by its size, so a tapered one can be put anywhere', () => {
		const wide: Dilator = { id: 'wide', name: 'Wide', color: '', diameterMm: 40 };
		const list = [...WIH_DILATORS.slice(0, 3), wide, ...WIH_DILATORS.slice(3)];
		const out = addDilator([week6()], list, 'wide', { minutes: 5, keepLength: true }, all);
		expect(phaseById(out.phases, 'wih-week-6').steps.map((s) => s.dilatorId)).toEqual([
			'd0',
			'd1',
			'd2',
			'wide',
			'd3'
		]);
	});

	it('works for a dilator with no size, and ignores a dilator that is not in the list', () => {
		const unsized: Dilator = { id: 'x', name: 'X', color: '' };
		const list = [...WIH_DILATORS.slice(0, 3), unsized, ...WIH_DILATORS.slice(3)];
		expect(addDilator([week6()], list, 'x', { minutes: 5, keepLength: true }, all).added).toBe(1);
		const stray = phase('stray', [
			['gone', 5],
			['d2', 10],
			['d3', 20]
		]);
		const out = addDilator([stray], dilators, 'mid', { minutes: 5, keepLength: true }, all);
		expect(phaseById(out.phases, 'stray').steps.map((s) => s.dilatorId)).toEqual([
			'gone',
			'd2',
			'mid',
			'd3'
		]);
		expect(
			addDilator([week6()], dilators, 'nope', { minutes: 5, keepLength: true }, all).added
		).toBe(0);
	});

	it('does not touch the phases it was given', () => {
		const before = week6();
		addDilator([before], dilators, 'mid', { minutes: 5, keepLength: true }, all);
		expect(before.steps).toHaveLength(4);
		expect(before.steps.find((s) => s.dilatorId === 'd3')?.minutes).toBe(50);
	});
});
