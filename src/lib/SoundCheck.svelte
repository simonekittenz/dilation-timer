<script lang="ts">
	import { onDestroy } from 'svelte';
	import { previewSound, setVolume, testSound } from './alarm';
	import LockedAlerts from './LockedAlerts.svelte';
	import { soundPacksAvailable } from './nativeAudio';
	import { isNative } from './platform';
	import SoundPacks from './SoundPacks.svelte';
	import { store } from './store.svelte';

	let volume = $derived(store.settings.volume);
	let tested = $state(false);
	let expanded = $state(false);
	let cancelTest: (() => void) | undefined;

	onDestroy(() => cancelTest?.());

	function test() {
		cancelTest?.();
		cancelTest = testSound();
		tested = true;
	}
</script>

<div role="status">
	{#if volume === 0}
		<p>Sounds are off. Your timers will still show.</p>
	{:else if tested}
		<strong>Did you hear it?</strong>
		<p class="muted">
			{#if isNative()}
				Turn up the volume while it plays. Check headphones or Bluetooth.
			{:else}
				Unmute this tab and turn up your media volume.
			{/if}
		</p>
	{:else}
		<p class="muted">Try the ping that tells you to switch, then a little reminder ♡</p>
	{/if}
</div>
<label>
	Alarm volume · {volume === 0 ? 'Off' : `${volume}%`}
	<input
		type="range"
		min="0"
		max="100"
		step="5"
		aria-label="Alarm volume"
		value={volume}
		oninput={(e) => {
			volume = e.currentTarget.valueAsNumber;
			setVolume(volume / 100);
		}}
		onchange={(e) => {
			cancelTest?.();
			store.updateSettings({
				...$state.snapshot(store.settings),
				volume: e.currentTarget.valueAsNumber
			});
			previewSound();
		}}
	/>
</label>
<button class="btn" disabled={volume === 0} onclick={test}>Test sound</button>
{#if isNative() || soundPacksAvailable()}
	<div class="settings">
		<div class="panel">
			{#if isNative()}
				<details>
					<summary>Test locked-screen alerts</summary>
					<LockedAlerts settingsVolumeOff={volume === 0} />
				</details>
			{/if}
			{#if soundPacksAvailable()}
				<details data-testid="more-sound-options" bind:open={expanded}>
					<summary>More sound options</summary>
					{#if expanded}
						<SoundPacks
							value={store.settings.soundPack}
							onchange={(soundPack) => {
								cancelTest?.();
								store.updateSettings({ ...$state.snapshot(store.settings), soundPack });
							}}
						/>
					{/if}
				</details>
			{/if}
		</div>
	</div>
{/if}

<style>
	.settings,
	label,
	input {
		width: 100%;
		min-width: 0;
	}
	.settings {
		text-align: left;
	}
	label {
		display: grid;
		font-weight: 700;
	}
	input {
		height: 2.75rem;
		accent-color: var(--accent-strong);
	}
</style>
