import { removeSet, type DilatorSet } from './dilatorSets';
import { dilatorsUsed, swapDilators, type Swap } from './dilatorSwap';
import type { Dilator, Phase } from './types';

/**
 * What to put in the place of dilators that are in the way of removing a set: for each, the nearest size among the
 * dilators that are staying. Two can share one, because it is better for a small dilator to join the next one up
 * than to jump to something much bigger just because the closer ones are taken (the minutes are added together). One
 * with no size, or with nothing to go to, is left out, and stays.
 */
export function suggestSwap(stuck: readonly Dilator[], staying: readonly Dilator[]): Swap {
	const sized = staying.flatMap((d) =>
		d.diameterMm === undefined ? [] : [{ id: d.id, size: d.diameterMm }]
	);
	const swap: Swap = {};
	for (const from of stuck) {
		const size = from.diameterMm;
		if (size === undefined) continue;
		const nearest = sized.reduce<(typeof sized)[number] | undefined>(
			(best, d) => (best && Math.abs(best.size - size) <= Math.abs(d.size - size) ? best : d),
			undefined
		);
		if (nearest) swap[from.id] = nearest.id;
	}
	return swap;
}

export interface SetRemoval {
	phases: Phase[];
	dilators: Dilator[];
	removed: Dilator[];
	/** Still used by a phase that was not swapped, so they could not go. */
	kept: Dilator[];
	/** Phases that now use different dilators, and how many of them had two become one. */
	changed: number;
	merged: number;
}

/** Swaps the dilators in the way (in the phases that `include` says), then takes out all of the set that is left unused. */
export function removeSetWithSwap(
	phases: Phase[],
	dilators: readonly Dilator[],
	set: DilatorSet,
	swap: Swap,
	include: (phase: Phase) => boolean
): SetRemoval {
	const swapped = swapDilators(phases, swap, include);
	const used = new Set(dilatorsUsed(swapped.phases, () => true).keys());
	const result = removeSet(dilators, set, used);
	return {
		phases: swapped.phases,
		dilators: result.dilators,
		removed: result.removed,
		kept: result.kept,
		changed: swapped.changed,
		merged: swapped.merged
	};
}
