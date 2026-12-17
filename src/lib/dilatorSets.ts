import { WIH_DILATORS } from './dilators';
import type { Dilator } from './types';

/**
 * Sets of dilators that are sold together. A set is only a shortcut for typing in its dilators (name, size and a
 * colour each); once they are in your list they are yours, and a schedule can mix dilators from several sets.
 */
export interface DilatorSet {
	id: string;
	label: string;
	/** What is in it, in a few words. */
	blurb: string;
	dilators: Dilator[];
}

/**
 * Soul Source: P1 and P2, then 1 to 4. Named "SS ..." so they are told apart from the same numbers in another set.
 * The colours are the ones the dilators come in (P1 and 1 are lavender, P2 and 4 orange, 2 blue, 3 green), in two
 * shades where a colour comes twice.
 */
export const SOUL_SOURCE: Dilator[] = [
	{ id: 'ss-p1', name: 'SS P1', color: '#c3a8f0', diameterMm: 22 },
	{ id: 'ss-p2', name: 'SS P2', color: '#ffb870', diameterMm: 25 },
	{ id: 'ss-1', name: 'SS 1', color: '#9b7fe0', diameterMm: 29 },
	{ id: 'ss-2', name: 'SS 2', color: '#6fb3f2', diameterMm: 32 },
	{ id: 'ss-3', name: 'SS 3', color: '#7ccf8a', diameterMm: 35 },
	{ id: 'ss-4', name: 'SS 4', color: '#f08a2c', diameterMm: 38 }
];

/** B-Arm: 0 to 5. They are all orange, so here they go from light to dark with the size to tell them apart. */
export const B_ARM: Dilator[] = [
	{ id: 'barm-0', name: 'B-Arm 0', color: '#ffe0c2', diameterMm: 17 },
	{ id: 'barm-1', name: 'B-Arm 1', color: '#ffcb9a', diameterMm: 21 },
	{ id: 'barm-2', name: 'B-Arm 2', color: '#ffb36e', diameterMm: 25 },
	{ id: 'barm-3', name: 'B-Arm 3', color: '#f99a47', diameterMm: 29 },
	{ id: 'barm-4', name: 'B-Arm 4', color: '#e77d28', diameterMm: 33 },
	{ id: 'barm-5', name: 'B-Arm 5', color: '#c75f12', diameterMm: 37 }
];

export const DILATOR_SETS: readonly DilatorSet[] = [
	{ id: 'wih', label: 'WIH', blurb: 'Dilators 0 to 5, 20 to 36 mm', dilators: WIH_DILATORS },
	{
		id: 'soul-source',
		label: 'Soul Source',
		blurb: 'P1, P2 and 1 to 4, 22 to 38 mm',
		dilators: SOUL_SOURCE
	},
	{ id: 'b-arm', label: 'B-Arm', blurb: '0 to 5, 17 to 37 mm', dilators: B_ARM }
];

/**
 * The list with `dilator` put in before the first one that is as big or bigger, or last when none is (or it has no size).
 * Of two the same size it goes first: a tapered dilator is measured at its widest, so it counts as the smaller one.
 * It is only a first guess: nothing already in the list moves, and the person can move it wherever they like.
 */
export function placeBySize(dilators: readonly Dilator[], dilator: Dilator): Dilator[] {
	const size = dilator.diameterMm;
	const at =
		size === undefined ? -1 : dilators.findIndex((d) => (d.diameterMm ?? -Infinity) >= size);
	const out = [...dilators];
	out.splice(at === -1 ? out.length : at, 0, dilator);
	return out;
}

const sameName = (a: Dilator, b: Dilator) =>
	a.name.trim().toLowerCase() === b.name.trim().toLowerCase();

/** The dilators of a set that are not in the list yet: not by id, and not by name (someone may have typed it in). */
export function missingFrom(dilators: readonly Dilator[], set: DilatorSet): Dilator[] {
	return set.dilators.filter(
		(d) => !dilators.some((have) => have.id === d.id || sameName(have, d))
	);
}

/** The set a dilator came from, if it is one of a set's own (found by id, as names can be changed). */
export function setOf(dilator: Dilator): DilatorSet | undefined {
	return DILATOR_SETS.find((s) => s.dilators.some((d) => d.id === dilator.id));
}

/** The set's dilators as they are in your list (found by id, or by name for one you typed in yourself). */
export function setInList(dilators: readonly Dilator[], set: DilatorSet): Dilator[] {
	return set.dilators.flatMap((d) => {
		const have = dilators.find((x) => x.id === d.id || sameName(x, d));
		return have ? [have] : [];
	});
}

/** The list with some of the set's dilators put in (the ones of `ids` that are missing), each by size among the others. */
export function withPicked(
	dilators: readonly Dilator[],
	set: DilatorSet,
	ids: readonly string[]
): Dilator[] {
	const picked = missingFrom(dilators, set).filter((d) => ids.includes(d.id));
	return structuredClone(picked).reduce(placeBySize, [...dilators]);
}

/** The list with all of the set's missing dilators in, each by size among the others. Nothing already there is changed or moved. */
export function withSet(dilators: readonly Dilator[], set: DilatorSet): Dilator[] {
	return withPicked(
		dilators,
		set,
		set.dilators.map((d) => d.id)
	);
}

export interface RemoveResult {
	dilators: Dilator[];
	/** Which of the set's dilators went. */
	removed: Dilator[];
	/** Which stayed because a phase uses them. */
	kept: Dilator[];
}

/**
 * The list without the set's dilators that no phase uses (`inUse` is their ids). The ones that are used stay, so no
 * phase is left pointing at a dilator that is gone. Only the set's own dilators go, found by id, so one you typed in
 * yourself under the same name is never removed.
 */
export function removeSet(
	dilators: readonly Dilator[],
	set: DilatorSet,
	inUse: ReadonlySet<string>
): RemoveResult {
	const own = new Set(set.dilators.map((d) => d.id));
	const inSet = dilators.filter((d) => own.has(d.id));
	const kept = inSet.filter((d) => inUse.has(d.id));
	const removed = inSet.filter((d) => !inUse.has(d.id));
	return {
		dilators: dilators.filter((d) => !removed.includes(d)),
		removed,
		kept
	};
}
