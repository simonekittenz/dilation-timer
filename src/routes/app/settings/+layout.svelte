<script lang="ts">
	import { page } from '$app/state';
	import { routePath } from '#lib/route.ts';
	import { stickyHead } from '#lib/stickyHead.ts';
	import { provideSettingsForm } from '#lib/settingsForm.svelte.ts';

	let { children } = $props();

	// One form for all the Settings pages, so moving between them keeps what is on screen.
	const form = provideSettingsForm();

	const TITLES: Record<string, string> = {
		about: 'Your recovery',
		alerts: 'Sound & alerts',
		session: 'Session start & finish',
		swapping: 'Swapping',
		encouragement: 'Encouragement',
		schedule: 'Your schedule',
		data: 'Your data',
		checkin: 'Check-in',
		announcements: 'About the App',
		privacy: 'Privacy',
		terms: 'Terms of use'
	};
	const section = $derived(routePath(page.url.pathname).split('/')[3] ?? '');
</script>

<div class="settings">
	<div class="head sticky-head" data-section={section} {@attach stickyHead}>
		{#if section}
			<a class="back-btn" href="/app/settings" aria-label="Back to Settings">‹</a>
		{/if}
		<h1>{TITLES[section] ?? 'Settings'}</h1>
		<p class="status {form.status}" role="status" aria-live="polite">
			{#if form.status === 'saved'}
				Saved ✓
			{:else if form.status === 'waiting'}
				Not saved yet, finish the empty field
			{/if}
		</p>
	</div>
	{@render children()}
</div>

<style>
	.head[data-section='session'] {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		row-gap: 0;
		margin-bottom: 0;
	}
	.head[data-section='session'] .status {
		grid-column: 1 / -1;
		max-width: none;
		min-height: 1.2em;
	}
</style>
