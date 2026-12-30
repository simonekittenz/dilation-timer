import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioDuckingPlugin } from './nativeAudio';
import { at } from './arrays';

const oscillators: number[] = [];
let contexts = 0;

class FakeAudioContext {
	state = 'running';
	currentTime = 10;
	destination = {};
	constructor() {
		contexts++;
	}
	resume() {}
	createGain() {
		const param = {
			setValueAtTime() {},
			linearRampToValueAtTime() {},
			exponentialRampToValueAtTime() {},
			value: 1
		};
		return { gain: param, connect: (n: unknown) => n };
	}
	createBiquadFilter() {
		return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect: (n: unknown) => n };
	}
	createDynamicsCompressor() {
		const p = () => ({ value: 0 });
		return {
			threshold: p(),
			knee: p(),
			ratio: p(),
			attack: p(),
			release: p(),
			connect: (n: unknown) => n
		};
	}
	createOscillator() {
		return {
			type: '',
			frequency: { value: 0 },
			connect: (n: unknown) => n,
			start(this: { frequency: { value: number } }) {
				oscillators.push(this.frequency.value);
			},
			stop() {}
		};
	}
}

function fakePlugin() {
	return {
		play: vi.fn<AudioDuckingPlugin['play']>(async () => {}),
		cue: vi.fn<AudioDuckingPlugin['cue']>(async () => {}),
		loop: vi.fn<AudioDuckingPlugin['loop']>(async () => {}),
		stop: vi.fn<AudioDuckingPlugin['stop']>(async () => {}),
		keepAwake: vi.fn<AudioDuckingPlugin['keepAwake']>(async () => {})
	};
}

const settle = () => new Promise((r) => setTimeout(r, 0));

async function load(plugin: ReturnType<typeof fakePlugin> | null) {
	vi.resetModules();
	const native = await import('./nativeAudio');
	native.setNativeAudioForTests(plugin);
	const alarm = await import('./alarm');
	return { alarm, native };
}

describe('alarm inside the iOS/Android app (native plugin)', () => {
	beforeEach(() => {
		oscillators.length = 0;
		contexts = 0;
		vi.stubGlobal('window', {});
		vi.stubGlobal('document', { title: '' });
		vi.stubGlobal('AudioContext', FakeAudioContext);
		vi.spyOn(console, 'warn').mockImplementation(() => {});
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('plays each sound through the plugin, not Web Audio', async () => {
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		alarm.setVolume(0.4);
		alarm.chime();
		alarm.ping();
		alarm.ping(1);
		alarm.celebrate();
		await settle();
		expect(plugin.play.mock.calls.map(([o]) => o.sound)).toEqual([
			'chime',
			'ping',
			'ping-single',
			'fanfare'
		]);
		expect(plugin.play.mock.calls.every(([o]) => o.volume === 0.4)).toBe(true);
		expect(oscillators).toEqual([]);
		expect(contexts).toBe(0);
	});

	it('fades the fanfare out through the plugin, only while it is still playing', async () => {
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		alarm.fadeOutCelebration();
		await settle();
		expect(plugin.stop).not.toHaveBeenCalled(); // no fanfare yet
		alarm.celebrate();
		alarm.fadeOutCelebration();
		alarm.fadeOutCelebration();
		await settle();
		expect(plugin.stop.mock.calls).toEqual([[{ fadeMs: alarm.CELEBRATION_FADE_MS }]]);
	});

	it('tests the switch and reminder at the chosen volume, unless setup has moved on', async () => {
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		vi.useFakeTimers();
		try {
			alarm.setVolume(0.45);
			const cancel = alarm.testSound();
			cancel();
			await vi.advanceTimersByTimeAsync(5000);
			expect(plugin.play).toHaveBeenCalledTimes(1);
			alarm.testSound();
			await vi.advanceTimersByTimeAsync(5000);
			expect(plugin.play.mock.calls.map(([o]) => [o.sound, o.volume])).toEqual([
				['ping', 0.45],
				['ping', 0.45],
				['nudge', 0.45]
			]);
		} finally {
			vi.useRealTimers();
		}
	});

	it('plays the small happy sounds as quiet cues: not the alarm player, and not Web Audio', async () => {
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		alarm.setVolume(0.6);
		alarm.cueStart();
		alarm.cueGo();
		alarm.cueSwitched();
		await settle();
		expect(plugin.cue.mock.calls.map(([o]) => o)).toEqual([
			{ sound: 'start', volume: 0.6 },
			{ sound: 'go', volume: 0.6 },
			{ sound: 'switched', volume: 0.6 }
		]);
		// the alarm player (which lowers other music and ignores silent mode) is left alone
		expect(plugin.play).not.toHaveBeenCalled();
		expect(plugin.loop).not.toHaveBeenCalled();
		expect(contexts).toBe(0);
	});

	it('the happy sounds follow the volume setting and stay quiet while the app is away', async () => {
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		alarm.setVolume(0);
		alarm.cueStart();
		alarm.setVolume(1);
		alarm.setAppActive(false);
		alarm.cueGo();
		await settle();
		expect(plugin.cue).not.toHaveBeenCalled();
	});

	it('falls back to Web Audio for a happy sound if the plugin cannot play it', async () => {
		const plugin = fakePlugin();
		plugin.cue.mockRejectedValue(new Error('no'));
		const { alarm } = await load(plugin);
		alarm.unlock();
		alarm.cueGo();
		await settle();
		expect(plugin.cue).toHaveBeenCalledTimes(1);
	});

	it('does not touch Web Audio at all, so the web view cannot grab the audio session', async () => {
		const { alarm } = await load(fakePlugin());
		alarm.unlock();
		expect(contexts).toBe(0);
		expect(alarm.soundReady()).toBe(true); // no "tap to turn sound on" banner in the app
	});

	it('loops the alarm natively once, and stops it', async () => {
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		alarm.startAlarm('Switch to Dilator 2');
		alarm.startAlarm('Switch to Dilator 2');
		await settle();
		expect(plugin.loop).toHaveBeenCalledTimes(1);
		expect(at(plugin.loop.mock.calls, 0)[0]).toMatchObject({ sound: 'nudge', intervalMs: 8000 });
		alarm.stopAlarm();
		await settle();
		expect(plugin.stop).toHaveBeenCalledTimes(1);
		alarm.stopAlarm();
		await settle();
		expect(plugin.stop).toHaveBeenCalledTimes(1); // nothing was looping, nothing to stop
	});

	it('falls back to Web Audio if the plugin was never installed', async () => {
		const plugin = fakePlugin();
		plugin.play.mockRejectedValue(
			Object.assign(new Error('not implemented'), { code: 'UNIMPLEMENTED' })
		);
		const { alarm, native } = await load(plugin);
		alarm.ping();
		await settle();
		expect(native.nativeAudioAvailable()).toBe(false); // a missing plugin stays missing
		// the next tap unlocks Web Audio, and from then on sounds play there
		alarm.unlock();
		expect(contexts).toBe(1);
		alarm.ping();
		await settle();
		expect(oscillators.length).toBe(6);
		expect(plugin.play).toHaveBeenCalledTimes(1);
	});

	it('keeps using the plugin after a one-off failure (e.g. during a phone call)', async () => {
		const plugin = fakePlugin();
		plugin.play.mockRejectedValueOnce(new Error('AVAudioSession is busy'));
		const { alarm, native } = await load(plugin);
		alarm.ping();
		await settle();
		expect(native.nativeAudioAvailable()).toBe(true);
		alarm.ping();
		await settle();
		expect(plugin.play).toHaveBeenCalledTimes(2);
	});

	it('switches the looping alarm to Web Audio if the plugin cannot loop', async () => {
		vi.useFakeTimers();
		try {
			const plugin = fakePlugin();
			plugin.loop.mockRejectedValue(Object.assign(new Error('nope'), { code: 'UNIMPLEMENTED' }));
			const { alarm } = await load(plugin);
			alarm.startAlarm('x');
			await vi.advanceTimersByTimeAsync(0);
			alarm.unlock(); // a later tap unlocks Web Audio
			await vi.advanceTimersByTimeAsync(8100); // one full repeat of the nudge
			expect(plugin.loop).toHaveBeenCalledTimes(1);
			expect(oscillators.length).toBeGreaterThan(0);
			alarm.stopAlarm();
		} finally {
			vi.useRealTimers();
		}
	});

	it("never treats the plugin like a promise (Capacitor's real plugin objects answer to `then`)", async () => {
		const calls: string[] = [];
		// like Capacitor's plugin proxy: every property is a "native method", including `then`
		const capacitorLike = new Proxy(
			{},
			{
				get(_, name: string) {
					return (options?: unknown) => {
						if (name === 'then') {
							throw new Error(
								'the plugin was used as a promise: Capacitor would say "not implemented"'
							);
						}
						calls.push(`${name}:${JSON.stringify(options)}`);
						return Promise.resolve();
					};
				}
			}
		) as unknown as ReturnType<typeof fakePlugin>;
		const { alarm, native } = await load(capacitorLike);
		alarm.ping();
		alarm.startAlarm('x');
		await settle();
		expect(native.nativeAudioAvailable()).toBe(true);
		expect(calls).toEqual([
			'play:{"sound":"ping","volume":1}',
			'loop:{"sound":"nudge","volume":1,"intervalMs":8000}'
		]);
		alarm.stopAlarm();
	});

	it('with the volume at 0 it plays nothing, and does not lower other apps for a silent sound', async () => {
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		alarm.setVolume(0);
		alarm.chime();
		alarm.ping();
		alarm.celebrate();
		alarm.startAlarm('x');
		await settle();
		expect(plugin.play).not.toHaveBeenCalled();
		expect(plugin.loop).not.toHaveBeenCalled();
		alarm.stopAlarm();
		await settle();
		expect(plugin.stop).not.toHaveBeenCalled();
	});

	it('while the app is in the background the in-app sounds stay quiet (the phone alerts instead)', async () => {
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		alarm.startAlarm('x');
		await settle();
		expect(plugin.loop).toHaveBeenCalledTimes(1);
		alarm.setAppActive(false);
		await settle();
		expect(plugin.stop).toHaveBeenCalled(); // a loop already running is stopped
		plugin.play.mockClear();
		plugin.loop.mockClear();
		alarm.ping();
		alarm.chime();
		alarm.celebrate();
		alarm.startAlarm('x');
		await settle();
		expect(plugin.play).not.toHaveBeenCalled();
		expect(plugin.loop).not.toHaveBeenCalled();
		alarm.setAppActive(true);
		alarm.ping();
		await settle();
		expect(plugin.play).toHaveBeenCalled();
	});
});

describe('keeping the screen on in the iPhone app', () => {
	afterEach(() => vi.unstubAllGlobals());

	const onPlatform = (platform: string) =>
		vi.stubGlobal('window', {
			Capacitor: { getPlatform: () => platform, isNativePlatform: () => platform !== 'web' }
		});

	it('asks the native plugin on iPhone, and leaves the web wake lock alone', async () => {
		onPlatform('ios');
		const request = vi.fn();
		vi.stubGlobal('navigator', { wakeLock: { request } });
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		await alarm.keepAwake(true);
		await alarm.keepAwake(false);
		expect(plugin.keepAwake.mock.calls).toEqual([[{ on: true }], [{ on: false }]]);
		expect(request).not.toHaveBeenCalled();
	});

	it('uses the web wake lock on Android, whose plugin has no such method', async () => {
		onPlatform('android');
		const release = vi.fn();
		const request = vi.fn(async () => ({ addEventListener() {}, release }));
		vi.stubGlobal('navigator', { wakeLock: { request } });
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		await alarm.keepAwake(true);
		expect(plugin.keepAwake).not.toHaveBeenCalled();
		expect(request).toHaveBeenCalledWith('screen');
	});

	it('falls back to the web wake lock if the iPhone plugin is too old, without losing the alarm', async () => {
		onPlatform('ios');
		const request = vi.fn(async () => ({ addEventListener() {}, release() {} }));
		vi.stubGlobal('navigator', { wakeLock: { request } });
		const plugin = fakePlugin();
		plugin.keepAwake.mockRejectedValue({ code: 'UNIMPLEMENTED' });
		const { alarm, native } = await load(plugin);
		await alarm.keepAwake(true);
		expect(request).toHaveBeenCalledWith('screen');
		expect(native.nativeAudioAvailable()).toBe(true);
	});
});

describe('a sound pack in the iPhone app', () => {
	beforeEach(() => {
		vi.stubGlobal('window', {});
		vi.stubGlobal('document', { title: '' });
		vi.stubGlobal('AudioContext', FakeAudioContext);
		vi.spyOn(console, 'warn').mockImplementation(() => {});
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("tells the plugin which pack, and which of its sounds stands in for each of the app's", async () => {
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		alarm.setVolume(1);
		alarm.setSoundPack('meow');
		alarm.chime();
		alarm.ping();
		alarm.celebrate();
		alarm.cueStart();
		alarm.cueGo();
		alarm.cueSwitched();
		alarm.startAlarm('Switch');
		await settle();
		expect(plugin.play.mock.calls.map(([o]) => [o.sound, o.pack, o.packSound])).toEqual([
			['chime', 'meow', 't10'],
			['ping', 'meow', 'swap'],
			['fanfare', 'meow', 'finish']
		]);
		expect(plugin.cue.mock.calls.map(([o]) => [o.sound, o.pack, o.packSound])).toEqual([
			['start', 'meow', 'start'],
			['go', 'meow', 'start'],
			['switched', 'meow', 'start']
		]);
		expect(plugin.loop.mock.calls.map(([o]) => [o.sound, o.pack, o.packSound])).toEqual([
			['nudge', 'meow', 't10']
		]);
	});

	it('sends nothing extra without a pack, or after the pack is turned off', async () => {
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		alarm.setVolume(1);
		alarm.ping();
		alarm.setSoundPack('cute');
		alarm.setSoundPack(undefined);
		alarm.ping(1);
		await settle();
		expect(plugin.play.mock.calls.map(([o]) => o)).toEqual([
			{ sound: 'ping', volume: 1 },
			{ sound: 'ping-single', volume: 1 }
		]);
	});

	it('lets a pack be heard before it is chosen, with the swap sound', async () => {
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		alarm.setVolume(0.5);
		alarm.hearPack('cute');
		await settle();
		expect(plugin.play.mock.calls.map(([o]) => o)).toEqual([
			{ sound: 'ping', volume: 0.5, pack: 'cute', packSound: 'swap' }
		]);
	});

	it('stays quiet when the volume is off', async () => {
		const plugin = fakePlugin();
		const { alarm } = await load(plugin);
		alarm.setVolume(0);
		alarm.hearPack('meow');
		await settle();
		expect(plugin.play).not.toHaveBeenCalled();
	});
});
