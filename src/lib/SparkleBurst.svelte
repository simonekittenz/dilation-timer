<script lang="ts">
	/**
	 * A one-time burst of little sparkles from the middle of the screen, for the moment a session starts. It plays
	 * once, takes about a second, and never catches a tap. (Nothing here loops: a page that keeps animating can lose
	 * taps on Android.)
	 */
	const GLYPHS = ['✨', '💗', '⭐', '✿'];
	const bits = Array.from({ length: 18 }, (_, i) => {
		const angle = (i / 18) * Math.PI * 2 + Math.random() * 0.5;
		const distance = 90 + Math.random() * 150;
		return {
			glyph: GLYPHS[i % GLYPHS.length],
			x: Math.round(Math.cos(angle) * distance),
			y: Math.round(Math.sin(angle) * distance - 20),
			delay: Math.round(Math.random() * 220),
			size: (0.9 + Math.random() * 1.1).toFixed(2),
			turn: Math.round((Math.random() - 0.5) * 70)
		};
	});
</script>

<div class="burst" aria-hidden="true" data-testid="sparkle-burst">
	{#each bits as b, i (i)}
		<span
			style="--x:{b.x}px; --y:{b.y}px; --delay:{b.delay}ms; --size:{b.size}rem; --turn:{b.turn}deg"
		>
			{b.glyph}
		</span>
	{/each}
</div>

<style>
	.burst {
		position: fixed;
		inset: 0;
		z-index: 40;
		display: grid;
		place-items: center;
		pointer-events: none;
		overflow: hidden;
	}
	span {
		grid-area: 1 / 1;
		font-size: var(--size);
		color: var(--accent-strong);
		opacity: 0;
		animation: fly 1.1s var(--delay) cubic-bezier(0.2, 0.7, 0.3, 1) both;
	}
	@keyframes fly {
		0% {
			opacity: 0;
			transform: translate(0, 0) scale(0.3) rotate(0deg);
		}
		25% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: translate(var(--x), var(--y)) scale(1.1) rotate(var(--turn));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.burst {
			display: none;
		}
	}
</style>
