import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

describe('the timer dial and its backdrop', () => {
	const timer = read('src/lib/Timer.svelte');
	const css = read('src/app.css');

	it('has a lit arc and a sunken face, like the glossy buttons', () => {
		expect(timer).toContain('id="ring-fill"');
		expect(timer).toContain('stroke: url(#ring-fill)');
		expect(timer).toContain('.ring::before');
		expect(timer).toContain('inset 0 6px 12px var(--shade)');
		// no white line along the arc (it did not look good where the ring fills in)
		expect(timer).not.toContain('shine');
	});

	it('does not animate anything on the dial that loops (a page that keeps animating can lose taps on Android)', () => {
		const ring = timer.slice(timer.indexOf('.ring {'), timer.indexOf('.inside {'));
		expect(ring).not.toMatch(/infinite/);
		expect(ring).not.toContain('filter:');
	});

	it('gives the mascot a quarter of the dial, whatever the dial size, and still hides it on the smallest phones', () => {
		expect(timer).toContain('width: clamp(3.6rem, 27cqw, 6.6rem)');
		expect(timer).toMatch(/max-height: 680px\) \{\s*\.pet \{\s*display: none;/);
	});

	it('lights the page from above in light and dark, with a gradient backdrop', () => {
		expect(css).toContain('--glow:');
		expect(css.match(/--bg-deep:/g)).toHaveLength(2); // light and dark
		expect(css).toContain('linear-gradient(180deg, var(--bg) 0%, var(--bg-deep) 100%)');
	});
});

describe('a session settling in (not a celebration)', () => {
	const timer = read('src/lib/Timer.svelte');
	const twinkles = read('src/lib/Twinkles.svelte');

	it('draws the dial in and glides a sheen across the card when a timer begins, and nothing flies about', () => {
		// the first timer of a session only: the dial does not redraw itself on every switch
		expect(timer).toContain('class:draw={firstTimer}');
		expect(timer).not.toContain('class:draw={newTimer}');
		expect(timer).toContain('pathLength="1"');
		expect(timer).toContain('.timer.sheen::before');
		// no confetti component any more
		expect(existsSync(new URL('../../src/lib/SparkleBurst.svelte', import.meta.url))).toBe(false);
		expect(read('src/routes/app/+page.svelte')).not.toContain('SparkleBurst');
	});

	it('twinkles in place: small stars that fade, drawn with CSS (no emoji, no picture for other rules to stretch)', () => {
		expect(twinkles).not.toContain('<svg');
		expect(twinkles).toContain('clip-path: polygon');
		expect(twinkles).toContain('animation: twinkle');
		// they stay where they are: the movement is only a little turn and growing and shrinking
		expect(twinkles).not.toContain('translate(var(--x)');
	});

	it('is based on when the timer really began, so pausing and adding minutes do not replay it', () => {
		expect(timer).toContain('s.records[s.stepIndex]?.startedAt');
		expect(timer).toContain('const firstTimer = $derived(newTimer && s.stepIndex === 0)');
	});
});

describe('tapping + 1 min again and again', () => {
	it('can never zoom the page: the round timer buttons take no zoom or pan gestures at all', () => {
		const timer = read('src/lib/Timer.svelte');
		const round = timer.slice(timer.indexOf('\t.round {'), timer.indexOf('\t.disc {'));
		expect(round).toContain('touch-action: none');
	});
});
