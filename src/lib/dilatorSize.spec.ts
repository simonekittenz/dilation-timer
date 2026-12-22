import { describe, expect, it } from 'vitest';
import { sizeStep } from './dilators';

describe('how much wider the next dilator is', () => {
	it('says the step up, in mm', () => {
		expect(sizeStep(23, 26)).toBe('+3 mm');
		expect(sizeStep(20, 36)).toBe('+16 mm');
	});

	it('says the step down too, with a real minus sign', () => {
		expect(sizeStep(29, 26)).toBe('−3 mm');
	});

	it('keeps half millimetres and rounds away the noise', () => {
		expect(sizeStep(23, 25.5)).toBe('+2.5 mm');
		expect(sizeStep(0.1, 0.4)).toBe('+0.3 mm');
	});

	it('says nothing when a size is missing or the sizes are the same', () => {
		expect(sizeStep(undefined, 26)).toBeNull();
		expect(sizeStep(23, undefined)).toBeNull();
		expect(sizeStep(26, 26)).toBeNull();
	});
});
