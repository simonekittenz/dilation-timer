import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

describe('the timer dial and its backdrop', () => {
	const timer = read('src/lib/Timer.svelte');
	const css = read('src/app.css');

	it('has a lit, shaded arc and a sunken face, like the glossy buttons', () => {
		expect(timer).toContain('id="ring-fill"');
		expect(timer).toContain('stroke: url(#ring-fill)');
		expect(timer).toContain('.ring::before');
		expect(timer).toContain('inset 0 6px 12px var(--shade)');
		// the shine line is on a bigger circle, so it gets its own length (or it would have a notch at the top)
		expect(timer).toContain('stroke-dasharray={SHINE_C}');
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
