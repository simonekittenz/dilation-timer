<script lang="ts">
	import { nativePlatform } from './platform';
	import { store } from '#lib/store.svelte.ts';

	let { settingsVolumeOff }: { settingsVolumeOff: boolean } = $props();
	let alertNote = $state('');
	async function testAlert() {
		const sent = await store.testLockedScreenAlert();
		alertNote = sent
			? 'Test alert on its way. Lock your phone now ♡'
			: "Couldn't schedule it. Check that notifications are allowed for this app.";
	}
</script>

<div class="block">
	<div class="item-head">
		<span class="label">Locked-screen alerts</span>
		{#if store.alertsPermission === 'granted'}
			<button class="pill strong" onclick={testAlert}>Send a test</button>
		{:else if store.alertsPermission === 'prompt'}
			<button class="pill strong" onclick={() => store.enableLockedScreenAlerts()}>
				Turn on
			</button>
		{/if}
	</div>
	<p class="hint">
		Alerts you when a timer ends with your phone locked, then reminds you until you switch.
	</p>
	{#if store.alertsPermission === 'granted'}
		<p class="hint ok">On ✓ Press "Send a test", then lock your phone: it arrives in 10 seconds.</p>
	{:else if store.alertsPermission === 'denied'}
		<p class="hint bad">Off. Allow notifications for Dilation timer in your phone's settings.</p>
	{:else if store.alertsPermission === 'prompt'}
		<p class="hint">Not allowed yet. Press "Turn on" and say yes.</p>
	{/if}
	{#if alertNote}<p class="hint" role="status">{alertNote}</p>{/if}
	{#if settingsVolumeOff || nativePlatform() === 'ios'}
		<p class="hint">
			{#if settingsVolumeOff}Alerts are silent while the alarm volume is off.{/if}
			{#if nativePlatform() === 'ios'}
				On iPhone, alerts use your normal notification sound and follow the silent switch.
			{/if}
		</p>
	{/if}
</div>
