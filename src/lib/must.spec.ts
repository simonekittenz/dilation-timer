import { describe, expect, it } from 'vitest';
import { addAt, at } from './arrays';
import { must } from './must';

describe('must', () => {
	it('gives the value back, including falsy ones that are not missing', () => {
		expect(must('a', 'a letter')).toBe('a');
		expect(must(0, 'a number')).toBe(0);
		expect(must('', 'a string')).toBe('');
		expect(must(false, 'a flag')).toBe(false);
	});

	it('throws and says what was expected when it is null or undefined', () => {
		expect(() => must(null, 'an active session')).toThrow('Expected an active session');
		expect(() => must(undefined, 'a date')).toThrow('Expected a date');
	});
});

describe('at', () => {
	it('gives the item at the index', () => {
		expect(at(['a', 'b'], 1)).toBe('b');
	});

	it('throws, saying which index and how long the list was, when there is none', () => {
		expect(() => at(['a'], 1)).toThrow('No item at index 1 in a list of 1');
		expect(() => at([], 0)).toThrow('No item at index 0 in a list of 0');
		expect(() => at(['a'], -1)).toThrow('No item at index -1');
	});

	it('does not mistake a falsy item for a missing one', () => {
		expect(at([0, ''], 0)).toBe(0);
	});
});

describe('addAt', () => {
	it('adds to the number at the index', () => {
		const xs = [1, 2];
		addAt(xs, 1, 5);
		expect(xs).toEqual([1, 7]);
	});

	it('throws for an index that is not there, instead of writing NaN', () => {
		expect(() => addAt([1], 3, 1)).toThrow('No item at index 3');
	});
});
