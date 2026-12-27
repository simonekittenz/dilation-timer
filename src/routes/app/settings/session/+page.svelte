<script lang="ts">
	import SessionSwitch from '#lib/SessionSwitch.svelte';
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';

	const draft = useSettingsForm().draft;
</script>

<section class="group">
	<h2 class="group-title">Session start</h2>
	<div class="panel">
		<SessionSwitch
			label="Show preparation screen"
			hint="Track how long it takes to reach your desired depth with your first dilator, before your scheduled dilation time begins."
			checked={draft.startScreen !== false}
			onchange={(value) => (draft.startScreen = value)}
		/>
		{#if draft.startScreen !== false}
			<SessionSwitch
				nested
				label="Show preparation timer"
				hint="Show the timer for the preparation phase."
				checked={draft.showStartTimer !== false}
				onchange={(value) => (draft.showStartTimer = value)}
			/>
		{/if}
	</div>
</section>

<section class="group">
	<h2 class="group-title">Finish screen</h2>
	<div class="panel">
		<SessionSwitch
			label="Extended time with the last dilator"
			hint="Timing support for if you want to keep using your last dilator for extended sessions, until you tap Finish."
			checked={draft.keepGoingOnLast === true}
			onchange={(value) => (draft.keepGoingOnLast = value)}
		/>
	</div>
</section>
