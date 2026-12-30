import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

describe('the encouragement under the timer', () => {
	const bubble = read('src/lib/Bubble.svelte');
	const timer = read('src/lib/Timer.svelte');

	it('always takes the room of two lines, so a short message and a long one lay out the same', () => {
		expect(bubble).toContain('min-height: calc(var(--size) * var(--line) * 2 + var(--pad) * 2)');
		// a long message is held to two lines instead of growing
		expect(bubble).toContain('-webkit-line-clamp: 2');
	});

	it('swaps messages with a quiet fade only: no movement, and the pill itself stays put', () => {
		expect(bubble).toContain('{#key text}');
		expect(bubble).toMatch(/in:fade\|global/);
		// Only fading between messages: a global outro keeps the running timer beside the switch screen.
		expect(bubble).toMatch(/out:fade\|local/);
		expect(bubble).not.toMatch(/fly|scale|slide|transform/);
		// the pill is outside the keyed part, so it is never rebuilt or resized by a new message
		expect(bubble.indexOf('<p class="bubble"')).toBeLessThan(bubble.indexOf('{#key text}'));
		expect(bubble).toContain('width: min(86%, 20rem)');
		expect(bubble).toContain('grid-area: 1 / 1');
	});

	it('is used on the running screen and the all done screen, and keeps its room while paused', () => {
		expect(timer.match(/<Bubble /g)).toHaveLength(2);
		expect(timer).toContain("<Bubble text={paused ? '' : bubble} />");
		expect(timer).not.toMatch(/<p class="bubble"/);
	});
});
