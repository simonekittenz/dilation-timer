import { NeedsSignIn, PlaceProblem } from './syncEngine';

/**
 * Signing in to Google in the Android app (see android/.../GoogleAuthPlugin.java): Google Play services asks which account and
 * for permission once, and after that hands out tokens without any screen.
 */
export interface GoogleAuthPlugin {
	token(options: { interactive: boolean }): Promise<{ token: string }>;
}

let injected: GoogleAuthPlugin | undefined;
let loaded: Promise<{ plugin: GoogleAuthPlugin }> | null = null;

/** Tests swap in a fake plugin; `undefined` resets. */
export function setGoogleAuthForTests(p: GoogleAuthPlugin | undefined) {
	injected = p;
	loaded = null;
}

// A Capacitor plugin answers to every property name, `then` included, so it is only ever passed around
// inside a little wrapper object (see nativeAudio.ts).
function getPlugin(): Promise<{ plugin: GoogleAuthPlugin }> {
	if (injected) return Promise.resolve({ plugin: injected });
	loaded ??= import('@capacitor/core').then(({ registerPlugin }) => ({
		plugin: registerPlugin<GoogleAuthPlugin>('GoogleAuth')
	}));
	return loaded;
}

export async function androidToken(interactive: boolean): Promise<string> {
	try {
		const { plugin } = await getPlugin();
		return (await plugin.token({ interactive })).token;
	} catch (error) {
		const code = (error as { code?: string } | null)?.code;
		if (code === 'NEEDS_SIGN_IN') throw new NeedsSignIn();
		if (code === 'NO_PLAY_SERVICES') {
			throw new PlaceProblem(
				"Google sign-in isn't available on this phone (it needs Google Play services) ♡"
			);
		}
		if (code === 'CANCELLED') throw new PlaceProblem('The Google sign-in was cancelled ♡');
		throw error;
	}
}
