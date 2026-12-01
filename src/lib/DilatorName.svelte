<script lang="ts">
	import { shortLabel } from './dilators';

	let { label, nickname }: { label: string; nickname?: string } = $props();
</script>

{#if nickname}{shortLabel(label)}<span class="nick">{nickname}</span>{:else}{label}{/if}

<style>
	.nick {
		margin-left: 0.3em;
		font-weight: 700;
		color: var(--accent-strong);
	}
</style>
