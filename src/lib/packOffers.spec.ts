import { describe, expect, it } from 'vitest';
import { PRODUCT_IDS, offersFor, packsOwned, usablePack } from './packOffers';

describe('packsOwned', () => {
	it('owns nothing before anything is bought', () => {
		expect(packsOwned([])).toEqual([]);
	});

	it('owns a pack by buying it', () => {
		expect(packsOwned([PRODUCT_IDS.meow])).toEqual(['meow']);
		expect(packsOwned([PRODUCT_IDS.cute])).toEqual(['cute']);
	});

	it('owns both packs by buying the bundle', () => {
		expect(packsOwned([PRODUCT_IDS.both])).toEqual(['cute', 'meow']);
	});

	it('owns each pack once, however it came', () => {
		expect(packsOwned([PRODUCT_IDS.meow, PRODUCT_IDS.both, PRODUCT_IDS.cute])).toEqual([
			'cute',
			'meow'
		]);
	});

	it('ignores ids that are not ours', () => {
		expect(packsOwned(['com.example.other', ''])).toEqual([]);
	});
});

describe('usablePack', () => {
	it('plays the chosen pack only when it is yours', () => {
		expect(usablePack('meow', ['meow'])).toBe('meow');
		expect(usablePack('meow', ['cute'])).toBeUndefined();
		expect(usablePack('meow', [])).toBeUndefined();
	});

	it('plays the app’s own sounds when no pack is chosen', () => {
		expect(usablePack(undefined, ['cute', 'meow'])).toBeUndefined();
	});
});

describe('offersFor', () => {
	it('offers each pack and the bundle to someone who has neither', () => {
		expect(offersFor([]).map((o) => o.product)).toEqual([
			PRODUCT_IDS.cute,
			PRODUCT_IDS.meow,
			PRODUCT_IDS.both
		]);
	});

	it('offers only the other pack to someone who has one, never the bundle', () => {
		expect(offersFor(['cute']).map((o) => o.product)).toEqual([PRODUCT_IDS.meow]);
		expect(offersFor(['meow']).map((o) => o.product)).toEqual([PRODUCT_IDS.cute]);
	});

	it('offers nothing to someone who has both', () => {
		expect(offersFor(['cute', 'meow'])).toEqual([]);
	});
});
