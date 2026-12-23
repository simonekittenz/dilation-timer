<script lang="ts">
	import './settings.css';
	import { page } from '$app/state';
	import { routePath } from '#lib/route.ts';
	import { stickyHead } from '#lib/stickyHead.ts';
	import { provideSettingsForm } from '#lib/settingsForm.svelte.ts';

	let { children } = $props();

	// One form for all the Settings pages, so moving between them keeps what is on screen.
	const form = provideSettingsForm();

	const TITLES: Record<string, string> = {
		about: 'About you',
		alerts: 'Sound & alerts',
		session: 'Session start & finish',
		swapping: 'Swapping',
		encouragement: 'Encouragement',
		schedule: 'Your schedule',
		data: 'Your data',
		checkin: 'Check-in',
		announcements: 'Announcements',
		privacy: 'Privacy',
		terms: 'Terms of use'
	};
	const section = $derived(routePath(page.url.pathname).split('/')[3] ?? '');
</script>

<div class="settings">
	<div class="head sticky-head" {@attach stickyHead}>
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
