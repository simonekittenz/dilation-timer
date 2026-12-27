<script lang="ts">
	import SessionSwitch from '#lib/SessionSwitch.svelte';
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';

	const draft = useSettingsForm().draft;
</script>

<section class="group">
	<h2 class="group-title">Session start</h2>
	<div class="panel">
		<SessionSwitch
			label="Preparation screen"
			hint="Take your time inserting your first dilator before your scheduled dilation time begins."
			checked={draft.startScreen !== false}
			onchange={(value) => (draft.startScreen = value)}
		/>
		{#if draft.startScreen !== false}
			<SessionSwitch
				nested
				label="Show preparation timer"
				hint="See how long it takes to reach your desired depth. Preparation time is recorded even when the timer is hidden."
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
			label="Keep timing the last dilator"
			hint="Continue counting up after the timer reaches zero, until you tap Finish."
			checked={draft.keepGoingOnLast === true}
			onchange={(value) => (draft.keepGoingOnLast = value)}
		/>
	</div>
</section>
