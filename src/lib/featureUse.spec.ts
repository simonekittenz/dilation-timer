import { describe, expect, it } from 'vitest';
import { featuresInUse, isSyncing } from './featureUse';

const ios = { platform: 'ios', syncing: false } as const;

describe('which optional features are in use', () => {
	it('says off for what was never turned on, and on for what is on unless switched off', () => {
		const flags = featuresInUse({}, ios);
		expect(flags).toMatchObject({
			'Feature.checkin': 'off',
			'Feature.reminders': 'off',
			'Feature.sync': 'off',
			'Feature.ownSwapTimes': 'off',
			'Feature.soundPack': 'off',
			'Feature.smartTimer': 'on',
			'Feature.streak': 'on'
		});
	});

	it('follows the settings', () => {
		const flags = featuresInUse(
			{
				checkin: { on: true, fields: [] },
				reminders: {
					enabled: true,
					times: { daily: '08:00', morning: '08:00', afternoon: '14:00', evening: '20:00' }
				},
				smartTimer: false,
				keepGoingOnLast: true,
				soundPack: 'meow',
				swapOverrides: { 'Soul Source 1': { ms: 60_000, since: 1 } }
			},
			{ platform: 'ios', syncing: true }
		);
		expect(flags).toMatchObject({
			'Feature.checkin': 'on',
			'Feature.reminders': 'on',
			'Feature.sync': 'on',
			'Feature.smartTimer': 'off',
			'Feature.keepGoingOnLast': 'on',
			'Feature.soundPack': 'on',
			'Feature.ownSwapTimes': 'on'
		});
	});

	it('leaves out what only the other phone has', () => {
		expect(Object.keys(featuresInUse({}, ios))).not.toContain('Feature.lockScreenTimer');
		const android = featuresInUse(
			{ lockScreenTimer: false },
			{ platform: 'android', syncing: false }
		);
		expect(android['Feature.lockScreenTimer']).toBe('off');
		expect(android['Feature.ringLikeAlarm']).toBe('on');
		expect(Object.keys(android)).not.toContain('Feature.soundPack');
	});

	it('only ever says on or off, never what the person chose', () => {
		const flags = featuresInUse(
			{ soundPack: 'meow', swapOverrides: { x: { ms: 5, since: 1 } } },
			ios
		);
		for (const value of Object.values(flags)) expect(['on', 'off']).toContain(value);
	});

	it('knows when syncing is on from what the phone remembers', () => {
		expect(isSyncing('{"provider":"icloud","deviceId":"a"}')).toBe(true);
		expect(isSyncing('{"provider":null,"deviceId":"a"}')).toBe(false);
		expect(isSyncing(null)).toBe(false);
		expect(isSyncing('not json')).toBe(false);
	});
});
