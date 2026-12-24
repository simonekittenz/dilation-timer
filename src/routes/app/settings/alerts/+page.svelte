<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { hearPack, previewSound, setSoundPack, setVolume, testSound } from '#lib/alarm.ts';
	import ChoiceChips from '#lib/ChoiceChips.svelte';
	import { soundPacksAvailable } from '#lib/nativeAudio.ts';
	import { offersFor, pricedOffers } from '#lib/packOffers.ts';
	import { PACK_CREDIT, SOUND_PACKS } from '#lib/soundPacks.ts';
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

	onMount(() => void store.refreshPacks());

	const form = useSettingsForm();
	const draft = form.draft;
	const chosenPack = $derived(SOUND_PACKS.find((p) => p.id === draft.soundPack));
	const offers = $derived(pricedOffers(store.packsOwned, store.packPrices));
	const missingPrices = $derived(offers.length < offersFor(store.packsOwned).length);

	const reminders = $derived(draft.reminders ?? { ...defaultReminders(), enabled: false });
	const reminderSlots = $derived(slotsInSchedule(draft));
	/** Changes made here also go to the store right away, so the phone's reminders follow. */
	function changeReminders(next: Reminders) {
		draft.reminders = next;
		void store.setReminders($state.snapshot(next));
	}

	const settingsVolumeOff = $derived(Number(draft.volume) === 0);
	let alertNote = $state('');
	async function testAlert() {
		const sent = await store.testLockedScreenAlert();
		alertNote = sent
			? 'Test alert on its way. Lock your phone now ♡'
			: "Couldn't schedule it. Check that notifications are allowed for this app.";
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
		<div class="block" data-testid="sound-packs">
			<span class="label">Sound packs</span>
			<p class="hint">The same alarms in another voice. Sounds by {PACK_CREDIT} ♡</p>
			<ChoiceChips
				label="Sound pack"
				value={draft.soundPack ?? 'default'}
				options={[
					{ value: 'default', label: 'Default', icon: '🎀' },
					...SOUND_PACKS.map((p) => ({
						value: p.id,
						label: p.label,
						icon: store.packsOwned.includes(p.id) ? undefined : '🔒'
					}))
				]}
				onchange={(choice) => {
					if (choice !== 'default' && !store.packsOwned.includes(choice)) {
						store.packNote = `${SOUND_PACKS.find((p) => p.id === choice)?.label} is locked. You can still listen ♡`;
						hearPack(choice);
						return;
					}
					draft.soundPack = choice === 'default' ? undefined : choice;
					setSoundPack(store.packsOwned.length > 0 ? draft.soundPack : undefined);
				}}
			/>
			<div class="row">
				{#each SOUND_PACKS as pack (pack.id)}
					<button class="pill" onclick={() => hearPack(pack.id)} aria-label="Hear {pack.label}">
						▶ {pack.label}
					</button>
				{/each}
			</div>
			{#if offers.length > 0}
				<div class="row" data-testid="pack-offers">
					{#each offers as offer (offer.product)}
						<button
							class="pill strong"
							disabled={store.packBusy}
							onclick={() => store.buyPack(offer.product)}
						>
							Get {offer.label} · {offer.price}
						</button>
					{/each}
				</div>
			{/if}
			{#if missingPrices}
				{#if store.packPrices === undefined}
					<p class="hint" role="status">Loading prices…</p>
				{:else if store.packPrices === 'restricted'}
					<p class="hint" role="status">Purchases aren’t available on this device.</p>
				{:else}
					<p class="hint" role="status">
						{offers.length ? "Couldn't load all prices." : "Couldn't load sound packs."}
					</p>
					<div class="row">
						<button class="pill" disabled={store.packBusy} onclick={() => store.refreshPacks()}>
							Try again
						</button>
					</div>
				{/if}
			{/if}
			<div class="row">
				<button class="pill" disabled={store.packBusy} onclick={() => store.restorePacks()}>
					Restore purchases
				</button>
			</div>
			{#if store.packNote}<p class="hint" role="status">{store.packNote}</p>{/if}
			<p class="hint">
				{#if chosenPack}
					{chosenPack.label}: {chosenPack.blurb}. Tap Test above to hear it.
				{:else}
					Default: the app's own sounds. Tap a pack to hear it first. One-time purchases, no
					subscription ♡
				{/if}
			</p>
		</div>
	{/if}

	{#if isNative()}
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
				<p class="hint ok">
					On ✓ Press "Send a test", then lock your phone: it arrives in 10 seconds.
				</p>
			{:else if store.alertsPermission === 'denied'}
				<p class="hint bad">
					Off. Allow notifications for Dilation timer in your phone's settings.
				</p>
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
