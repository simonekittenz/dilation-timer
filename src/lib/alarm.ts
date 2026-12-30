import {
	cueNative,
	keepAwakeNative,
	loopNative,
	nativeAudioAvailable,
	playNative,
	stopNative
} from './nativeAudio';
import {
	ALARM_INTERVAL_MS,
	CELEBRATE_TIMES,
	FANFARE_GAP,
	FANFARE_LENGTH,
	NOTES,
	PING_GAP,
	buildChain,
	chimeScore,
	fanfareScore,
	goScore,
	nudgeScore,
	pingScore,
	playScore,
	startScore,
	switchedScore,
	type Note,
	type SoundName
} from './sounds';
import type { SoundPackId } from './types';

// these used to live here; other code and tests still import them from this module
export { CELEBRATE_TIMES, FANFARE_GAP, NOTES, PING_GAP };

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

let ctx: AudioContext | null = null;
/** Everything plays into `bus`: lowpass -> limiter -> master volume -> speakers. */
let bus: AudioNode | null = null;
let master: GainNode | null = null;
let volume = 1;
/** The sound pack in use (iPhone app), or none: the app's own sounds. */
let pack: SoundPackId | undefined;
let loop: ReturnType<typeof setInterval> | null = null;
/** True while the app wrapper's native alarm loop is running. */
let nativeLooping = false;
/**
 * False while the app is in the background or the screen is locked. Then the phone's notification
 * alerts do the alerting (see notifications.ts), so the in-app sounds stay quiet instead of ringing
 * at the same time.
 */
let appActive = true;
let wakeLock: WakeLockSentinel | null = null;
const baseTitle = 'Dilation timer';
let titleFlash: ReturnType<typeof setInterval> | null = null;

/**
 * Must run inside a real tap/click so the browser allows sound.
 * On iPhone, Web Audio is muted by the silent switch unless the page declares a "playback"
 * audio session (iOS 17+), so we set that here too.
 */
export function unlock() {
	if (typeof window === 'undefined') return;
	// In the app, sound comes from the native plugin. Touching Web Audio here could make the web
	// view claim the audio session and pause the user's music for nothing.
	if (nativeAudioAvailable()) return;
	try {
		const session = (navigator as AudioSessionNavigator).audioSession;
		if (session && session.type !== 'playback') session.type = 'playback';
	} catch {
		// older browsers don't have it
	}
	if (!ctx) {
		try {
			ctx = new AudioContext();
		} catch {
			return;
		}
		buildGraph(ctx);
	}
	if (ctx.state === 'running') return;
	void ctx.resume();
	// A silent one-sample blip inside the gesture is what finally unlocks iOS.
	const blip = ctx.createBufferSource();
	blip.buffer = ctx.createBuffer(1, 1, 22050);
	blip.connect(ctx.destination);
	blip.start(0);
}

function buildGraph(c: AudioContext) {
	const chain = buildChain(c, volume);
	bus = chain.bus;
	master = chain.master;
}

/** 0 (silent) to 1 (full), from the Settings volume slider. */
export function setVolume(v: number) {
	volume = Math.min(1, Math.max(0, v));
	if (master) master.gain.value = volume;
}

/** Which pack of sounds the iPhone app plays, or none. Anywhere else the app's own sounds play, whatever this says. */
export function setSoundPack(id: SoundPackId | undefined) {
	pack = id;
}

/** One sound of a pack, so it can be heard before it is chosen (iPhone app only). */
export function hearPack(id: SoundPackId) {
	unlock();
	if (volume > 0 && nativeAudioAvailable()) void playNative('ping', volume, id);
}

/** True once sound is allowed to play (false before the first tap, or if the phone interrupted it). */
export function soundReady(): boolean {
	return nativeAudioAvailable() || (!!ctx && ctx.state === 'running');
}

function schedule(notes: Note[], startAt: number) {
	if (ctx && bus) playScore(ctx, bus, notes, startAt);
}

function ready(): boolean {
	if (!ctx) return false;
	if (ctx.state !== 'running') void ctx.resume();
	return true;
}

/**
 * Plays a named sound: through the native plugin when running inside the app, otherwise (or if
 * the plugin isn't there) with Web Audio via `web`.
 */
function sound(name: SoundName, web: () => void) {
	// Volume 0 means no sound at all: don't even play silence, which would still lower other apps' music.
	if (volume <= 0 || !appActive) return;
	if (nativeAudioAvailable()) {
		void playNative(name, volume, pack).then((played) => {
			if (!played) web();
		});
		return;
	}
	web();
}

/**
 * Like `sound`, for the small happy sounds of the big buttons: in the app they are played as a quiet cue (see
 * AudioDuckingPlugin.cue), so they follow media volume without lowering anyone's music.
 */
function cue(name: SoundName, web: () => void) {
	if (volume <= 0 || !appActive) return;
	if (nativeAudioAvailable()) {
		void cueNative(name, volume, pack).then((played) => {
			if (!played) web();
		});
		return;
	}
	web();
}

function webPlay(notes: Note[]) {
	const context = ctx;
	if (context && ready()) schedule(notes, context.currentTime);
}

/** Single clear note, e.g. "10 seconds left". */
export function chime() {
	navigator.vibrate?.(80);
	sound('chime', () => webPlay(chimeScore()));
}

/** Short bright two-note ping, repeated: "your timer just ended, time to switch". */
export function ping(times = 3) {
	// buzz-buzz, pause, buzz-buzz, ... in step with the sound
	const buzz = Array.from({ length: times }, () => [120, 60, 120, PING_GAP * 1000 - 300]).flat();
	navigator.vibrate?.(buzz.slice(0, -1));
	sound(times === 1 ? 'ping-single' : 'ping', () => webPlay(pingScore(times)));
}

function webNudge() {
	if (!ready()) return;
	navigator.vibrate?.([150, 80, 150]);
	webPlay(nudgeScore());
}

/** How long the "all done" screen stays up: the whole fanfare plus a moment to enjoy it. */
export const CELEBRATE_MS = Math.round(
	((CELEBRATE_TIMES - 1) * FANFARE_GAP + FANFARE_LENGTH + 1) * 1000
);

/** How long the fanfare takes to fade away when the finish button is pressed. */
export const CELEBRATION_FADE_MS = 350;

/** The Web Audio fanfare that is playing, so it can be turned down; null when it is not (or the app's file plays it). */
let celebration: GainNode | null = null;
/** True from the start of a fanfare until it is faded out (a fanfare that played to its end leaves it set; fading it is harmless). */
let celebrating = false;

function webCelebrate(times: number) {
	const context = ctx;
	if (!context || !bus || !ready()) return;
	const own = context.createGain();
	own.connect(bus);
	celebration = own;
	playScore(context, own, fanfareScore(times), context.currentTime);
}

/** Happy fanfare for the end of a session, played three times. */
export function celebrate(times = CELEBRATE_TIMES) {
	const unit = [150, 80, 150, 80, 400, FANFARE_GAP * 1000 - 860];
	navigator.vibrate?.(
		Array.from({ length: times }, () => unit)
			.flat()
			.slice(0, -1)
	);
	celebrating = true;
	// the bundled fanfare file is the standard three plays
	if (times === CELEBRATE_TIMES) sound('fanfare', () => webCelebrate(times));
	else webCelebrate(times);
}

/**
 * The finish button was pressed while the fanfare is still going: turn it down quickly instead of letting it play on
 * (or cutting it off). Nothing happens when no fanfare was started.
 */
export function fadeOutCelebration() {
	if (!celebrating) return;
	celebrating = false;
	if (nativeAudioAvailable()) void stopNative(CELEBRATION_FADE_MS);
	if (ctx && celebration) {
		const level = celebration.gain;
		const now = ctx.currentTime;
		level.setValueAtTime(1, now);
		level.linearRampToValueAtTime(0, now + CELEBRATION_FADE_MS / 1000);
	}
	celebration = null;
}

/** Pressing "Start session": a little rising sparkle. */
export function cueStart() {
	navigator.vibrate?.(20);
	cue('start', () => webPlay(startScore()));
}

/** Pressing "Go!": the timer starts, with a happy little trill. */
export function cueGo() {
	navigator.vibrate?.([20, 40, 20]);
	cue('go', () => webPlay(goScore()));
}

/** Pressing "I switched": a soft bloop-bip. */
export function cueSwitched() {
	navigator.vibrate?.(20);
	cue('switched', () => webPlay(switchedScore()));
}

/** One ping, so moving the volume slider lets you hear the new level. */
export function previewSound() {
	unlock();
	ping(1);
}

/** Try the switch ping and reminder. Leaving the sound check can cancel the pending reminder. */
export function testSound() {
	unlock();
	ping();
	const reminder = setTimeout(() => sound('nudge', webNudge), 3 * PING_GAP * 1000 + 300);
	return () => clearTimeout(reminder);
}

/** Repeats until stopAlarm(). Idempotent. */
export function startAlarm(message: string) {
	if (volume > 0 && appActive && !loop && !nativeLooping) {
		if (nativeAudioAvailable()) {
			nativeLooping = true;
			void loopNative('nudge', volume, ALARM_INTERVAL_MS, pack).then((started) => {
				if (started || !nativeLooping) return;
				nativeLooping = false; // the plugin wasn't usable after all: use Web Audio
				startWebLoop();
			});
		} else {
			startWebLoop();
		}
	}
	if (!titleFlash) {
		let on = false;
		titleFlash = setInterval(() => {
			on = !on;
			document.title = on ? `⏰ ${message}` : baseTitle;
		}, 800);
	}
}

function startWebLoop() {
	webNudge();
	loop = setInterval(webNudge, ALARM_INTERVAL_MS);
}

/** Tells the alarm whether the app is in front. Going to the background silences any alarm loop. */
export function setAppActive(active: boolean) {
	appActive = active;
	if (active) return;
	if (nativeLooping) {
		nativeLooping = false;
		void stopNative();
	}
	if (loop) clearInterval(loop);
	loop = null;
}

export function stopAlarm() {
	if (nativeLooping) {
		nativeLooping = false;
		void stopNative();
	}
	if (loop) clearInterval(loop);
	if (titleFlash) clearInterval(titleFlash);
	loop = titleFlash = null;
	if (typeof document !== 'undefined') document.title = baseTitle;
}

export async function keepAwake(on: boolean) {
	if (await keepAwakeNative(on)) return;
	try {
		if (on && !wakeLock && 'wakeLock' in navigator) {
			wakeLock = await navigator.wakeLock.request('screen');
			wakeLock.addEventListener('release', () => (wakeLock = null));
		} else if (!on && wakeLock) {
			await wakeLock.release();
			wakeLock = null;
		}
	} catch {
		// wake lock is best-effort
	}
}
