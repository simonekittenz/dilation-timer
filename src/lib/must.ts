/**
 * A value the caller knows is there (a session while its screen is open, a date inside an `{#if}` that
 * checked it). Missing means a bug, so it throws and says what was expected, instead of passing `null` on.
 */
export function must<T>(value: T | null | undefined, what: string): T {
	if (value === null || value === undefined) throw new Error(`Expected ${what}, but it is missing`);
	return value;
}
