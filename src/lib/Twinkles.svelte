<script lang="ts">
	/**
	 * A few small stars that light up along a circle and fade away where they are, once. For the moment a session
	 * begins: a quiet glitter on the dial (or around the bunny on the start screen), nothing flying about. Put it
	 * inside a square, relatively placed box; `radius` is how far out they sit, in % of that box.
	 */
	let { radius = 44, count = 8 }: { radius?: number; count?: number } = $props();

	const bits = $derived.by(() =>
		Array.from({ length: count }, (_, i) => {
			// spread round the circle with a little wobble, so it never looks like a clock face
			const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.7 - Math.PI / 2;
			return {
				x: (Math.cos(angle) * radius).toFixed(1),
				y: (Math.sin(angle) * radius).toFixed(1),
				size: (0.55 + Math.random() * 0.5).toFixed(2),
				delay: Math.round(150 + Math.random() * 800),
				strong: i % 2 === 0
			};
		})
	);
</script>

<div class="twinkles" aria-hidden="true" data-testid="twinkles">
	{#each bits as b, i (i)}
		<span
			class="star"
			class:strong={b.strong}
			style="--x:{b.x}%; --y:{b.y}%; --size:{b.size}rem; --delay:{b.delay}ms"
		></span>
	{/each}
</div>

<style>
	.twinkles {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.star {
		position: absolute;
		left: calc(50% + var(--x));
		top: calc(50% + var(--y));
		width: var(--size);
		height: var(--size);
		/* a four-pointed star, drawn with CSS so no rule about the pictures on a screen can ever stretch it */
		background: var(--accent);
		clip-path: polygon(50% 0, 61% 39%, 100% 50%, 61% 61%, 50% 100%, 39% 61%, 0 50%, 39% 39%);
		opacity: 0;
		transform: translate(-50%, -50%) scale(0.3);
		animation: twinkle 1.1s var(--delay) ease-in-out both;
	}
	.star.strong {
		background: var(--accent-strong);
	}
	@keyframes twinkle {
		0% {
			opacity: 0;
			transform: translate(-50%, -50%) scale(0.3) rotate(-25deg);
		}
		40% {
			opacity: 0.95;
			transform: translate(-50%, -50%) scale(1) rotate(0deg);
		}
		100% {
			opacity: 0;
			transform: translate(-50%, -50%) scale(0.55) rotate(25deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.twinkles {
			display: none;
		}
	}
</style>
