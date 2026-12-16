<script lang="ts">
	import { BaseEdge, type EdgeProps } from '@xyflow/svelte';
	import { labelPoint, roundedPath, type Point } from './routing';

	let { id, markerEnd, style, label, labelStyle, data }: EdgeProps = $props();

	// the corners come ready-made from the map (see routing.ts), so the arrow stays between the screens
	const points = $derived((data?.points ?? []) as Point[]);
	const middle = $derived(
		labelPoint(points, typeof data?.labelAt === 'number' ? data.labelAt : 0.5)
	);
</script>

<BaseEdge
	{id}
	path={roundedPath(points)}
	{markerEnd}
	{style}
	{label}
	{labelStyle}
	labelX={middle.x}
	labelY={middle.y}
/>
