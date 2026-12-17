import { describe, expect, it } from 'vitest';
import {
	B_ARM,
	DILATOR_SETS,
	SOUL_SOURCE,
	missingFrom,
	removeSet,
	setInList,
	setOf,
	placeBySize,
	withSet
} from './dilatorSets';
import { wihDilators } from './dilators';
import type { Dilator } from './types';

const set = (id: string) => {
	const found = DILATOR_SETS.find((s) => s.id === id);
	if (!found) throw new Error(`no set ${id}`);
	return found;
};
const d = (id: string, name: string, diameterMm?: number): Dilator => ({
	id,
	name,
	color: '#fff',
	...(diameterMm === undefined ? {} : { diameterMm })
});

describe('the Soul Source set', () => {
	it('has P1, P2 and 1 to 4, at the sizes the maker gives', () => {
		expect(SOUL_SOURCE.map((x) => [x.name, x.diameterMm])).toEqual([
			['SS P1', 22],
			['SS P2', 25],
			['SS 1', 29],
			['SS 2', 32],
			['SS 3', 35],
			['SS 4', 38]
		]);
	});

	it('does not share an id or a name with another set', () => {
		const all = DILATOR_SETS.flatMap((s) => s.dilators);
		expect(new Set(all.map((x) => x.id)).size).toBe(all.length);
		expect(new Set(all.map((x) => x.name.toLowerCase())).size).toBe(all.length);
	});

	it('has a colour for each, all different', () => {
		expect(new Set(SOUL_SOURCE.map((x) => x.color)).size).toBe(SOUL_SOURCE.length);
	});
});

describe('placing a dilator by size', () => {
	const ids = (list: Dilator[]) => list.map((e) => e.id);

	it('puts it before the first bigger one, and gives a new list', () => {
		const list = [d('a', 'A', 20), d('b', 'B', 30)];
		expect(ids(placeBySize(list, d('m', 'M', 25)))).toEqual(['a', 'm', 'b']);
		expect(ids(list)).toEqual(['a', 'b']);
	});

	it('puts a 28 mm dilator between the 26 and the 29', () => {
		const out = placeBySize(wihDilators(), d('mine', 'Mine', 28));
		expect(out.map((e) => e.diameterMm)).toEqual([20, 23, 26, 28, 29, 32, 36]);
	});

	it('goes before one of the same size, because a tapered dilator counts as the smaller', () => {
		const out = withSet(wihDilators(), set('soul-source'));
		expect(out.map((e) => e.name)).toEqual([
			'Dilator 0',
			'SS P1',
			'Dilator 1',
			'SS P2',
			'Dilator 2',
			'SS 1',
			'Dilator 3',
			'SS 2',
			'Dilator 4',
			'SS 3',
			'Dilator 5',
			'SS 4'
		]);
	});

	it('puts it last when nothing is bigger, or when it has no size', () => {
		const list = [d('a', 'A', 20), d('b', 'B', 30)];
		expect(ids(placeBySize(list, d('m', 'M', 40)))).toEqual(['a', 'b', 'm']);
		expect(ids(placeBySize(list, d('m', 'M')))).toEqual(['a', 'b', 'm']);
	});

	it('never moves what is there, and ones with no size are not counted as bigger', () => {
		const list = [d('a', 'A', 20), d('none', 'None'), d('b', 'B', 30), d('c', 'C', 10)];
		expect(ids(placeBySize(list, d('m', 'M', 25)))).toEqual(['a', 'none', 'm', 'b', 'c']);
		expect(ids(list)).toEqual(['a', 'none', 'b', 'c']);
	});
});

describe('adding a set', () => {
	it('puts its dilators among the others by size, and changes none of the others', () => {
		const out = withSet(wihDilators(), set('soul-source'));
		expect(out.map((e) => e.diameterMm)).toEqual([20, 22, 23, 25, 26, 29, 29, 32, 32, 35, 36, 38]);
		expect(out.filter((e) => e.id.startsWith('d'))).toEqual(wihDilators());
	});

	it('keeps the order you gave the list, and puts the new ones in around it', () => {
		const yours = [...wihDilators()].reverse();
		const out = withSet(yours, set('soul-source'));
		expect(out.filter((e) => e.id.startsWith('d'))).toEqual(yours);
	});

	it('adds only what is missing, so doing it twice changes nothing', () => {
		const once = withSet(wihDilators(), set('soul-source'));
		expect(withSet(once, set('soul-source'))).toEqual(once);
		expect(missingFrom(once, set('soul-source'))).toEqual([]);
	});

	it('does not add a dilator you typed in yourself under the same name, and keeps yours as it was', () => {
		const mine = d('my-ss1', 'ss 1', 28);
		const out = withSet([mine], set('soul-source'));
		expect(out.filter((e) => e.name.toLowerCase() === 'ss 1')).toEqual([mine]);
		expect(out).toHaveLength(6);
	});

	it('does not change the list it was given', () => {
		const list = wihDilators();
		withSet(list, set('soul-source'));
		expect(list).toHaveLength(6);
	});

	it('gives its own copy of each dilator, so editing yours never edits the set', () => {
		const out = withSet([], set('soul-source'));
		const first = out[0];
		if (!first) throw new Error('empty');
		first.name = 'Changed';
		expect(SOUL_SOURCE[0]?.name).toBe('SS P1');
	});
});

describe('which set a dilator came from', () => {
	it('names the set by id, even when the dilator has been renamed', () => {
		expect(setOf(d('ss-2', 'My favourite', 32))?.label).toBe('Soul Source');
		expect(setOf(d('d4', 'Four', 32))?.label).toBe('WIH');
	});

	it('gives nothing for a dilator of your own', () => {
		expect(setOf(d('d-1a2b3c4d', 'Mine', 28))).toBeUndefined();
	});
});

describe('finding a set in your list', () => {
	it("gives the list's own dilators, by id or by the name you typed", () => {
		const mine = d('my-ss1', 'SS 1', 28);
		const list = withSet([mine], set('soul-source'));
		const found = setInList(list, set('soul-source'));
		expect(found.map((e) => e.name)).toEqual(['SS P1', 'SS P2', 'SS 1', 'SS 2', 'SS 3', 'SS 4']);
		expect(found.find((e) => e.name === 'SS 1')).toBe(mine);
	});

	it('leaves out what is not in the list', () => {
		expect(setInList(wihDilators(), set('soul-source'))).toEqual([]);
	});
});

describe('the B-Arm set', () => {
	it('has 0 to 5, at the sizes in the chart', () => {
		expect(B_ARM.map((x) => [x.name, x.diameterMm])).toEqual([
			['B-Arm 0', 17],
			['B-Arm 1', 21],
			['B-Arm 2', 25],
			['B-Arm 3', 29],
			['B-Arm 4', 33],
			['B-Arm 5', 37]
		]);
	});

	it('is one of the sets you can add, with a different colour for each dilator', () => {
		expect(set('b-arm').dilators).toBe(B_ARM);
		expect(new Set(B_ARM.map((x) => x.color)).size).toBe(B_ARM.length);
	});
});

describe('removing a set', () => {
	const ss = () => withSet(wihDilators(), set('soul-source'));
	const idsOf = (list: Dilator[]) => list.map((x) => x.id);

	it('takes out all of the set when no phase uses it, and leaves the others as they were', () => {
		const out = removeSet(ss(), set('soul-source'), new Set(['d1']));
		expect(out.dilators).toEqual(wihDilators());
		expect(idsOf(out.removed)).toEqual(['ss-p1', 'ss-p2', 'ss-1', 'ss-2', 'ss-3', 'ss-4']);
		expect(out.kept).toEqual([]);
	});

	it('keeps the ones a phase uses, and says which', () => {
		const out = removeSet(ss(), set('soul-source'), new Set(['ss-1', 'd1']));
		expect(idsOf(out.kept)).toEqual(['ss-1']);
		expect(idsOf(out.removed)).toEqual(['ss-p1', 'ss-p2', 'ss-2', 'ss-3', 'ss-4']);
		expect(out.dilators.some((x) => x.id === 'ss-1')).toBe(true);
		expect(out.dilators).toHaveLength(7);
	});

	it('leaves the order you put the rest in, and the list it was given', () => {
		const list = ss().reverse();
		const out = removeSet(list, set('soul-source'), new Set());
		expect(idsOf(out.dilators)).toEqual(idsOf(wihDilators().reverse()));
		expect(list).toHaveLength(12);
	});

	it('never takes one you typed in yourself, even with the name of one in the set', () => {
		const mine = d('my-ss1', 'SS 1', 28);
		const out = removeSet([mine, ...wihDilators()], set('soul-source'), new Set());
		expect(out.dilators).toContain(mine);
		expect(out.removed).toEqual([]);
	});

	it('does nothing when none of the set is in the list', () => {
		const out = removeSet(wihDilators(), set('soul-source'), new Set());
		expect(out).toEqual({ dilators: wihDilators(), removed: [], kept: [] });
	});
});
