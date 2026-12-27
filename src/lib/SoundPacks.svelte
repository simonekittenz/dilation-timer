<script lang="ts">
	import { onMount } from 'svelte';
	import { hearPack } from './alarm';
	import type { SoundPackId } from './types';
	import ChoiceChips from '#lib/ChoiceChips.svelte';
	import { offersFor, pricedOffers } from '#lib/packOffers.ts';
	import { PACK_CREDIT, SOUND_PACKS } from '#lib/soundPacks.ts';
	import { store } from '#lib/store.svelte.ts';

	let {
		value,
		onchange,
		hasTestAbove = true
	}: {
		value: SoundPackId | undefined;
		onchange: (pack: SoundPackId | undefined) => void;
		hasTestAbove?: boolean;
	} = $props();
	onMount(() => void store.refreshPacks());
	const chosenPack = $derived(SOUND_PACKS.find((p) => p.id === value));
	const offers = $derived(pricedOffers(store.packsOwned, store.packPrices));
	const missingPrices = $derived(offers.length < offersFor(store.packsOwned).length);
</script>

<div class="block" data-testid="sound-packs">
	<span class="label">Sound packs</span>
	<p class="hint">The same alarms in another voice. Sounds by {PACK_CREDIT} ♡</p>
	<ChoiceChips
		label="Sound pack"
		value={value ?? 'default'}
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
			onchange(choice === 'default' ? undefined : choice);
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
			{chosenPack.label}: {chosenPack.blurb}.
			{#if hasTestAbove}Tap Test above to hear it.{/if}
		{:else}
			Default: the app's own sounds. Tap a pack to hear it first. One-time purchases, no
			subscription ♡
		{/if}
	</p>
</div>
