import { nativePlatform } from './platform';
import { reportError, signal } from './telemetry';
import type { PackPrices, ProductId } from './packOffers';
import { ALL_PRODUCTS } from './packOffers';

/**
 * The small native plugin that talks to the App Store (StoreKit 2) about the sound packs. It only exists inside the iPhone
 * app; nowhere else is anything sold. The app keeps no record of purchases: Apple does, and the phone is asked what it owns. When
 * the store fails, the error's words are reported (see telemetry.ts), and a finished purchase is counted without saying what.
 */
export interface PurchasesPlugin {
	/** The products with the price as the store shows it for this person ("$2.99", "€2,99"). */
	products(options: {
		ids: string[];
	}): Promise<{ products: { id: string; price: string }[]; restricted?: boolean }>;
	/** The products owned right now (also works without a connection). */
	owned(): Promise<{ ids: string[]; skipped?: string[] }>;
	/** `pending` is an "Ask to Buy" that a parent has not answered yet. */
	buy(options: { id: string }): Promise<{ result: 'purchased' | 'cancelled' | 'pending' }>;
	/** Asks the App Store about everything this Apple account has bought, and returns what is owned. */
	restore(): Promise<{ ids: string[]; skipped?: string[] }>;
	/** What the phone says about its App Store, for an error report. Older builds of the app don't have it. */
	diagnose?(): Promise<Diagnosis>;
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

/** What the iPhone says about itself that tells one kind of purchase problem from another. */
interface Diagnosis {
	canMakePayments?: boolean;
	/** The App Store's country, like "NL". */
	storefront?: string;
	/** "production", "sandbox" (TestFlight) or "xcode". */
	environment?: string;
	appVersion?: string;
}

async function diagnosis(): Promise<Record<string, string | number>> {
	try {
		const { plugin } = await getPlugin();
		const d = (await plugin.diagnose?.()) ?? {};
		return Object.fromEntries(
			Object.entries({
				canMakePayments: d.canMakePayments === undefined ? undefined : String(d.canMakePayments),
				storefront: d.storefront,
				environment: d.environment,
				appStoreVersion: d.appVersion
			}).filter((e): e is [string, string] => typeof e[1] === 'string')
		);
	} catch {
		return {};
	}
}

/** Tells the developer, with what the phone says about its App Store (it is asked only when something is wrong). */
async function report(error: unknown, where: string, extra: Record<string, string | number> = {}) {
	reportError(error, `purchases.${where}`, { ...(await diagnosis()), ...extra });
}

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
		signal(`Purchase.${where}Failed`);
		await report(error, where);
		return fallback;
	}
}

/** Purchases the App Store lists but the app can't use: ones it does not know, refunded ones, ones that did not verify. */
async function noteOddOnes(where: string, ids: string[], skipped: string[] = []) {
	const unknown = ids.filter((id) => !known([id]).length);
	if (unknown.length) {
		await report(new Error('The App Store lists products this app does not know'), where, {
			unknown: unknown.join(',')
		});
	}
	if (skipped.length) {
		await report(new Error(`Some purchases do not count: ${skipped.join('; ')}`), where);
	}
}

export const loadPrices = (): Promise<PackPrices | 'restricted'> =>
	ask<PackPrices | 'restricted'>('products', {}, async (p) => {
		const { products, restricted } = await p.products({ ids: [...ALL_PRODUCTS] });
		if (restricted) return 'restricted';
		const prices: PackPrices = {};
		for (const id of ALL_PRODUCTS) {
			const product = products.find(
				(x) => x.id === id && typeof x.price === 'string' && x.price.trim()
			);
			if (product) prices[id] = product.price;
		}
		const missing = ALL_PRODUCTS.filter((id) => !prices[id]);
		if (missing.length) {
			signal('Packs.unavailable');
			await report(
				new Error(
					`The App Store priced ${ALL_PRODUCTS.length - missing.length} of ${ALL_PRODUCTS.length} products`
				),
				'products',
				{ missing: missing.join(',') }
			);
		} else {
			signal('Packs.shown');
		}
		return prices;
	});

/** The products owned, or `null` when the store could not be asked (so what was known before stays). */
export const loadOwned = (): Promise<ProductId[] | null> =>
	ask<ProductId[] | null>('owned', null, async (p) => {
		const { ids, skipped } = await p.owned();
		await noteOddOnes('owned', ids, skipped);
		return known(ids);
	});

export const restoreOwned = (): Promise<ProductId[] | null> =>
	ask<ProductId[] | null>('restore', null, async (p) => {
		const { ids, skipped } = await p.restore();
		await noteOddOnes('restore', ids, skipped);
		signal(known(ids).length ? 'Purchase.restored' : 'Purchase.restoreEmpty');
		return known(ids);
	});

export type BuyResult = 'purchased' | 'cancelled' | 'pending' | 'failed';

export const buyProduct = (id: ProductId): Promise<BuyResult> =>
	ask<BuyResult>('buy', 'failed', async (p) => {
		signal('Purchase.started');
		const { result } = await p.buy({ id });
		signal(
			{
				purchased: 'Purchase.completed',
				cancelled: 'Purchase.cancelled',
				pending: 'Purchase.pending'
			}[result]
		);
		return result;
	});

/** A purchase went through but the product is not among what the App Store says is owned afterwards. */
export const reportNotOwned = (product: ProductId): Promise<void> =>
	report(new Error('Purchased, but the App Store does not list it as owned'), 'afterBuy', {
		product
	});
