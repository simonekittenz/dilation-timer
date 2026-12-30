<script lang="ts">
	import ChoiceChips from '#lib/ChoiceChips.svelte';
	import Mascot from '#lib/Mascot.svelte';
	import SessionSwitch from '#lib/SessionSwitch.svelte';
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';

	const form = useSettingsForm();
	const draft = form.draft;
	const messageText = form.messageText;

	const MOTION = [
		{
			value: 'auto',
			label: 'Like my phone',
			hint: "Follows your phone's own Reduce Motion setting."
		},
		{
			value: 'reduced',
			label: 'Fewer animations',
			hint: 'Nothing sways, sparkles or slides. The screens stay still and use colour instead.'
		},
		{
			value: 'full',
			label: 'All animations',
			hint: 'All the little animations, whatever your phone says.'
		}
	] as const;
	const motion = $derived(draft.motion ?? 'auto');
	const motionHint = $derived(MOTION.find((m) => m.value === motion)?.hint ?? '');
</script>

<div class="panel">
	<fieldset class="block companion">
		<legend class="label">Your little friend</legend>
		<div class="tiles">
			{#each [{ id: 'bunny', label: 'Bunny' }, { id: 'kitty', label: 'Kitty' }] as const as option (option.id)}
				<label class={['tile', { chosen: draft.mascot === option.id }]}>
					<input type="radio" name="mascot" value={option.id} bind:group={draft.mascot} />
					<Mascot animal={option.id} size={56} />
					<span>{option.label}</span>
				</label>
			{/each}
		</div>
	</fieldset>
	<div class="block" data-testid="motion">
		<span class="label">Animations</span>
		<ChoiceChips
			label="Animations"
			value={motion}
			options={MOTION.map(({ value, label }) => ({ value, label }))}
			onchange={(choice) => (draft.motion = choice === 'auto' ? undefined : choice)}
		/>
		<p class="hint">{motionHint}</p>
	</div>
	<SessionSwitch
		label="Celebrate milestones"
		hint="A small message on Today each month of your first year and every anniversary, and a cheer when you conquer a new dilator"
		checked={draft.celebrations !== false}
		onchange={(checked) => (draft.celebrations = checked)}
	/>
	<SessionSwitch
		label="Show my streak"
		hint="Days in a row you did all your sessions, on Today. Rest days don't break it; a skipped session does."
		checked={draft.streak !== false}
		onchange={(checked) => (draft.streak = checked)}
	/>
	<details>
		<summary><span class="label">Encouraging messages</span></summary>
		<div class="body">
			<p class="hint">
				One message per line; I pick one at random. Use <code>{'{name}'}</code>
				for the dilator's nickname (or name). Leave a box empty to turn them off.
			</p>
			<label class="stack">
				<span class="label small">While a timer runs (changes every minute)</span>
				<textarea rows="6" bind:value={messageText.running}></textarea>
			</label>
			<label class="stack">
				<span class="label small">When a session is finished</span>
				<textarea rows="5" bind:value={messageText.done}></textarea>
			</label>
			<label class="stack">
				<span class="label small">When I stop before halfway</span>
				<textarea rows="3" bind:value={messageText.early}></textarea>
			</label>
			<label class="stack">
				<span class="label small">My first minute back after a week or more away</span>
				<textarea rows="3" bind:value={messageText.welcome}></textarea>
			</label>
			<div class="actions-row">
				<button class="pill" onclick={() => form.resetMessages()}>
					Reset messages to defaults
				</button>
			</div>
		</div>
	</details>
</div>
