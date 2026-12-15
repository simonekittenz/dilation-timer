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
