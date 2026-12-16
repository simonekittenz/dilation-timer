<script lang="ts">
	// The viewer only exists in development: in the real builds this condition is false, so the import (and
	// the graph library behind it) is dropped and the page is just this sentence.
	const viewer = import.meta.env.DEV ? import('#lib/dev/FlowViewer.svelte') : null;
</script>

<svelte:head><title>Flows</title></svelte:head>

{#if viewer}
	{#await viewer then { default: FlowViewer }}
		<FlowViewer />
	{/await}
{:else}
	<p>The flow map is only there while developing the app.</p>
{/if}
