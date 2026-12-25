import { NeedsSignIn, PlaceProblem } from './syncEngine';

/**
 * Google Play services on Android and a system authentication session on iPhone.
 */
export interface GoogleAuthPlugin {
	token(options: { interactive: boolean; clientId?: string }): Promise<{ token: string }>;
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

export async function nativeToken(interactive: boolean, clientId?: string): Promise<string> {
	try {
		const { plugin } = await getPlugin();
		return (await plugin.token({ interactive, clientId })).token;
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
