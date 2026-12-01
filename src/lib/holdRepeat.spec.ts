import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHoldRepeat } from './holdRepeat';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup() {
	const calls: string[] = [];
	const hold = createHoldRepeat({
		onTap: () => calls.push('tap'),
		onHold: () => calls.push('hold'),
		onHolding: (h) => calls.push(h ? 'holding' : 'released')
	});
	return { hold, calls };
}

describe('hold to repeat', () => {
	it('a quick tap is just a tap', () => {
		const { hold, calls } = setup();
		hold.down();
		vi.advanceTimersByTime(120);
		hold.up();
		hold.click();
		expect(calls.filter((c) => c !== 'released')).toEqual(['tap']);
	});

	it('holding does the big thing after a moment, and again at a steady pace while held', () => {
		const { hold, calls } = setup();
		hold.down();
		vi.advanceTimersByTime(449);
		expect(calls).not.toContain('hold');
		vi.advanceTimersByTime(1);
		expect(calls.filter((c) => c === 'hold')).toHaveLength(1);
		vi.advanceTimersByTime(650 * 3);
		expect(calls.filter((c) => c === 'hold')).toHaveLength(4);
		hold.up();
		vi.advanceTimersByTime(5000);
		expect(calls.filter((c) => c === 'hold')).toHaveLength(4); // nothing after letting go
	});

	it('letting go after a hold does not also count as a tap', () => {
		const { hold, calls } = setup();
		hold.down();
		vi.advanceTimersByTime(1000);
		hold.up();
		hold.click();
		expect(calls).not.toContain('tap');
		// but the next quick tap is a tap again
		hold.down();
		hold.up();
		hold.click();
		expect(calls.filter((c) => c === 'tap')).toHaveLength(1);
	});

	it('moving off the button before the moment is up cancels the hold', () => {
		const { hold, calls } = setup();
		hold.down();
		vi.advanceTimersByTime(200);
		hold.up();
		vi.advanceTimersByTime(2000);
		expect(calls).not.toContain('hold');
	});

	it('says when the hold starts and ends, for the label on the button', () => {
		const { hold, calls } = setup();
		hold.down();
		vi.advanceTimersByTime(500);
		hold.up();
		expect(calls).toContain('holding');
		expect(calls.at(-1)).toBe('released');
	});
});
