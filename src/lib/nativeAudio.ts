import { isNative, nativePlatform } from './platform';
import { packSoundFor } from './soundPacks';
import type { SoundName } from './sounds';
import type { SoundPackId } from './types';

/**
 * The small native plugin that plays the alarm from a sound file while *ducking* other apps'
 * audio (e.g. Spotify gets quieter, then comes back). It exists only inside the iOS/Android app;
 * everywhere else the alarm is played with Web Audio as usual.
 */
export interface AudioDuckingPlugin {
	/** Plays a bundled sound once. Resolves as soon as playback has started. */
	play(options: PackOptions & { sound: SoundName; volume: number }): Promise<void>;
	/**
	 * A small happy sound for a button press: it plays on its own, does not lower other apps' music, does not touch
	 * an alarm that is ringing, and follows media volume even when the ringer is silent.
	 */
	cue(options: PackOptions & { sound: SoundName; volume: number }): Promise<void>;
	/** Plays a sound now and again every `intervalMs` until stop(). */
	loop(
		options: PackOptions & { sound: SoundName; volume: number; intervalMs: number }
	): Promise<void>;
	/** Silences what is playing, at once, or with `fadeMs` by turning it down to nothing first. */
	stop(options?: { fadeMs?: number }): Promise<void>;
	/** iPhone only: keeps the screen from locking itself while a session runs. */
	keepAwake(options: { on: boolean }): Promise<void>;
}

let injected: AudioDuckingPlugin | null | undefined;
let loaded: Promise<{ plugin: AudioDuckingPlugin }> | null = null;
let missing = false;

/** Tests swap in a fake plugin (or `null` to pretend there isn't one); `undefined` resets. */
export function setNativeAudioForTests(p: AudioDuckingPlugin | null | undefined) {
	injected = p;
	loaded = null;
	missing = false;
}

/**
 * The sound packs are a feature of the iPhone app, and they stay switched off until the purchase exists: only a build made
 * with `VITE_SOUND_PACKS=1` has them (see docs/native-apps.md). The development server always shows them, so the screen can
 * be looked at and tested in a browser (nothing plays there).
 */
export const soundPacksAvailable = (): boolean =>
	import.meta.env.DEV || (import.meta.env.VITE_SOUND_PACKS === '1' && nativePlatform() === 'ios');

/** True when the app wrapper's audio plugin should be used instead of Web Audio. */
export function nativeAudioAvailable(): boolean {
	if (missing) return false;
	return injected === undefined ? isNative() : injected !== null;
}

/**
 * The plugin is always passed around inside a little wrapper object. A Capacitor plugin answers
 * to *every* property name, including `then`, so resolving a promise with the bare plugin makes
 * JavaScript call `plugin.then(...)`, which Capacitor reports as "plugin is not implemented".
 */
function getPlugin(): Promise<{ plugin: AudioDuckingPlugin }> {
	if (injected) return Promise.resolve({ plugin: injected });
	loaded ??= import('@capacitor/core').then(({ registerPlugin }) => ({
		plugin: registerPlugin<AudioDuckingPlugin>('AudioDucking')
	}));
	return loaded;
}

function isUnimplemented(error: unknown): boolean {
	const e = error as { code?: string; message?: string } | null;
	return e?.code === 'UNIMPLEMENTED' || /not implemented|not available/i.test(e?.message ?? '');
}

/** Runs a plugin call. false means "it didn't happen, play it with Web Audio instead". */
async function call(run: (p: AudioDuckingPlugin) => Promise<void>): Promise<boolean> {
	if (!nativeAudioAvailable()) return false;
	try {
		const { plugin } = await getPlugin();
		await run(plugin);
		return true;
	} catch (error) {
		// A missing plugin never fixes itself; a one-off failure (e.g. during a phone call) might.
		if (isUnimplemented(error)) missing = true;
		console.warn('Native alarm audio failed, using Web Audio instead.', error);
		return false;
	}
}

/**
 * With a sound pack the plugin also gets which pack and which of its sounds; it plays that file when the app has it
 * and falls back to the app's own sound when it does not.
 */
export interface PackOptions {
	pack?: SoundPackId;
	packSound?: string;
}

const packOptions = (sound: SoundName, pack?: SoundPackId): PackOptions =>
	pack ? { pack, packSound: packSoundFor(sound) } : {};

export const playNative = (sound: SoundName, volume: number, pack?: SoundPackId) =>
	call((p) => p.play({ sound, volume, ...packOptions(sound, pack) }));

export const cueNative = (sound: SoundName, volume: number, pack?: SoundPackId) =>
	call((p) => p.cue({ sound, volume, ...packOptions(sound, pack) }));

export const loopNative = (
	sound: SoundName,
	volume: number,
	intervalMs: number,
	pack?: SoundPackId
) => call((p) => p.loop({ sound, volume, intervalMs, ...packOptions(sound, pack) }));

export const stopNative = (fadeMs?: number) =>
	call((p) => (fadeMs ? p.stop({ fadeMs }) : p.stop()));

/**
 * Keeps the screen on through the iPhone app's own plugin. The web view's wake lock only exists on newer
 * iPhones, and this works on all of them. Android's plugin has no such method, so this is iPhone only
 * and a failure here never turns the alarm plugin off. false means "use the web wake lock instead".
 */
export async function keepAwakeNative(on: boolean): Promise<boolean> {
	if (nativePlatform() !== 'ios' || !nativeAudioAvailable()) return false;
	try {
		const { plugin } = await getPlugin();
		await plugin.keepAwake({ on });
		return true;
	} catch {
		return false;
	}
}
