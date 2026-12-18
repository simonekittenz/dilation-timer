import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRODUCT_IDS } from './packOffers';
import {
	buyProduct,
	loadOwned,
	loadPrices,
	purchasesAvailable,
	restoreOwned,
	setPurchasesForTests,
	type PurchasesPlugin
} from './purchases';

const fake = (over: Partial<PurchasesPlugin> = {}): PurchasesPlugin => ({
	products: () =>
		Promise.resolve({
			products: [
				{ id: PRODUCT_IDS.cute, price: '€2,99' },
				{ id: 'com.example.other', price: '€1,00' },
				{ id: PRODUCT_IDS.both, price: '' }
			]
		}),
	owned: () => Promise.resolve({ ids: [PRODUCT_IDS.meow, 'com.example.other'] }),
	buy: () => Promise.resolve({ result: 'purchased' }),
	restore: () => Promise.resolve({ ids: [PRODUCT_IDS.both] }),
	...over
});

afterEach(() => setPurchasesForTests(undefined));

describe('the purchases', () => {
	it('keeps the price the store wrote, for our products only', async () => {
		setPurchasesForTests(fake());
		expect(await loadPrices()).toEqual({ [PRODUCT_IDS.cute]: '€2,99' });
	});

	it('says what is owned, our products only', async () => {
		setPurchasesForTests(fake());
		expect(await loadOwned()).toEqual([PRODUCT_IDS.meow]);
		expect(await restoreOwned()).toEqual([PRODUCT_IDS.both]);
	});

	it('passes on how a purchase went', async () => {
		for (const result of ['purchased', 'cancelled', 'pending'] as const) {
			setPurchasesForTests(fake({ buy: () => Promise.resolve({ result }) }));
			expect(await buyProduct(PRODUCT_IDS.meow)).toBe(result);
		}
	});

	it('never throws when the App Store cannot be reached', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const down = () => Promise.reject(new Error('offline'));
		setPurchasesForTests(fake({ products: down, owned: down, buy: down, restore: down }));
		expect(await loadPrices()).toEqual({});
		expect(await loadOwned()).toBeNull();
		expect(await restoreOwned()).toBeNull();
		expect(await buyProduct(PRODUCT_IDS.meow)).toBe('failed');
	});

	it('sells nothing without a plugin', async () => {
		setPurchasesForTests(null);
		expect(purchasesAvailable()).toBe(false);
		expect(await loadOwned()).toBeNull();
		expect(await buyProduct(PRODUCT_IDS.meow)).toBe('failed');
	});

	it('has a pretend store for looking at the screen in a browser while developing', async () => {
		expect(purchasesAvailable()).toBe(true);
		expect(await loadOwned()).toEqual([]);
		expect(await loadPrices()).toMatchObject({ [PRODUCT_IDS.both]: '$4.99' });
		expect(await buyProduct(PRODUCT_IDS.cute)).toBe('purchased');
		expect(await restoreOwned()).toEqual([PRODUCT_IDS.cute]);
	});
});
