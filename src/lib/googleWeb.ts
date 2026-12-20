import { DRIVE_SCOPE } from './drive';
import { NeedsSignIn, PlaceProblem } from './syncEngine';

/**
 * Signing in to Google on the website, to reach the app's own folder in the person's Drive. Google's sign-in script is only
 * loaded when the person asks for it, so the website makes no request to Google for anyone who never turns syncing on. The
 * token it gives lasts about an hour and cannot be renewed without a tap, so after that "Sync now" asks again.
 */
interface TokenResponse {
	access_token?: string;
	expires_in?: number | string;
	error?: string;
}
interface TokenClient {
	requestAccessToken(options?: { prompt?: string }): void;
}
interface GoogleIdentity {
	accounts: {
		oauth2: {
			initTokenClient(config: {
				client_id: string;
				scope: string;
				callback: (response: TokenResponse) => void;
				error_callback: (error: { type?: string }) => void;
			}): TokenClient;
		};
	};
}

const SCRIPT = 'https://accounts.google.com/gsi/client';
/** A token with less than this left is not used. */
const SPARE_MS = 60_000;

let script: Promise<GoogleIdentity> | null = null;
let current: { value: string; until: number } | null = null;

/** Tests start from nothing. */
export function forgetGoogleWebForTests() {
	script = null;
	current = null;
}

function loadScript(): Promise<GoogleIdentity> {
	script ??= new Promise<GoogleIdentity>((resolve, reject) => {
		const have = (window as Window & { google?: GoogleIdentity }).google;
		if (have?.accounts?.oauth2) return resolve(have);
		const tag = document.createElement('script');
		tag.src = SCRIPT;
		tag.async = true;
		tag.onload = () => {
			const loaded = (window as Window & { google?: GoogleIdentity }).google;
			if (loaded?.accounts?.oauth2) resolve(loaded);
			else reject(new PlaceProblem("Google's sign-in could not be loaded ♡"));
		};
		tag.onerror = () => {
			script = null;
			reject(new PlaceProblem("Couldn't reach Google. Check your connection and try again ♡"));
		};
		document.head.append(tag);
	});
	return script;
}

/** A token for the Drive folder: the one still good, or (when the person asked) one from Google's sign-in window. */
export async function webToken(clientId: string, interactive: boolean): Promise<string> {
	if (current && Date.now() < current.until - SPARE_MS) return current.value;
	if (!interactive) throw new NeedsSignIn();
	const google = await loadScript();
	return new Promise<string>((resolve, reject) => {
		const client = google.accounts.oauth2.initTokenClient({
			client_id: clientId,
			scope: DRIVE_SCOPE,
			callback: (response) => {
				if (!response.access_token) {
					return reject(new PlaceProblem('Google did not give access to the Drive folder ♡'));
				}
				current = {
					value: response.access_token,
					until: Date.now() + Number(response.expires_in ?? 3600) * 1000
				};
				resolve(current.value);
			},
			error_callback: (error) =>
				reject(
					new PlaceProblem(
						error.type === 'popup_closed'
							? 'The Google window was closed before signing in ♡'
							: "The Google window couldn't open. Allow pop-ups for this site, then try again ♡"
					)
				)
		});
		// '' asks nothing more than needed: the account chooser only shows the first time
		client.requestAccessToken({ prompt: '' });
	});
}
