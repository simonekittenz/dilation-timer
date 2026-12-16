import { PALETTE, WIH_DILATORS } from './dilators';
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

/** Soul Source: P1 and P2, then 1 to 4. Named "SS ..." so they are told apart from the same numbers in another set. */
export const SOUL_SOURCE: Dilator[] = [
	{ id: 'ss-p1', name: 'SS P1', color: PALETTE[0] ?? '#ff9ccb', diameterMm: 22 },
	{ id: 'ss-p2', name: 'SS P2', color: PALETTE[1] ?? '#7fd6c2', diameterMm: 25 },
	{ id: 'ss-1', name: 'SS 1', color: PALETTE[2] ?? '#8ec5ff', diameterMm: 29 },
	{ id: 'ss-2', name: 'SS 2', color: PALETTE[3] ?? '#ffb870', diameterMm: 32 },
	{ id: 'ss-3', name: 'SS 3', color: PALETTE[4] ?? '#c3e88d', diameterMm: 35 },
	{ id: 'ss-4', name: 'SS 4', color: PALETTE[5] ?? '#d7a8ff', diameterMm: 38 }
];

export const DILATOR_SETS: readonly DilatorSet[] = [
	{ id: 'wih', label: 'WIH', blurb: 'Dilators 0 to 5, 20 to 36 mm', dilators: WIH_DILATORS },
	{
		id: 'soul-source',
		label: 'Soul Source',
		blurb: 'P1, P2 and 1 to 4, 22 to 38 mm',
		dilators: SOUL_SOURCE
	}
];

/** By size, smallest first. Ones without a size go last, and ones of the same size stay as they were. */
export function sortBySize(dilators: readonly Dilator[]): Dilator[] {
	const size = (d: Dilator) => d.diameterMm ?? Number.POSITIVE_INFINITY;
	return [...dilators].sort((a, b) => (size(a) === size(b) ? 0 : size(a) < size(b) ? -1 : 1));
}

const sameName = (a: Dilator, b: Dilator) =>
	a.name.trim().toLowerCase() === b.name.trim().toLowerCase();

/** The dilators of a set that are not in the list yet: not by id, and not by name (someone may have typed it in). */
export function missingFrom(dilators: readonly Dilator[], set: DilatorSet): Dilator[] {
	return set.dilators.filter(
		(d) => !dilators.some((have) => have.id === d.id || sameName(have, d))
	);
}

/** The set's dilators as they are in your list (found by id, or by name for one you typed in yourself). */
export function setInList(dilators: readonly Dilator[], set: DilatorSet): Dilator[] {
	return set.dilators.flatMap((d) => {
		const have = dilators.find((x) => x.id === d.id || sameName(x, d));
		return have ? [have] : [];
	});
}

/** The list with the set's missing dilators in, by size among the others. Nothing already there is changed. */
export function withSet(dilators: readonly Dilator[], set: DilatorSet): Dilator[] {
	return sortBySize([...dilators, ...structuredClone(missingFrom(dilators, set))]);
}
