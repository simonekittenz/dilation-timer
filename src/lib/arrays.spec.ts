import { describe, expect, it } from 'vitest';
import { at, moved } from './arrays';

describe('moved', () => {
	it('moves an item later or earlier, and gives a new list', () => {
		const list = ['a', 'b', 'c', 'd'];
		expect(moved(list, 1, 1)).toEqual(['a', 'c', 'b', 'd']);
		expect(moved(list, 2, -1)).toEqual(['a', 'c', 'b', 'd']);
		expect(moved(list, 0, 3)).toEqual(['b', 'c', 'd', 'a']);
		expect(list).toEqual(['a', 'b', 'c', 'd']);
	});

	it('leaves the list as it is when the move would go off either end, or is by nothing', () => {
		expect(moved(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
		expect(moved(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
		expect(moved(['a', 'b'], 0, 0)).toEqual(['a', 'b']);
	});
});

describe('at', () => {
	it('gives the item, and throws for one that is not there', () => {
		expect(at(['a'], 0)).toBe('a');
		expect(() => at(['a'], 3)).toThrow(RangeError);
	});
});
