<script lang="ts">
	import { isNative, nativePlatform } from '#lib/platform.ts';
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';
	import { store } from '#lib/store.svelte.ts';
	import { updates } from '#lib/updates.svelte.ts';
	import { APP_VERSION } from '#lib/version.ts';
	import { PLAY_STORE_URL, PLAY_TEST_URL } from '#lib/welcome.ts';

	const form = useSettingsForm();
	const draft = form.draft;
	const hasDate = $derived(form.hasDate);
	const day = $derived(form.day);
	const currentPhase = $derived(form.currentPhase);
	const todayLabel = $derived(
		new Date(store.now).toLocaleDateString(undefined, {
			weekday: 'long',
			month: 'long',
			day: 'numeric'
		})
	);

	const sections = $derived([
		{
			href: '/app/settings/about',
			icon: '🌸',
			title: 'About you',
			hint: `Surgery date and ${draft.dilators.length} dilators`
		},
		{
			href: '/app/settings/session',
			icon: '🚦',
			title: 'Session start & finish',
			hint: 'Start screen, keep timing the last one'
		},
		{
			href: '/app/settings/swapping',
			icon: '🔄',
			title: 'Swapping',
			hint: 'Countdown, gentle window, smart timer'
		},
		{
			href: '/app/settings/alerts',
			icon: '🔔',
			title: 'Sound & alerts',
			hint: isNative() ? 'Sound, alerts and reminders' : 'Sound and reminders'
		},
		{
			href: '/app/settings/checkin',
			icon: '🌷',
			title: 'Check-in',
			hint: draft.checkin?.on
				? `${draft.checkin.fields.filter((f) => f.on).length} question${draft.checkin.fields.filter((f) => f.on).length === 1 ? '' : 's'} after each session`
				: 'How each session felt'
		},
		{
			href: '/app/settings/encouragement',
			icon: '💌',
			title: 'Encouragement',
			hint: 'Your friend, milestones, streak'
		},
		{
			href: '/app/settings/schedule',
			icon: '🗓️',
			title: 'Your schedule',
			hint: `${draft.phases.length} phases, push back, edit`
		},
		{
			href: '/app/settings/data',
			icon: '💾',
			title: 'Your data',
			hint: 'Backup, restore and sync'
		},
		{
			href: '/app/settings/announcements',
			icon: '📣',
			title: 'Announcements',
			hint: "Notes and what's new"
		}
	]);
</script>

<section class="here">
	<p class="hint">Today · {todayLabel}</p>
	{#if !hasDate}
		<h2>Pick your surgery date</h2>
		<p class="hint">
			Then I can show where you are in the schedule. The Today screen asks for it too.
		</p>
	{:else if day < 1}
		<h2>Starts in {1 - day} day{1 - day === 1 ? '' : 's'}</h2>
	{:else if currentPhase}
		<div class="here-row">
			<h2>Day {day} · {currentPhase.label}</h2>
			<a class="pill" href="/app/settings/schedule#current-phase">See phase →</a>
		</div>
	{:else}
		<h2>Day {day} · no phase covers today</h2>
	{/if}
</section>

<div class="panel menu">
	{#each sections as section (section.href)}
		<a class="item link" href={section.href}>
			<span class="icon" aria-hidden="true">{section.icon}</span>
			<span class="text">
				<span class="label">{section.title}</span>
				<span class="hint">{section.hint}</span>
			</span>
			<span class="chev" aria-hidden="true">›</span>
		</a>
	{/each}
</div>

<p class="version hint" data-testid="version">
	Dilation timer v{APP_VERSION}{isNative() ? ' · app' : ''}
	{#if nativePlatform() === 'android' && import.meta.env.VITE_PLAY === '1'}
		· <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer">Check for updates</a>
	{:else if updates.available}
		· v{updates.available.version} is available<br />
		<a href={PLAY_TEST_URL} target="_blank" rel="noopener noreferrer">Join the Google Play test</a>
		· <a href={updates.available.downloadUrl}>Download APK instead</a>
	{/if}
	· <a href="/app/settings/privacy">Privacy</a>
	· <a href="/app/settings/terms">Terms</a>
</p>
