<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { previewSound, setSoundPack, setVolume, testSound } from '#lib/alarm.ts';
	import SoundPacks from '#lib/SoundPacks.svelte';
	import LockedAlerts from '#lib/LockedAlerts.svelte';
	import { soundPacksAvailable } from '#lib/nativeAudio.ts';
	import {
		batteryAdvice,
		getDeviceInfo,
		makerGroup,
		openAppSettings,
		type DeviceInfo
	} from '#lib/deviceHelp.ts';
	import { isNative, nativePlatform } from '#lib/platform.ts';
	import ReminderTimes from '#lib/ReminderTimes.svelte';
	import { defaultReminders, slotsInSchedule } from '#lib/reminders.ts';
	import { store } from '#lib/store.svelte.ts';
	import type { Reminders } from '#lib/types.ts';
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';

	// Android: is the phone limiting this app's battery use? (Looked at again when you come back from the settings.)
	let device = $state<DeviceInfo | null>(null);
	const advice = $derived(batteryAdvice(makerGroup(device?.manufacturer ?? '')));
	async function checkDevice(scrollToIt = false) {
		device = await getDeviceInfo();
		// arriving from the note on Today: go straight to this part (only the first time)
		await tick();
		if (scrollToIt && location.hash === '#battery') {
			document.getElementById('battery')?.scrollIntoView();
		}
	}
	onMount(() => {
		void checkDevice(true);
		const again = () => document.visibilityState === 'visible' && void checkDevice();
		document.addEventListener('visibilitychange', again);
		return () => document.removeEventListener('visibilitychange', again);
	});

	const form = useSettingsForm();
	const draft = form.draft;

	const reminders = $derived(draft.reminders ?? { ...defaultReminders(), enabled: false });
	const reminderSlots = $derived(slotsInSchedule(draft));
	/** Changes made here also go to the store right away, so the phone's reminders follow. */
	function changeReminders(next: Reminders) {
		draft.reminders = next;
		void store.setReminders($state.snapshot(next));
	}
</script>

<div class="panel">
	{#if isNative()}
		<label class="item">
			<span class="text">
				<span class="label">Timer on the lock screen</span>
				<span class="hint">
					{#if nativePlatform() === 'ios'}
						Keep the timer on your lock screen and in the Dynamic Island
					{:else}
						Keep the timer on your lock screen while a session runs
					{/if}
				</span>
			</span>
			<input
				type="checkbox"
				class="toggle"
				checked={draft.lockScreenTimer !== false}
				onchange={(e) => (draft.lockScreenTimer = e.currentTarget.checked)}
				aria-label="Timer on the lock screen"
			/>
		</label>
	{/if}
	{#if nativePlatform() === 'android'}
		<label class="item">
			<span class="text">
				<span class="label">Ring like an alarm</span>
				<span class="hint">
					Ring on the alarm volume when a timer ends while you're away, even on vibrate
				</span>
			</span>
			<input
				type="checkbox"
				class="toggle"
				checked={draft.ringLikeAlarm !== false}
				onchange={(e) => (draft.ringLikeAlarm = e.currentTarget.checked)}
				aria-label="Ring like an alarm"
			/>
		</label>
	{/if}
	<div class="block">
		<div class="item-head">
			<span class="label">Alarm sound</span>
			<button class="pill strong" onclick={testSound}>🔔 Test</button>
		</div>
		<label class="volume">
			<span class="hint">Volume</span>
			<input
				type="range"
				min="0"
				max="100"
				step="5"
				bind:value={draft.volume}
				onchange={() => {
					setVolume(Number(draft.volume) / 100);
					previewSound();
				}}
				aria-label="Alarm volume"
			/>
			<span class="value">{Number(draft.volume) === 0 ? 'Off' : `${draft.volume}%`}</span>
		</label>
		{#if Number(draft.volume) === 0}
			<p class="hint">Sounds are off. Your timers still show, and your phone may vibrate.</p>
		{:else}
			<p class="hint">
				Too quiet? On iPhone the alarm uses your media volume: tap Test, then use the volume
				buttons. To ring with the silent switch on you need iOS 17 or newer.
			</p>
		{/if}
	</div>

	{#if soundPacksAvailable()}
		<SoundPacks
			value={draft.soundPack}
			onchange={(pack) => {
				draft.soundPack = pack;
				setSoundPack(pack);
			}}
		/>
	{/if}

	{#if isNative()}
		<LockedAlerts settingsVolumeOff={Number(draft.volume) === 0} />
		{#if device}
			<div class="block" id="battery" data-testid="battery-help">
				<div class="item-head">
					<span class="label">Battery and alerts</span>
					{#if !device.unrestricted}
						<button class="pill strong" onclick={() => openAppSettings()}>Open app settings</button>
					{/if}
				</div>
				{#if device.unrestricted}
					<p class="hint ok">
						Your phone isn't limiting the battery use of this app ✓ Alerts can reach you while it's
						locked.
					</p>
				{:else}
					<p class="hint">
						{advice.who === 'some phones' ? 'Some phones' : advice.who} put apps to sleep to save battery,
						so alerts can come late or not at all. To fix that:
					</p>
					<ol class="hint steps">
						{#each advice.steps as step (step)}<li>{step}</li>{/each}
					</ol>
					<p class="hint">
						The wording differs a little between phones. This note updates by itself.
					</p>
				{/if}
			</div>
		{/if}
	{/if}

	<div class="block" id="reminders">
		<div class="item-head">
			<span class="label">Daily reminders</span>
			{#if isNative()}
				<input
					type="checkbox"
					class="toggle"
					checked={reminders.enabled}
					onchange={(e) => changeReminders({ ...reminders, enabled: e.currentTarget.checked })}
					aria-label="Daily reminders"
				/>
			{/if}
		</div>
		{#if !isNative()}
			<p class="hint">
				Daily reminders are part of the phone app, because a website can't reliably wake your phone.
				Get the app to use them.
			</p>
		{:else}
			<p class="hint">
				A reminder at the time you pick for each session. From it you can start, snooze 30 minutes
				or skip that one.
			</p>
			{#if reminders.enabled}
				<ReminderTimes value={reminders} slots={reminderSlots} onchange={changeReminders} />
				{#if store.alertsPermission === 'denied'}
					<p class="hint bad">
						Allow notifications for Dilation timer in your phone's settings to get these.
					</p>
				{/if}
				<p class="hint">
					Planned two weeks ahead each time you open the app, so open it now and then.
				</p>
			{/if}
		{/if}
	</div>
</div>
