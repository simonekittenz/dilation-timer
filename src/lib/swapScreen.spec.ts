import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const timer = readFileSync(new URL('./Timer.svelte', import.meta.url), 'utf8');

describe('the swap screen looks different from the session', () => {
	it('has its own colours while swapping, and keeps the warning border once it is urgent', () => {
		expect(timer).toContain('class:swapping');
		expect(timer).toContain("const swapping = $derived(s.phase === 'switch');");
		expect(timer).toMatch(/\.timer\.swapping \{[^}]*background:/);
		expect(timer).toMatch(/\.timer\.swapping\.alert \{[^}]*border-color: var\(--warn\)/);
	});

	it('shows two dilators trading places, the one in your hand and the next one', () => {
		expect(timer).toContain('data-testid="swap-icon"');
		expect(timer).toContain('style:--c={current.color}');
		expect(timer).toContain('style:--c={next?.color ?? current.color}');
		expect(timer).toContain('@keyframes trade-a');
		expect(timer).toContain('@keyframes trade-b');
	});

	it('moves only a couple of times and then rests, and only fades for ever (an animating page loses taps on Android)', () => {
		expect(timer).toMatch(/animation: trade-a 2\.4s ease-in-out 2;/);
		expect(timer).toMatch(/animation-name: trade-b;/);
		const arrows = timer.slice(timer.indexOf('@keyframes arrows {'));
		expect(arrows.slice(0, arrows.indexOf('\n\t}\n') + 4)).not.toMatch(
			/transform|scale|translate|rotate/
		);
	});

	it('trades places again when it turns urgent and after "Chill out", not only when the screen first appears', () => {
		expect(timer).toMatch(/\{#key escalated\}\s*<div class="trade"/);
	});

	it('holds still for people who asked their phone for less motion', () => {
		expect(timer).toMatch(
			/:global\(html\.calm\) \.trade \.arrows,\s*:global\(html\.calm\) \.trade \.pill \{\s*animation: none/
		);
	});
});
