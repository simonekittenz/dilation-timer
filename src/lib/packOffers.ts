import { SOUND_PACKS } from './soundPacks';
import type { SoundPackId } from './types';

/** The App Store products (in-app purchases, non-consumable), made in App Store Connect. The ids can never change. */
export const PRODUCT_IDS = {
	cute: 'com.simonekittenz.dilationtimer.pack.cute',
	meow: 'com.simonekittenz.dilationtimer.pack.meow',
	both: 'com.simonekittenz.dilationtimer.pack.both'
} as const;

export type ProductId = (typeof PRODUCT_IDS)[SoundPackId | 'both'];
export type PackPrices = Partial<Record<ProductId, string>>;

export const ALL_PRODUCTS: readonly ProductId[] = Object.values(PRODUCT_IDS);

/** What each product unlocks. */
const UNLOCKS: Record<ProductId, readonly SoundPackId[]> = {
	[PRODUCT_IDS.cute]: ['cute'],
	[PRODUCT_IDS.meow]: ['meow'],
	[PRODUCT_IDS.both]: ['cute', 'meow']
};

/** Which packs are yours, given the products bought (or restored). Ids that are not ours are ignored. */
export function packsOwned(bought: readonly string[]): SoundPackId[] {
	return SOUND_PACKS.map((p) => p.id).filter((id) =>
		ALL_PRODUCTS.some((product) => bought.includes(product) && UNLOCKS[product].includes(id))
	);
}

/** The pack to play: the one chosen, but only when it is yours. */
export function usablePack(
	chosen: SoundPackId | undefined,
	owned: readonly SoundPackId[]
): SoundPackId | undefined {
	return chosen && owned.includes(chosen) ? chosen : undefined;
}

export interface Offer {
	product: ProductId;
	label: string;
}

/**
 * What can still be bought. Apple gives no credit for a pack already owned, so "Both packs" is only offered to someone who
 * owns neither: with one pack in hand the offer is just the other pack on its own.
 */
export function offersFor(owned: readonly SoundPackId[]): Offer[] {
	const missing = SOUND_PACKS.filter((p) => !owned.includes(p.id));
	const single = missing.map((p) => ({ product: PRODUCT_IDS[p.id], label: p.label }));
	return missing.length === SOUND_PACKS.length
		? [...single, { product: PRODUCT_IDS.both, label: 'Both packs' }]
		: single;
}

/** A missing price never becomes a button, even when just one product is unavailable. */
export function pricedOffers(
	owned: readonly SoundPackId[],
	prices: PackPrices | 'restricted' | undefined
) {
	if (!prices || prices === 'restricted') return [];
	return offersFor(owned).flatMap((offer) => {
		const price = prices[offer.product];
		return price?.trim() ? [{ ...offer, price }] : [];
	});
}

/** Whether everything this product unlocks is among the packs that are owned. */
export const unlocked = (product: ProductId, owned: readonly SoundPackId[]): boolean =>
	UNLOCKS[product].every((pack) => owned.includes(pack));
