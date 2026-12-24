import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pricedOffers, PRODUCT_IDS } from './packOffers';
import {
	buyProduct,
	loadOwned,
	loadPrices,
	reportNotOwned,
	restoreOwned,
	setPurchasesForTests,
	type PurchasesPlugin
} from './purchases';
import { reportError, signal } from './telemetry';

vi.mock('./telemetry', () => ({ reportError: vi.fn(), signal: vi.fn() }));

const ALL = [PRODUCT_IDS.cute, PRODUCT_IDS.meow, PRODUCT_IDS.both].map((id) => ({
	id,
	price: '€1'
}));
const plugin = (over: Partial<PurchasesPlugin> = {}): PurchasesPlugin => ({
	products: () => Promise.resolve({ products: ALL }),
	owned: () => Promise.resolve({ ids: [] }),
	buy: () => Promise.resolve({ result: 'purchased' }),
	restore: () => Promise.resolve({ ids: [] }),
	...over
});
const signals = () => vi.mocked(signal).mock.calls.map((c) => c[0]);
const reported = () => vi.mocked(reportError).mock.calls;

beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));
afterEach(() => {
	setPurchasesForTests(undefined);
	vi.clearAllMocks();
});

it('says which products the App Store does not know, as that is what a product not yet on sale looks like', async () => {
	setPurchasesForTests(
		plugin({
			products: () => Promise.resolve({ products: [{ id: PRODUCT_IDS.cute, price: '€2,99' }] })
		})
	);
	await loadPrices();
	expect(reported()).toHaveLength(1);
	const [error, where, extra] = reported()[0] ?? [];
	expect(String(error)).toContain('priced 1 of 3 products');
	expect(where).toBe('purchases.products');
	expect(String(extra?.missing)).toContain(PRODUCT_IDS.meow);
	expect(String(extra?.missing)).not.toContain(PRODUCT_IDS.cute);
	expect(signals()).toEqual(['Packs.unavailable']);
});

it('only offers eligible packs with a real price even if Apple returned three rows', async () => {
	setPurchasesForTests(
		plugin({
			products: async () => ({
				products: [
					{ id: PRODUCT_IDS.cute, price: '€2,99' },
					{ id: PRODUCT_IDS.meow, price: '  ' },
					{ id: PRODUCT_IDS.cute, price: '€2,99' }
				]
			})
		})
	);
	const prices = await loadPrices();
	expect(pricedOffers([], prices)).toEqual([
		{ product: PRODUCT_IDS.cute, label: 'Cute noises', price: '€2,99' }
	]);
	expect(pricedOffers(['cute'], prices)).toEqual([]);
	expect(signals()).toEqual(['Packs.unavailable']);
	expect(reported()[0]?.[2]?.missing).toBe(`${PRODUCT_IDS.meow},${PRODUCT_IDS.both}`);
});

it('distinguishes a payment restriction from a missing catalog and keeps restore available', async () => {
	setPurchasesForTests(
		plugin({
			products: async () => ({ restricted: true, products: [] }),
			restore: async () => ({ ids: [PRODUCT_IDS.meow] })
		})
	);
	const prices = await loadPrices();
	expect(prices).toBe('restricted');
	expect(pricedOffers([], prices)).toEqual([]);
	expect(reported()).toHaveLength(0);
	expect(await restoreOwned()).toEqual([PRODUCT_IDS.meow]);
});

it('counts the packs being shown when the App Store knows all of them', async () => {
	setPurchasesForTests(plugin());
	expect(Object.keys(await loadPrices())).toHaveLength(3);
	expect(reported()).toHaveLength(0);
	expect(signals()).toEqual(['Packs.shown']);
});

it('reports what went wrong with the store in its own words, with what the phone says about its App Store', async () => {
	setPurchasesForTests(
		plugin({
			buy: () => Promise.reject(new Error('The purchase did not go through: nope [SK 2]')),
			diagnose: () =>
				Promise.resolve({
					canMakePayments: false,
					storefront: 'NL',
					environment: 'production',
					appVersion: '2.0'
				})
		})
	);
	expect(await buyProduct(PRODUCT_IDS.meow)).toBe('failed');
	expect(reported()).toEqual([
		[
			expect.any(Error),
			'purchases.buy',
			{
				canMakePayments: 'false',
				storefront: 'NL',
				environment: 'production',
				appStoreVersion: '2.0'
			}
		]
	]);
	expect(signals()).toEqual(['Purchase.started', 'Purchase.buyFailed']);
});

it('still reports when the phone cannot say anything about its App Store (an older build of the app)', async () => {
	setPurchasesForTests(
		plugin({
			owned: () => Promise.reject(new Error('down')),
			diagnose: () => Promise.reject(new Error('no'))
		})
	);
	expect(await loadOwned()).toBeNull();
	expect(reported()).toEqual([[expect.any(Error), 'purchases.owned', {}]]);
});

it('counts every way a purchase can end, without saying what was bought', async () => {
	for (const result of ['purchased', 'cancelled', 'pending'] as const) {
		setPurchasesForTests(plugin({ buy: () => Promise.resolve({ result }) }));
		await buyProduct(PRODUCT_IDS.meow);
	}
	expect(signals()).toEqual([
		'Purchase.started',
		'Purchase.completed',
		'Purchase.started',
		'Purchase.cancelled',
		'Purchase.started',
		'Purchase.pending'
	]);
});

it('reports products the App Store lists that the app does not know, and purchases that do not count', async () => {
	setPurchasesForTests(
		plugin({
			owned: () =>
				Promise.resolve({
					ids: [PRODUCT_IDS.cute, 'com.example.other'],
					skipped: [`${PRODUCT_IDS.meow}: not verified (bad)`]
				}),
			restore: () => Promise.resolve({ ids: [PRODUCT_IDS.both] })
		})
	);
	expect(await loadOwned()).toEqual([PRODUCT_IDS.cute]);
	expect(reported().map((r) => [String(r[0]), r[2]])).toEqual([
		[
			'Error: The App Store lists products this app does not know',
			{ unknown: 'com.example.other' }
		],
		[expect.stringContaining('Some purchases do not count: ' + PRODUCT_IDS.meow), {}]
	]);
	expect(await restoreOwned()).toEqual([PRODUCT_IDS.both]);
	expect(signals()).toEqual(['Purchase.restored']);
});

it('counts a restore that found nothing, and says when a purchase did not show up as owned', async () => {
	setPurchasesForTests(plugin());
	await restoreOwned();
	expect(signals()).toEqual(['Purchase.restoreEmpty']);
	await reportNotOwned(PRODUCT_IDS.cute);
	expect(reported()).toEqual([
		[expect.any(Error), 'purchases.afterBuy', { product: PRODUCT_IDS.cute }]
	]);
});
