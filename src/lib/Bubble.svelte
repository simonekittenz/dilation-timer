<script lang="ts">
	import { fade } from 'svelte/transition';

	/**
	 * The encouragement under the timer. The pill never changes: same size, same place, whatever the message. Only
	 * the words change, and they do it with a slow, quiet fade (no movement), so it does not pull the eye. An empty
	 * text leaves the room as it is, with the pill gone.
	 */
	let { text }: { text: string } = $props();
</script>

<div class="room">
	<p class="bubble" class:empty={!text} aria-live="polite">
		{#key text}
			<span
				class="line"
				in:fade|global={{ duration: 700, delay: 350 }}
				out:fade|global={{ duration: 450 }}
			>
				{text}
			</span>
		{/key}
	</p>
</div>

<style>
	/* as tall as the bubble with two lines of text, so nothing below it ever moves */
	.room {
		--line: 1.35;
		--size: 0.95rem;
		--pad: 0.6rem;
		display: grid;
		place-items: center;
		width: 100%;
		min-height: calc(var(--size) * var(--line) * 2 + var(--pad) * 2);
	}
	.bubble {
		display: grid;
		place-items: center;
		box-sizing: border-box;
		width: min(86%, 20rem);
		min-height: calc(var(--size) * var(--line) * 2 + var(--pad) * 2);
		margin: 0;
		padding: var(--pad) 1rem;
		border-radius: 18px;
		background: var(--accent-soft);
		color: var(--ink);
		font-weight: 700;
		font-size: var(--size);
		line-height: var(--line);
		text-align: center;
		text-wrap: balance;
		transition: opacity 0.45s ease;
	}
	.bubble.empty {
		opacity: 0;
	}
	/* the old and the new words sit on top of each other while they swap */
	.line {
		grid-area: 1 / 1;
		/* a long message is held to two lines rather than making the bubble grow */
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	@media (max-width: 600px) and (max-height: 820px) {
		.room {
			--size: 0.85rem;
			--pad: 0.45rem;
		}
		.bubble {
			padding-inline: 0.9rem;
		}
	}
	/* a phone held sideways has no room for it */
	@media (orientation: landscape) and (max-height: 430px) {
		.room {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.bubble {
			transition: none;
		}
	}
</style>
