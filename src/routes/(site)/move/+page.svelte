<script lang="ts">
	import { onMount } from 'svelte';
	import { startMove, type MoveView } from '#lib/move.ts';
	import { NEW_SITE } from '#lib/moveRoute.ts';

	const app = `${NEW_SITE}/app`;
	const sessions = (n: number) => `${n} ${n === 1 ? 'session' : 'sessions'}`;
	const entries = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;
	let view = $state.raw<MoveView | null>(null);
	let move: ReturnType<typeof startMove>;
	onMount(() => {
		move = startMove((next) => (view = next));
		return () => move.destroy();
	});
</script>

<svelte:head>
	<title>Move to dilation.site · Dilation timer</title>
</svelte:head>

{#snippet backup()}
	<button class="btn ghost" onclick={() => move.download()}>Download backup</button>
	<p>
		Open <a href={app} target="_blank" rel="noopener noreferrer">dilation.site</a> and choose
		<strong>Restore backup</strong> on the first screen or in Settings → Your data. Pick the file you
		just saved. Restoring replaces the history and settings there.
	</p>
	<p>If you already used Google Drive sync, you can turn it on there instead.</p>
{/snippet}

<section class="card" aria-live="polite">
	{#if view?.stage === 'source'}
		<h1>We've moved 🌸</h1>
		{#if view.migrated}
			<p>You've already moved to dilation.site. Your original copy is still here.</p>
			<a class="btn" href={app} target="_blank" rel="noopener noreferrer">
				Continue to dilation.site
			</a>
		{:else}
			<p>
				Dilation timer has a new home. Copy your history and settings to a new tab. The original
				stays here.
			</p>
		{/if}
		<p>Completed here: <strong>{sessions(view.count)}</strong></p>
		{#if !view.waiting}
			<p>Before you move, close any other timer tabs so your history stays up to date.</p>
		{/if}
		<button
			class={['btn', { ghost: view.migrated }]}
			disabled={view.waiting}
			onclick={() => move.send()}
		>
			{view.waiting ? 'Moving… Keep both tabs open' : 'Move to dilation.site'}
		</button>
		{#if view.error}<p role="alert">{view.error}</p>{/if}
		<details>
			<summary>Move with a backup</summary>
			{@render backup()}
		</details>
		<p class="muted">
			Once you've checked your history at dilation.site, replace your old home screen shortcut with
			the new one.
		</p>
	{:else if view?.stage === 'conflict'}
		<h1>Keep both histories? 🌸</h1>
		<p>
			Your history here has {entries(view.existing)}. You can add {entries(view.added)} from your old
			timer and keep your settings here.
		</p>
		<p>If Google Drive sync is already on at dilation.site, the sessions you add can sync too.</p>
		<button class="btn" onclick={() => move.accept()}>Add missing sessions</button>
		<a href="/app" data-sveltekit-reload>Continue without adding anything</a>
	{:else if view?.stage === 'success'}
		<h1>You're all set 🌸</h1>
		<p>Added {entries(view.added)}. Your original copy is still safe on the old site.</p>
		<a class="btn" href={app} data-sveltekit-reload>Continue to dilation.site</a>
	{:else if view?.stage === 'error'}
		<h1>Couldn't move your data</h1>
		<p>{view.message}</p>
		{#if view.canDownload}
			<p>This file is for recovery only. It's not a normal backup. Keep it somewhere safe.</p>
			<button class="btn" onclick={() => move.download()}>Save recovery file</button>
		{:else}
			<p>If you have a backup, choose Restore backup at dilation.site.</p>
			<a class="btn" href={app} data-sveltekit-reload>Continue to dilation.site</a>
		{/if}
	{:else}
		<h1>Moving to dilation.site 🌸</h1>
		<p>Keep both tabs open for a moment…</p>
	{/if}
</section>

<style>
	section {
		max-width: 30rem;
		margin: 6vh auto;
		display: grid;
		gap: 1rem;
		text-align: center;
	}
	summary {
		cursor: pointer;
		color: var(--accent-strong);
		font-weight: 800;
		padding: 0.6rem;
	}
	details p {
		margin-top: 0.8rem;
	}
</style>
