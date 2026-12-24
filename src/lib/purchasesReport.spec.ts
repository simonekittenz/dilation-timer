import { afterEach, expect, it, vi } from 'vitest';
import { PRODUCT_IDS } from './packOffers';
import { buyProduct, loadPrices, setPurchasesForTests, type PurchasesPlugin } from './purchases';
import { reportError, signal } from './telemetry';

vi.mock('./telemetry', () => ({ reportError: vi.fn(), signal: vi.fn() }));

const plugin = (over: Partial<PurchasesPlugin> = {}): PurchasesPlugin => ({
	products: () => Promise.resolve({ products: [{ id: PRODUCT_IDS.cute, price: '€2,99' }] }),
	owned: () => Promise.resolve({ ids: [] }),
	buy: () => Promise.resolve({ result: 'purchased' }),
	restore: () => Promise.resolve({ ids: [] }),
	...over
});

afterEach(() => {
	setPurchasesForTests(undefined);
	vi.clearAllMocks();
});

it('says which products the App Store does not know, as that is what a product not yet on sale looks like', async () => {
	setPurchasesForTests(plugin());
	await loadPrices();
	expect(reportError).toHaveBeenCalledTimes(1);
	const [error, where, extra] = vi.mocked(reportError).mock.calls[0] ?? [];
	expect(String(error)).toContain('knows 1 of 3 products');
	expect(where).toBe('purchases.products');
	expect(String(extra?.missing)).toContain(PRODUCT_IDS.meow);
	expect(String(extra?.missing)).not.toContain(PRODUCT_IDS.cute);
});

it('reports what went wrong with the store, in its own words', async () => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	setPurchasesForTests(
		plugin({ buy: () => Promise.reject(new Error('The purchase did not go through: nope [SK 2]')) })
	);
	expect(await buyProduct(PRODUCT_IDS.meow)).toBe('failed');
	expect(reportError).toHaveBeenCalledWith(expect.any(Error), 'purchases.buy');
	expect(signal).not.toHaveBeenCalled();
});

it('counts a purchase that went through, without saying what was bought', async () => {
	setPurchasesForTests(plugin());
	expect(await buyProduct(PRODUCT_IDS.meow)).toBe('purchased');
	expect(signal).toHaveBeenCalledWith('Purchase.completed');
	setPurchasesForTests(plugin({ buy: () => Promise.resolve({ result: 'cancelled' }) }));
	await buyProduct(PRODUCT_IDS.meow);
	expect(signal).toHaveBeenCalledTimes(1);
});
