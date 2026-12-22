import { describe, expect, it } from 'vitest';
import { defaultSettings } from './defaults';
import { migrateLog, migrateSettings, normalizeSlot } from './migrate';
import type { LogEntry, Settings } from './types';
import { at } from './arrays';

describe('migrate', () => {
	it('maps clock times to parts of the day', () => {
		expect(normalizeSlot('08:00')).toBe('morning');
		expect(normalizeSlot('20:00')).toBe('evening');
		expect(normalizeSlot('evening')).toBe('evening');
		expect(normalizeSlot(null)).toBeNull();
	});

	it('converts phases that still have times and named steps', () => {
		const legacy = {
			startDate: '2026-01-01',
			phases: [
				{ id: 'a', label: 'A', fromDay: 1, toDay: 7, times: ['09:00'], steps: [] },
				{
					id: 'b',
					label: 'B',
					fromDay: 8,
					toDay: null,
					times: ['08:00', '20:00'],
					steps: [
						{ label: 'Dilator 2', minutes: 10 },
						{ label: 'My special one', minutes: 5 }
					]
				}
			]
		} as unknown as Settings;
		const out = migrateSettings(legacy);
		expect(out.phases.map((p) => p.slots)).toEqual([['daily'], ['morning', 'evening']]);
		expect('times' in at(out.phases, 0)).toBe(false);
		expect(out.switchWindowMinutes).toBe(1);
		const [known, custom] = at(out.phases, 1).steps;
		expect(known!.dilatorId).toBe('d2');
		const created = out.dilators.find((d) => d.id === custom!.dilatorId);
		expect(created?.name).toBe('My special one');
		expect(out.dilators).toHaveLength(7);
	});

	it('renames leeway to switch window, keeping a custom value', () => {
		const custom = migrateSettings({ leewayMinutes: 4 } as unknown as Settings);
		expect(custom.switchWindowMinutes).toBe(4);
		expect('leewayMinutes' in custom).toBe(false);
		const untouchedOldDefault = migrateSettings({ leewayMinutes: 2 } as unknown as Settings);
		expect(untouchedOldDefault.switchWindowMinutes).toBe(1);
		const already = migrateSettings({ switchWindowMinutes: 3 });
		expect(already.switchWindowMinutes).toBe(3);
	});

	it('gives older saves full volume, and keeps a chosen one', () => {
		expect(migrateSettings({ startDate: '2026-01-01' }).volume).toBe(100);
		expect(migrateSettings({ volume: 60 }).volume).toBe(60);
	});

	it('keeps the smart timer on unless it was switched off, and keeps good own values only', () => {
		expect(migrateSettings({ startDate: '2026-01-01' }).smartTimer).toBe(true);
		expect(migrateSettings({ smartTimer: false }).smartTimer).toBe(false);
		expect(migrateSettings({ startDate: '2026-01-01' }).swapCountdown).toBe(true);
		expect(migrateSettings({ swapCountdown: false }).swapCountdown).toBe(false);
		expect(migrateSettings({ startDate: '2026-01-01' }).showSwapTimer).toBe(true);
		expect(migrateSettings({ showSwapTimer: false }).showSwapTimer).toBe(false);
		expect(migrateSettings({ startDate: '2026-01-01' }).ringLikeAlarm).toBe(true);
		expect(migrateSettings({ ringLikeAlarm: false }).ringLikeAlarm).toBe(false);
		expect(migrateSettings({ startDate: '2026-01-01' }).keepGoingOnLast).toBe(false);
		expect(migrateSettings({ keepGoingOnLast: true }).keepGoingOnLast).toBe(true);
		const kept = migrateSettings({
			swapOverrides: { A: { ms: 90_000, since: 5 }, B: { ms: 0, since: 5 } }
		}).swapOverrides;
		expect(kept).toEqual({ A: { ms: 90_000, since: 5 } });
		expect(migrateSettings({ startDate: '2026-01-01' }).swapOverrides).toEqual({});
	});

	it('uses the start screen unless it was switched off', () => {
		expect(migrateSettings({ startDate: '2026-01-01' }).startScreen).toBe(true);
		expect(migrateSettings({ startScreen: false }).startScreen).toBe(false);
		expect(migrateSettings({ startScreen: true }).startScreen).toBe(true);
	});

	it('shows the clock on the start screen unless it was switched off', () => {
		expect(migrateSettings({ startDate: '2026-01-01' }).showStartTimer).toBe(true);
		expect(migrateSettings({ showStartTimer: false }).showStartTimer).toBe(false);
		expect(migrateSettings({ showStartTimer: true }).showStartTimer).toBe(true);
	});

	it('defaults to the bunny, and keeps a chosen kitty', () => {
		expect(migrateSettings({ startDate: '2026-01-01' }).mascot).toBe('bunny');
		expect(migrateSettings({ mascot: 'kitty' }).mascot).toBe('kitty');
		expect(migrateSettings({ mascot: 'dragon' } as never).mascot).toBe('bunny');
	});

	it('updates the old bunny-only finish message but leaves your own alone', () => {
		const old = 'The bunny is doing a happy hop for you 🐰';
		const out = migrateSettings({ messages: { running: [], done: [old, 'my own message'] } });
		expect(out.messages.done).toContain('my own message');
		expect(out.messages.done).not.toContain(old);
		expect(out.messages.done.join(' ')).toContain('{pet}');
	});

	it('converts old log slots', () => {
		const log = [{ id: '1', slot: '08:00' }] as unknown as LogEntry[];
		expect(at(migrateLog(log), 0).slot).toBe('morning');
	});

	it('keeps reminders that were set up, tidies them, and leaves them unset otherwise', () => {
		expect(migrateSettings({}).reminders).toBeUndefined();
		const kept = migrateSettings({
			reminders: { enabled: true, times: { morning: '07:00', evening: 'bad', daily: '09:30' } }
		} as never).reminders;
		expect(kept).toEqual({
			enabled: true,
			times: { morning: '07:00', afternoon: '14:00', evening: '20:00', daily: '09:30' }
		});
	});
});

describe('the order of the dilators in saved settings', () => {
	it('is the order they were saved in', () => {
		const saved = defaultSettings(new Date(2026, 0, 1));
		saved.dilators.reverse();
		const out = migrateSettings(saved);
		expect(out.dilators.map((d) => d.id)).toEqual(saved.dilators.map((d) => d.id));
	});
});

describe('the sound pack in saved settings', () => {
	it('is kept when it is one of ours', () => {
		expect(migrateSettings({ ...defaultSettings(), soundPack: 'meow' }).soundPack).toBe('meow');
	});

	it('is dropped when it is anything else, and not added when there was none', () => {
		const odd = migrateSettings({ ...defaultSettings(), soundPack: 'rainforest' as never });
		expect('soundPack' in odd).toBe(false);
		expect('soundPack' in migrateSettings({ ...defaultSettings() })).toBe(false);
	});

	it('keeps a chosen amount of movement, and leaves out anything else (missing means follow the phone)', () => {
		expect(migrateSettings({ ...defaultSettings(), motion: 'reduced' }).motion).toBe('reduced');
		expect(migrateSettings({ ...defaultSettings(), motion: 'full' }).motion).toBe('full');
		expect('motion' in migrateSettings({ ...defaultSettings(), motion: 'lots' as never })).toBe(
			false
		);
		expect('motion' in migrateSettings({ ...defaultSettings() })).toBe(false);
	});
});
