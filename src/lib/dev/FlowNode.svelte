<script lang="ts">
	import { Handle, Position, type NodeProps } from '@xyflow/svelte';

	let { data, selected }: NodeProps = $props();

	/** A phone is 440 x 880 here; the picture on the map is a small copy of it. */
	const SCALE = 0.4;
	const sides = [
		{ side: 'top', position: Position.Top },
		{ side: 'right', position: Position.Right },
		{ side: 'bottom', position: Position.Bottom },
		{ side: 'left', position: Position.Left }
	];
</script>

<div class={['card', { selected }]}>
	<p class="title">{data.title}</p>
	{#if data.notes}<span class="badge" title="Notes waiting">📝 {data.notes}</span>{/if}
	<div class="screen" style:width="{440 * SCALE}px" style:height="{880 * SCALE}px">
		<iframe title={String(data.title)} src={String(data.src)} tabindex="-1" loading="lazy"></iframe>
	</div>
</div>

{#each sides as { side, position } (side)}
	<Handle id="{side}-source" type="source" {position} />
	<Handle id="{side}-target" type="target" {position} />
{/each}

<style>
	/* the size is fixed because the arrows are routed around it (routing.ts) */
	.card {
		position: relative;
		box-sizing: border-box;
		width: 200px;
		height: 420px;
		padding: 0.5rem 12px 12px;
		background: var(--surface, #fff);
		border: 2px solid var(--line, #ffd1e6);
		border-radius: 14px;
		cursor: pointer;
	}
	.card.selected {
		border-color: var(--accent-strong, #ff4f9a);
		box-shadow: 0 0 0 3px var(--accent-soft, #ffd1e6);
	}
	.badge {
		position: absolute;
		top: -10px;
		right: -8px;
		padding: 0.1rem 0.5rem;
		border-radius: 999px;
		background: var(--accent-strong, #ff4f9a);
		color: #fff;
		font-size: 0.8rem;
		font-weight: 800;
		box-shadow: 0 2px 6px #0003;
	}
	.title {
		margin: 0 0 0.4rem;
		min-height: 2.4em;
		font-size: 0.8rem;
		font-weight: 800;
		line-height: 1.2;
	}
	.screen {
		overflow: hidden;
		border-radius: 8px;
		background: #fff;
		margin: 0 auto;
	}
	iframe {
		width: 440px;
		height: 880px;
		border: 0;
		transform: scale(0.4);
		transform-origin: 0 0;
		/* a click on the picture selects the node; the full-size one is where you can tap */
		pointer-events: none;
	}
	:global(.svelte-flow__handle) {
		opacity: 0;
		pointer-events: none;
	}
</style>
