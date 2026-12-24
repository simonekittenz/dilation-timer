<script lang="ts">
	import { PLAY_TEST_URL } from '#lib/welcome.ts';
	import { updates } from './updates.svelte';
	import { store } from './store.svelte';

	// never interrupt a session
	const show = $derived(updates.showBanner && !store.active);
</script>

{#if show && updates.available}
	<section class="card update" role="status">
		<p class="head">Version {updates.available.version} is ready to download ♡</p>
		<p class="muted">Want to help me test and get automatic updates through Google Play?</p>
		<a class="btn small" href={PLAY_TEST_URL} target="_blank" rel="noopener noreferrer">
			Join the Google Play test
		</a>
		<div class="row">
			<a class="btn ghost small" href={updates.available.downloadUrl}>Download APK instead</a>
			<button class="btn ghost small" onclick={() => updates.dismiss()}>Later</button>
		</div>
	</section>
{/if}

<style>
	.update {
		display: grid;
		gap: 0.5rem;
		text-align: center;
		justify-items: center;
		margin-bottom: 1rem;
	}
	.head {
		font-weight: 900;
		color: var(--accent-strong);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.6rem;
	}
	a.btn {
		text-decoration: none;
		display: inline-flex;
		align-items: center;
	}
</style>
