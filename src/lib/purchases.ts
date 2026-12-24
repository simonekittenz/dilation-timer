import { nativePlatform } from './platform';
import { reportError, signal } from './telemetry';
import type { ProductId } from './packOffers';
import { ALL_PRODUCTS } from './packOffers';

/**
 * The small native plugin that talks to the App Store (StoreKit 2) about the sound packs. It only exists inside the iPhone
 * app; nowhere else is anything sold. The app keeps no record of purchases: Apple does, and the phone is asked what it owns. When
 * the store fails, the error's words are reported (see telemetry.ts), and a finished purchase is counted without saying what.
 */
export interface PurchasesPlugin {
	/** The products with the price as the store shows it for this person ("$2.99", "€2,99"). */
	products(options: { ids: string[] }): Promise<{ products: { id: string; price: string }[] }>;
	/** The products owned right now (also works without a connection). */
	owned(): Promise<{ ids: string[] }>;
	/** `pending` is an "Ask to Buy" that a parent has not answered yet. */
	buy(options: { id: string }): Promise<{ result: 'purchased' | 'cancelled' | 'pending' }>;
	/** Asks the App Store about everything this Apple account has bought, and returns what is owned. */
	restore(): Promise<{ ids: string[] }>;
}

let injected: PurchasesPlugin | null | undefined;
let loaded: Promise<{ plugin: PurchasesPlugin }> | null = null;

/** Tests swap in a fake plugin (or `null` to pretend there isn't one); `undefined` resets. */
export function setPurchasesForTests(p: PurchasesPlugin | null | undefined) {
	injected = p;
	loaded = null;
}

/** A pretend store for looking at the screen in a browser while developing. Nothing is bought for real. */
function devStore(): PurchasesPlugin {
	const prices: Record<string, string> = {};
	let bought: string[] = [];
	for (const id of ALL_PRODUCTS) prices[id] = id.endsWith('.both') ? '$4.99' : '$2.99';
	return {
		products: ({ ids }) =>
			Promise.resolve({ products: ids.map((id) => ({ id, price: prices[id] ?? '' })) }),
		owned: () => Promise.resolve({ ids: bought }),
		buy: ({ id }) => {
			bought = [...bought, id];
			return Promise.resolve({ result: 'purchased' });
		},
		restore: () => Promise.resolve({ ids: bought })
	};
}

/** Packs are sold in the iPhone app only (and shown with a pretend store in development). */
export function purchasesAvailable(): boolean {
	if (injected !== undefined) return injected !== null;
	return import.meta.env.DEV || nativePlatform() === 'ios';
}

// A Capacitor plugin answers to every property name, `then` included, so it is only ever passed around
// inside a little wrapper object (see nativeAudio.ts).
function getPlugin(): Promise<{ plugin: PurchasesPlugin }> {
	if (injected) return Promise.resolve({ plugin: injected });
	loaded ??=
		import.meta.env.DEV && nativePlatform() !== 'ios'
			? Promise.resolve({ plugin: devStore() })
			: import('@capacitor/core').then(({ registerPlugin }) => ({
					plugin: registerPlugin<PurchasesPlugin>('Purchases')
				}));
	return loaded;
}

const known = (ids: string[]): ProductId[] => ALL_PRODUCTS.filter((p) => ids.includes(p));

/** Never throws: when the store can't be reached, nothing is for sale and nothing new is owned. */
async function ask<T>(
	where: string,
	fallback: T,
	task: (p: PurchasesPlugin) => Promise<T>
): Promise<T> {
	if (!purchasesAvailable()) return fallback;
	try {
		const { plugin } = await getPlugin();
		return await task(plugin);
	} catch (error) {
		console.warn('The App Store could not be reached.', error);
		reportError(error, `purchases.${where}`);
		return fallback;
	}
}

export const loadPrices = (): Promise<Partial<Record<ProductId, string>>> =>
	ask('products', {}, async (p) => {
		const { products } = await p.products({ ids: [...ALL_PRODUCTS] });
		// the App Store answering with fewer products than asked for is what a product that is not on sale yet looks like
		if (products.length < ALL_PRODUCTS.length) {
			reportError(
				new Error(`The App Store knows ${products.length} of ${ALL_PRODUCTS.length} products`),
				'purchases.products',
				{ missing: ALL_PRODUCTS.filter((id) => !products.some((x) => x.id === id)).join(',') }
			);
		}
		return Object.fromEntries(
			products.filter((x) => known([x.id]).length > 0 && x.price).map((x) => [x.id, x.price])
		);
	});

/** The products owned, or `null` when the store could not be asked (so what was known before stays). */
export const loadOwned = (): Promise<ProductId[] | null> =>
	ask<ProductId[] | null>('owned', null, async (p) => known((await p.owned()).ids));

export const restoreOwned = (): Promise<ProductId[] | null> =>
	ask<ProductId[] | null>('restore', null, async (p) => known((await p.restore()).ids));

export type BuyResult = 'purchased' | 'cancelled' | 'pending' | 'failed';

export const buyProduct = (id: ProductId): Promise<BuyResult> =>
	ask<BuyResult>('buy', 'failed', async (p) => {
		const { result } = await p.buy({ id });
		if (result === 'purchased') signal('Purchase.completed');
		return result;
	});
