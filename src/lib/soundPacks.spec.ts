import { describe, expect, it } from 'vitest';
import {
	PACK_CREDIT,
	PACK_SOUNDS,
	SOUND_PACKS,
	cleanSoundPack,
	packFile,
	packFileForNotification,
	packSoundFor
} from './soundPacks';
import { SOUND_NAMES } from './sounds';

describe("what plays for each of the app's sounds", () => {
	it('has a pack sound for every sound the app plays', () => {
		for (const name of SOUND_NAMES) expect(PACK_SOUNDS).toContain(packSoundFor(name));
	});

	it('uses the swap sound for the switch alarm, the finish sound for the fanfare and the start sound for the buttons', () => {
		expect(packSoundFor('ping')).toBe('swap');
		expect(packSoundFor('fanfare')).toBe('finish');
		expect([packSoundFor('start'), packSoundFor('go'), packSoundFor('switched')]).toEqual([
			'start',
			'start',
			'start'
		]);
	});

	it('uses the short ten-seconds sound for the small repeated ones, so they stay gentle', () => {
		expect([packSoundFor('chime'), packSoundFor('nudge'), packSoundFor('ping-single')]).toEqual([
			't10',
			't10',
			't10'
		]);
	});
});

describe('where the files are in the app', () => {
	it('puts each pack in its own folder, as a CAF file', () => {
		expect(packFile('meow', 'swap')).toBe('public/packs/meow/swap.caf');
		expect(packFile('cute', 't10')).toBe('public/packs/cute/t10.caf');
	});

	it('names one file for each kind of locked-screen notification', () => {
		expect(packFileForNotification('meow', 'switch')).toBe('public/packs/meow/swap.caf');
		expect(packFileForNotification('meow', 'nudge')).toBe('public/packs/meow/t10.caf');
		expect(packFileForNotification('cute', 'done')).toBe('public/packs/cute/finish.caf');
		expect(packFileForNotification('cute', 'reminder')).toBe('public/packs/cute/start.caf');
	});
});

describe('the packs', () => {
	it('say who made the sounds', () => {
		expect(PACK_CREDIT).toBe('Hio Uwu');
	});

	it('are listed once each, with a name and a line about them', () => {
		expect(new Set(SOUND_PACKS.map((p) => p.id)).size).toBe(SOUND_PACKS.length);
		for (const pack of SOUND_PACKS) {
			expect(pack.label.length).toBeGreaterThan(0);
			expect(pack.blurb.length).toBeGreaterThan(0);
		}
	});

	it('only keep a saved pack that is one of them', () => {
		expect(cleanSoundPack('meow')).toBe('meow');
		expect(cleanSoundPack('cute')).toBe('cute');
		for (const bad of [undefined, null, '', 'default', 'Meow', 3, {}])
			expect(cleanSoundPack(bad)).toBeUndefined();
	});
});
