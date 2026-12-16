import { describe, expect, it } from 'vitest';
import { WIH_PHASES } from './defaults';
import { DILATOR_SETS, withPicked, withSet } from './dilatorSets';
import { wihDilators } from './dilators';
import { dilatorsUsed } from './dilatorSwap';
import { removeSetWithSwap, suggestSwap } from './setRemoval';
import type { Dilator } from './types';

const set = (id: string) => {
	const found = DILATOR_SETS.find((s) => s.id === id);
	if (!found) throw new Error(`no set ${id}`);
	return found;
};
const all = () => true;
const both = () => withSet(wihDilators(), set('soul-source'));
const inUse = (phases: typeof WIH_PHASES) => new Set(dilatorsUsed(phases, all).keys());

describe('adding some of a set', () => {
	it('adds just the ones picked, by size, and ignores one that is already there or not in the set', () => {
		const out = withPicked(wihDilators(), set('soul-source'), ['ss-1', 'ss-4', 'd0', 'nope']);
		expect(out.map((d) => d.name)).toEqual([
			'Dilator 0',
			'Dilator 1',
			'Dilator 2',
			'Dilator 3',
			'SS 1',
			'Dilator 4',
			'Dilator 5',
			'SS 4'
		]);
	});

	it('adds nothing when nothing is picked, and does not change the list it was given', () => {
		const list = wihDilators();
		expect(withPicked(list, set('soul-source'), [])).toEqual(list);
		withPicked(list, set('soul-source'), ['ss-1']);
		expect(list).toHaveLength(6);
	});
});

describe('suggesting what takes the place of dilators in the way', () => {
	it('is the nearest size among the ones staying', () => {
		const swap = suggestSwap(wihDilators().slice(0, 5), set('soul-source').dilators);
		expect(swap).toEqual({ d0: 'ss-p1', d1: 'ss-p1', d2: 'ss-p2', d3: 'ss-1', d4: 'ss-2' });
	});

	it('lets a small dilator join the next one up, rather than jump to a much bigger one that is free', () => {
		const own: Dilator = { id: 'mine', name: 'Mine', color: '', diameterMm: 28 };
		const staying = [...set('soul-source').dilators, own];
		expect(suggestSwap(wihDilators().slice(0, 2), staying)).toEqual({ d0: 'ss-p1', d1: 'ss-p1' });
	});

	it('takes the first of two the same distance away, which is the one earlier in your list', () => {
		const a: Dilator = { id: 'a', name: 'A', color: '', diameterMm: 20 };
		const b: Dilator = { id: 'b', name: 'B', color: '', diameterMm: 24 };
		const stuck: Dilator = { id: 's', name: 'S', color: '', diameterMm: 22 };
		expect(suggestSwap([stuck], [a, b])).toEqual({ s: 'a' });
	});

	it('leaves out what has nothing to go to, or no size to go by', () => {
		const lone: Dilator = { id: 'x', name: 'X', color: '', diameterMm: 30 };
		expect(suggestSwap([lone], [])).toEqual({});
		expect(suggestSwap([lone], [{ id: 'y', name: 'Y', color: '' }])).toEqual({});
		expect(suggestSwap([{ id: 'y', name: 'Y', color: '' }], set('soul-source').dilators)).toEqual(
			{}
		);
	});
});

describe('removing a set that the schedule uses', () => {
	const swap = suggestSwap(wihDilators().slice(0, 5), set('soul-source').dilators);

	it('swaps them first, in every phase, and then they can all go', () => {
		const out = removeSetWithSwap(WIH_PHASES, both(), set('wih'), swap, all);
		expect(out.kept).toEqual([]);
		expect(out.dilators.map((d) => d.name)).toEqual([
			'SS P1',
			'SS P2',
			'SS 1',
			'SS 2',
			'SS 3',
			'SS 4'
		]);
		expect(out.changed).toBeGreaterThan(0);
		const ids = new Set(out.dilators.map((d) => d.id));
		for (const id of inUse(out.phases)) expect(ids).toContain(id);
		expect(out.removed.map((d) => d.id)).toEqual(['d0', 'd1', 'd2', 'd3', 'd4', 'd5']);
	});

	it('leaves the finished days alone when asked, and what they use then stays', () => {
		const out = removeSetWithSwap(WIH_PHASES, both(), set('wih'), swap, (p) => p.fromDay >= 43);
		expect(out.kept.length).toBeGreaterThan(0);
		for (const k of out.kept) expect(inUse(out.phases)).toContain(k.id);
		expect(out.phases[0]).toBe(WIH_PHASES[0]);
	});

	it('counts the phases where two dilators became one', () => {
		const onto = { d0: 'ss-p1', d1: 'ss-p1', d2: 'ss-p2', d3: 'ss-1', d4: 'ss-2' };
		expect(removeSetWithSwap(WIH_PHASES, both(), set('wih'), onto, all).merged).toBeGreaterThan(0);
	});

	it('does not change what it was given', () => {
		const phases = structuredClone(WIH_PHASES);
		const dilators = both();
		removeSetWithSwap(phases, dilators, set('wih'), swap, all);
		expect(phases).toEqual(WIH_PHASES);
		expect(dilators).toHaveLength(12);
	});

	it('removes nothing that nothing was swapped for, and says what stayed', () => {
		const out = removeSetWithSwap(WIH_PHASES, both(), set('wih'), {}, all);
		expect(out.removed.map((d) => d.id)).toEqual(['d5']);
		expect(out.kept).toHaveLength(5);
		expect(out.changed).toBe(0);
	});
});
