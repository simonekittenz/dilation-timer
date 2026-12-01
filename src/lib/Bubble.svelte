<script lang="ts">
	import { fade, fly } from 'svelte/transition';

	/**
	 * The encouragement under the timer. It always takes the same room (two lines), whatever the message, so the
	 * screen does not jump when a short message gives way to a longer one, and a new message fades in as the old
	 * one fades away. An empty text keeps the room, with nothing in it.
	 */
	let { text }: { text: string } = $props();
</script>

<div class="room" aria-live="polite">
	{#key text}
		<p
			class="bubble"
			class:empty={!text}
			in:fly|global={{ y: 8, duration: 420, delay: 160 }}
			out:fade|global={{ duration: 200 }}
		>
			<span>{text}</span>
		</p>
	{/key}
</div>

<style>
	/* the room is as tall as the bubble with two lines of text, so nothing below it ever moves */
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
		grid-area: 1 / 1; /* the old and the new message sit on top of each other while they swap */
		display: grid;
		place-items: center;
		box-sizing: border-box;
		max-width: 90%;
		min-height: calc(var(--size) * var(--line) * 2 + var(--pad) * 2);
		padding: var(--pad) 1rem;
		border-radius: 18px;
		background: var(--accent-soft);
		color: var(--ink);
		font-weight: 700;
		font-size: var(--size);
		line-height: var(--line);
		text-align: center;
		text-wrap: balance;
	}
	.bubble.empty {
		visibility: hidden;
	}
	/* a long message is held to two lines rather than making the bubble grow */
	.bubble span {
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
