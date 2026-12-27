<script lang="ts">
	import { updated } from '$app/state';
	import { isNative } from '#lib/platform.ts';
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';
	import { store } from '#lib/store.svelte.ts';
	import { updates } from '#lib/updates.svelte.ts';
	import { APP_VERSION } from '#lib/version.ts';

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

	const available = $derived(
		isNative() ? updates.available : updated.current || updates.webAvailable
	);
	const general = $derived([
		{
			href: '/app/settings/announcements',
			icon: '💖',
			title: 'About the App',
			hint: `v${APP_VERSION} · ${available ? 'Update available' : "Announcements and what's new"}`
		},
		{
			href: '/app/settings/about',
			icon: '🌸',
			title: 'Your recovery',
			hint: `Surgery date and ${draft.dilators.length} dilators`
		},
		{
			href: '/app/settings/schedule',
			icon: '📆',
			title: 'Your schedule',
			hint: `${draft.phases.length} phases, push back, edit`
		}
	]);
	const sessions = [
		{
			href: '/app/settings/alerts',
			icon: '🔔',
			title: 'Sound & alerts',
			hint: isNative() ? 'Sound, alerts and reminders' : 'Sound and reminders'
		},
		{
			href: '/app/settings/session',
			icon: '🚦',
			title: 'Session start & finish',
			hint: 'Preparation screen, keep timing the last dilator'
		},
		{
			href: '/app/settings/swapping',
			icon: '🔄',
			title: 'Swapping',
			hint: 'Countdown, gentle window, smart timer'
		}
	];
	const supporting = $derived([
		{
			href: '/app/settings/checkin',
			icon: '💌',
			title: 'Check-in',
			hint: draft.checkin?.on
				? `${draft.checkin.fields.filter((f) => f.on).length} question${draft.checkin.fields.filter((f) => f.on).length === 1 ? '' : 's'} after each session`
				: 'How each session felt'
		},
		{
			href: '/app/settings/encouragement',
			icon: '🐇',
			title: 'Encouragement',
			hint: 'Your friend, milestones, streak'
		}
	]);
	const data = [
		{
			href: '/app/settings/data',
			icon: '💾',
			title: 'Your data',
			hint: 'Backup, restore and sync'
		}
	];
	const groups = $derived([
		{ title: 'General', sections: general },
		{ title: 'Session management', sections: sessions },
		{ title: 'Supporting features', sections: supporting },
		{ title: 'Data & privacy', sections: data }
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

{#each groups as group (group.title)}
	<section class="group">
		<h2 class="group-title">{group.title}</h2>
		<div class="panel menu">
			{#each group.sections as section (section.href)}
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
	</section>
{/each}

<p class="version hint">
	<a href="/app/settings/privacy">Privacy</a>
	· <a href="/app/settings/terms">Terms</a>
</p>
