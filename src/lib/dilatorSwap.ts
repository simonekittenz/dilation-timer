import type { Dilator, Phase, Step } from './types';

/**
 * Changing which dilators a schedule uses, in every phase at once: swap one for another (or a whole set for
 * another), or add one in between. Both only touch the phases that are `included` (the ones from now on, so the
 * days already done keep the dilators that were used), and both give back new phases and leave the old ones alone.
 */

/** Dilators to swap: for each (by id), the one that takes its place. A dilator that is not in it stays. */
export type Swap = Record<string, string>;

/** How many of the included phases use each dilator, in the order they first come up. */
export function dilatorsUsed(
	phases: Phase[],
	included: (p: Phase) => boolean
): Map<string, number> {
	const used = new Map<string, number>();
	for (const phase of phases) {
		if (!included(phase)) continue;
		for (const id of new Set(phase.steps.map((s) => s.dilatorId)))
			used.set(id, (used.get(id) ?? 0) + 1);
	}
	return used;
}

/** How far apart two sizes can be and still be "the same dilator", in mm. */
export const MATCH_WITHIN_MM = 4;

/**
 * For each dilator in `used`, the dilator of `target` closest to it in size, each one used at most once (so two
 * dilators never end up as the same one) and only when they are within a few mm. A dilator with no match, no size,
 * or one that is already in the target set, is left out. The closest pairs are decided first.
 */
export function matchBySize(used: Dilator[], target: Dilator[], within = MATCH_WITHIN_MM): Swap {
	const taken = new Set(used.map((d) => d.id));
	const inTarget = new Set(target.map((t) => t.id));
	const sized = (list: Dilator[], skip: (d: Dilator) => boolean) =>
		list.flatMap((d) =>
			d.diameterMm === undefined || skip(d) ? [] : [{ id: d.id, size: d.diameterMm }]
		);
	const targets = sized(target, (t) => taken.has(t.id));
	const pairs = sized(used, (u) => inTarget.has(u.id))
		.flatMap((from) => targets.map((to) => ({ from, to, gap: Math.abs(from.size - to.size) })))
		.filter((pair) => pair.gap <= within)
		.sort((a, b) => a.gap - b.gap || a.from.size - b.from.size);
	const swap: Swap = {};
	const usedTargets = new Set<string>();
	for (const { from, to } of pairs) {
		if (from.id in swap || usedTargets.has(to.id)) continue;
		swap[from.id] = to.id;
		usedTargets.add(to.id);
	}
	return swap;
}

export interface SwapResult {
	phases: Phase[];
	/** Phases that now use different dilators. */
	changed: number;
	/** Phases where two steps became the same dilator, so their minutes were added together. */
	merged: number;
}

/** The steps with the swap done. Two steps that end up as the same dilator become one, with both times. */
function swapSteps(steps: Step[], swap: Swap): { steps: Step[]; merged: boolean } {
	const out: Step[] = [];
	let merged = false;
	for (const step of steps) {
		const id = swap[step.dilatorId] ?? step.dilatorId;
		const same = out.find((s) => s.dilatorId === id);
		if (same) {
			same.minutes += step.minutes;
			merged = true;
		} else out.push({ ...step, dilatorId: id });
	}
	return { steps: out, merged };
}

/** The phases with each dilator in `swap` replaced by its new one, in every included phase. */
export function swapDilators(
	phases: Phase[],
	swap: Swap,
	included: (p: Phase) => boolean
): SwapResult {
	let changed = 0;
	let merged = 0;
	const out = phases.map((phase) => {
		if (
			!included(phase) ||
			!phase.steps.some((s) => (swap[s.dilatorId] ?? s.dilatorId) !== s.dilatorId)
		)
			return phase;
		const result = swapSteps(phase.steps, swap);
		changed++;
		if (result.merged) merged++;
		return { ...phase, steps: result.steps };
	});
	return { phases: out, changed, merged };
}

export interface AddOptions {
	/** How long the dilator goes in for. */
	minutes: number;
	/** The time comes off the next bigger dilator, so a session is no longer than it was. */
	keepLength: boolean;
}

export interface AddResult {
	phases: Phase[];
	/** Phases it went into. */
	added: number;
	/** Phases it would have gone into, but the next bigger dilator has no time to spare. */
	skipped: number;
}

/**
 * Adds a dilator into a phase between the ones just smaller and just bigger than it, or null when it does not
 * belong there: it needs both a smaller and a bigger dilator in the phase, and is not in it already.
 */
function insertBySize(
	phase: Phase,
	dilator: Dilator,
	sizes: Map<string, number | undefined>,
	options: AddOptions
): Phase | 'no-room' | null {
	const size = dilator.diameterMm;
	if (size === undefined || phase.steps.some((s) => s.dilatorId === dilator.id)) return null;
	const sizeOf = (s: Step) => sizes.get(s.dilatorId);
	const biggerAt = phase.steps.findIndex((s) => (sizeOf(s) ?? -Infinity) > size);
	const hasSmaller = phase.steps.some((s) => (sizeOf(s) ?? Infinity) < size);
	const bigger = phase.steps[biggerAt];
	if (!bigger || !hasSmaller) return null;
	const minutes = options.keepLength
		? Math.min(options.minutes, bigger.minutes - 1)
		: options.minutes;
	if (minutes < 1) return 'no-room';
	const steps = phase.steps.map((s, i) =>
		options.keepLength && i === biggerAt ? { ...s, minutes: s.minutes - minutes } : { ...s }
	);
	steps.splice(biggerAt, 0, { dilatorId: dilator.id, minutes });
	return { ...phase, steps };
}

/**
 * Puts a dilator into every included phase that has a smaller and a bigger one, just before the first bigger one.
 * It needs a size to know where it goes; without one nothing changes.
 */
export function addDilator(
	phases: Phase[],
	dilators: Dilator[],
	id: string,
	options: AddOptions,
	included: (p: Phase) => boolean
): AddResult {
	const dilator = dilators.find((d) => d.id === id);
	const sizes = new Map(dilators.map((d) => [d.id, d.diameterMm] as const));
	let added = 0;
	let skipped = 0;
	const out = phases.map((phase) => {
		if (!dilator || !included(phase)) return phase;
		const result = insertBySize(phase, dilator, sizes, options);
		if (result === 'no-room') skipped++;
		if (result === null || result === 'no-room') return phase;
		added++;
		return result;
	});
	return { phases: out, added, skipped };
}
