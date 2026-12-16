<script lang="ts">
	import type { NodeProps } from '@xyflow/svelte';

	let { data }: NodeProps = $props();
</script>

<p class="lane">{data.title}</p>

<style>
	.lane {
		margin: 0;
		width: 150px;
		font-size: 1.1rem;
		font-weight: 900;
		color: var(--accent-strong, #ff4f9a);
	}
</style>
