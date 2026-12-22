<script lang="ts">
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';

	const draft = useSettingsForm().draft;
</script>

<div class="panel">
	<label class="item">
		<span class="text">
			<span class="label">Start screen</span>
			<span class="hint">
				Show which dilator to bring in first, and begin the timer when you press Go
			</span>
		</span>
		<input
			type="checkbox"
			class="toggle"
			checked={draft.startScreen !== false}
			onchange={(e) => (draft.startScreen = e.currentTarget.checked)}
			aria-label="Start screen"
		/>
	</label>
	{#if draft.startScreen !== false}
		<label class="item">
			<span class="text">
				<span class="label">Clock on the start screen</span>
				<span class="hint">Count how long you take to get ready. Off, the time is still noted</span>
			</span>
			<input
				type="checkbox"
				class="toggle"
				checked={draft.showStartTimer !== false}
				onchange={(e) => (draft.showStartTimer = e.currentTarget.checked)}
				aria-label="Clock on the start screen"
			/>
		</label>
	{/if}
	<label class="item">
		<span class="text">
			<span class="label">Keep timing the last dilator</span>
			<span class="hint">At zero, keep counting up until you press Finish. For staying longer</span>
		</span>
		<input
			type="checkbox"
			class="toggle"
			checked={draft.keepGoingOnLast === true}
			onchange={(e) => (draft.keepGoingOnLast = e.currentTarget.checked)}
			aria-label="Keep timing the last dilator"
		/>
	</label>
</div>
