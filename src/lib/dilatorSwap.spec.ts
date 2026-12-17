import { describe, expect, it } from 'vitest';
import { WIH_PHASES } from './defaults';
import { SOUL_SOURCE } from './dilatorSets';
import { WIH_DILATORS } from './dilators';
import { addNextTo, dilatorsUsed, matchBySize, swapDilators } from './dilatorSwap';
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

describe('adding a dilator next to another', () => {
	const week6 = () => phaseById(WIH_PHASES, 'wih-week-6');
	const keep = { minutes: 5, keepLength: true };
	const ids = (p: Phase) => p.steps.map((s) => s.dilatorId);

	it('puts SS 1 before Dilator 3 and takes its time from Dilator 3, so the session stays as long', () => {
		const out = addNextTo([week6()], 'ss-1', 'd3', 'before', keep, all);
		const added = phaseById(out.phases, 'wih-week-6');
		expect(added.steps.map((s) => [s.dilatorId, s.minutes])).toEqual([
			['d0', 5],
			['d1', 10],
			['d2', 10],
			['ss-1', 5],
			['d3', 45]
		]);
		expect(minutesOf(added)).toBe(minutesOf(week6()));
		expect(out).toMatchObject({ added: 1, skipped: 0 });
	});

	it('puts SS 4 after Dilator 5, at the very end, which nothing "in between" could do', () => {
		const phases = [
			phase('long', [
				['d4', 20],
				['d5', 55]
			])
		];
		const out = addNextTo(phases, 'ss-4', 'd5', 'after', keep, all);
		expect(phaseById(out.phases, 'long').steps.map((s) => [s.dilatorId, s.minutes])).toEqual([
			['d4', 20],
			['d5', 50],
			['ss-4', 5]
		]);
	});

	it('can go in at the very start', () => {
		const out = addNextTo([week6()], 'ss-p1', 'd0', 'before', keep, all);
		expect(ids(phaseById(out.phases, 'wih-week-6'))).toEqual(['ss-p1', 'd0', 'd1', 'd2', 'd3']);
	});

	it('adds on top when the session may get longer', () => {
		const out = addNextTo(
			[week6()],
			'ss-1',
			'd3',
			'before',
			{ minutes: 8, keepLength: false },
			all
		);
		const added = phaseById(out.phases, 'wih-week-6');
		expect(added.steps.find((s) => s.dilatorId === 'd3')?.minutes).toBe(50);
		expect(minutesOf(added)).toBe(minutesOf(week6()) + 8);
	});

	it('only goes into phases that use the dilator it goes next to', () => {
		const out = addNextTo(WIH_PHASES, 'ss-1', 'd3', 'before', keep, all);
		for (const p of out.phases) {
			const uses = WIH_PHASES.find((o) => o.id === p.id)?.steps.some((s) => s.dilatorId === 'd3');
			expect(p.steps.some((s) => s.dilatorId === 'ss-1')).toBe(uses ?? false);
		}
		expect(out.added).toBeGreaterThan(0);
	});

	it('only goes into the phases that count', () => {
		const out = addNextTo(WIH_PHASES, 'ss-1', 'd3', 'before', keep, (p) => p.fromDay >= 100);
		for (const earlier of out.phases.filter((p) => p.fromDay < 100))
			expect(earlier.steps.some((s) => s.dilatorId === 'ss-1')).toBe(false);
	});

	it('is not added twice to a phase that has it already', () => {
		const once = addNextTo([week6()], 'ss-1', 'd3', 'before', keep, all);
		const twice = addNextTo(once.phases, 'ss-1', 'd3', 'before', keep, all);
		expect(twice.added).toBe(0);
		expect(twice.phases[0]).toBe(once.phases[0]);
	});

	it('does not take more than the dilator next to it can spare, and skips a phase where it has nothing to give', () => {
		const tight = phase('tight', [
			['d2', 10],
			['d3', 3]
		]);
		const took = addNextTo([tight], 'ss-1', 'd3', 'before', keep, all);
		expect(phaseById(took.phases, 'tight').steps.map((s) => s.minutes)).toEqual([10, 2, 1]);
		const none = phase('none', [
			['d2', 10],
			['d3', 1]
		]);
		const skipped = addNextTo([none], 'ss-1', 'd3', 'before', keep, all);
		expect(skipped).toMatchObject({ added: 0, skipped: 1 });
		expect(skipped.phases[0]).toBe(none);
	});

	it('does nothing next to itself, or next to a dilator no phase uses', () => {
		expect(addNextTo([week6()], 'd3', 'd3', 'after', keep, all).added).toBe(0);
		expect(addNextTo([week6()], 'ss-1', 'd5', 'after', keep, all).added).toBe(0);
	});

	it('does not touch the phases it was given', () => {
		const before = week6();
		addNextTo([before], 'ss-1', 'd3', 'before', keep, all);
		expect(before.steps).toHaveLength(4);
		expect(before.steps.find((s) => s.dilatorId === 'd3')?.minutes).toBe(50);
	});
});
