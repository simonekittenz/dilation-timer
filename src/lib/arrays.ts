/**
 * The item at `i`, for when the caller knows it exists (an index it just computed from the same list).
 * A missing one is a bug, so it throws with a clear message instead of passing `undefined` along.
 */
export function at<T>(items: readonly T[], i: number): T {
	const item = items[i];
	if (item === undefined)
		throw new RangeError(`No item at index ${i} in a list of ${items.length}`);
	return item;
}

/** Adds `by` to the number at `i`, which has to exist. */
export function addAt(items: number[], i: number, by: number): void {
	items[i] = at(items, i) + by;
}

/** A copy of the list with the item at `i` moved `by` places (negative is earlier). Stays put if that would leave the list. */
export function moved<T>(items: readonly T[], i: number, by: number): T[] {
	const out = [...items];
	const to = i + by;
	if (to < 0 || to >= out.length || by === 0) return out;
	out.splice(to, 0, ...out.splice(i, 1));
	return out;
}
