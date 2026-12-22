import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const timer = readFileSync(new URL('./Timer.svelte', import.meta.url), 'utf8');

describe('the swap screen looks different from the session', () => {
	it('has its own colours on the start screen and the swap screen, and keeps the warning border once it is urgent', () => {
		expect(timer).toMatch(/class=\{\['timer', \{[^}]*\bwaiting\b/);
		expect(timer).toContain(
			"const waiting = $derived(s.phase === 'start' || s.phase === 'switch' || s.phase === 'finished');"
		);
		expect(timer).toMatch(/\.timer\.waiting \{[^}]*background:/);
		expect(timer).toMatch(/\.timer\.waiting\.alert \{[^}]*border-color: var\(--warn\)/);
		// in the dark it goes from rose to plum, not to peach (which turns brown)
		expect(timer).toMatch(
			/prefers-color-scheme: dark\) \{\s*\.timer\.waiting \{[^}]*#ff6fae[^}]*#9b6cff/
		);
	});

	it('shows two dilators trading places, the one in your hand and the next one', () => {
		expect(timer).toContain('data-testid="swap-icon"');
		expect(timer).toContain('style:--c={current.color}');
		expect(timer).toContain('style:--c={next?.color ?? current.color}');
		expect(timer).toContain('@keyframes trade-a');
		expect(timer).toContain('@keyframes trade-b');
	});

	it('trades places twice, rests for the rest of ten seconds, and does it again (on purpose: see docs/native-apps.md)', () => {
		expect(timer).toMatch(/animation: trade-a 10s ease-in-out infinite;/);
		expect(timer).toMatch(/animation-name: trade-b;/);
		// still for more than half of every round: from 48% on, both are back where they began
		for (const name of ['trade-a', 'trade-b']) {
			const body = timer.slice(timer.indexOf(`@keyframes ${name} {`));
			const frames = body.slice(0, body.indexOf('\n\t}\n') + 4);
			expect(frames, name).toMatch(/48%,\s*100% \{\s*transform: translate\(0, 0\)/);
			expect(frames, name).not.toMatch(/\b(49|5\d|6\d|7\d|8\d|9\d)(\.\d+)?% \{/);
		}
	});

	it('trades places again when it turns urgent and after "Chill out", not only when the screen first appears', () => {
		expect(timer).toMatch(/\{#key escalated\}\s*<div\s+class=\{\['trade', \{ hold/);
	});

	it("begins only once the bunny's ears have gone back down, so it is calm at first", () => {
		expect(timer).toContain('hold: store.cueActive');
		expect(timer).toMatch(/\.trade\.hold \.arrows,\s*\.trade\.hold \.pill \{\s*animation: none/);
	});

	it('has a matching icon on the start screen: the first dilator glides in, twice, rests and does it again', () => {
		expect(timer).toContain('data-testid="bring-icon"');
		expect(timer).toContain('style:--c={first.color}');
		expect(timer).toMatch(/\.bringin \.pill \{[^}]*animation-name: bring;/);
		const body = timer.slice(timer.indexOf('@keyframes bring {'));
		const frames = body.slice(0, body.indexOf('\n\t}\n') + 4);
		// in view and still from 48% to 96%: more than half of every round is rest
		expect(frames).toMatch(
			/48%,\s*96% \{\s*transform: translate\(0, 0\) rotate\(0\);\s*opacity: 1;/
		);
		// it waits for the ears too, and holds still for people who asked for less movement
		expect(timer).toMatch(/class=\{\['trade bringin', \{ hold: store\.cueActive \}\]\}/);
	});

	it('holds still for people who asked their phone for less motion', () => {
		expect(timer).toMatch(
			/:global\(html\.calm\) \.trade \.arrows,\s*:global\(html\.calm\) \.trade \.pill \{\s*animation: none/
		);
	});
});
