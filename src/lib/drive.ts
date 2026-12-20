import { NeedsSignIn, PlaceProblem, type SyncProvider } from './syncEngine';

/**
 * Google Drive as a place to sync to: one file per phone in the app's own hidden folder in the person's Drive (`appDataFolder`,
 * the only thing the `drive.appdata` permission allows; the rest of their Drive cannot be seen). It talks to Drive's web API with
 * an access token that the website or the Android app gets (see googleWeb.ts, googleAndroid.ts, docs/sync.md).
 */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const PREFIX = 'dilation-timer-sync-';
const nameFor = (deviceId: string) => `${PREFIX}${deviceId}.json`;

export interface DriveAccess {
	/** An access token. `interactive`: the person asked for this, so a sign-in screen may be shown. Throws `NeedsSignIn` when it cannot do without one. */
	token(interactive: boolean): Promise<string>;
	/** For tests. */
	fetch?: typeof fetch;
}

function checked(response: Response): Response {
	if (response.status === 401) throw new NeedsSignIn();
	if (response.status === 403) {
		throw new PlaceProblem(
			'Google Drive said no. Allow Dilation timer to keep its own files in your Drive, then try again ♡'
		);
	}
	if (!response.ok) throw new Error(`Google Drive answered ${response.status}`);
	return response;
}

type DriveFile = { id: string; name: string };

/** The few things Drive's web API is asked, with the sign-in and the checking of answers done. */
function driveCalls(access: DriveAccess) {
	const doFetch = access.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

	async function send(url: string, init: RequestInit = {}): Promise<Response> {
		const token = await access.token(false);
		const headers = {
			...(init.headers as Record<string, string> | undefined),
			Authorization: `Bearer ${token}`
		};
		return checked(await doFetch(url, { ...init, headers }));
	}

	/** Every sync file in the app's folder. */
	async function files(): Promise<DriveFile[]> {
		const found: DriveFile[] = [];
		let page = '';
		do {
			const query = new URLSearchParams({
				spaces: 'appDataFolder',
				pageSize: '100',
				fields: 'nextPageToken,files(id,name)',
				q: `name contains '${PREFIX}'`
			});
			if (page) query.set('pageToken', page);
			const body = (await (await send(`${API}/files?${query}`)).json()) as {
				files?: DriveFile[];
				nextPageToken?: string;
			};
			found.push(...(body.files ?? []).filter((f) => f.name.startsWith(PREFIX)));
			page = body.nextPageToken ?? '';
		} while (page);
		return found;
	}

	/** Makes a new file in the app's folder, and gives its id. */
	async function create(name: string, text: string): Promise<string | undefined> {
		const boundary = `dilation-timer-${Math.random().toString(36).slice(2)}`;
		const meta = JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'application/json' });
		const body =
			`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
			`--${boundary}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${boundary}--`;
		const response = await send(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
			method: 'POST',
			headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
			body
		});
		return ((await response.json()) as { id?: string }).id;
	}

	const read = async (id: string) => (await send(`${API}/files/${id}?alt=media`)).text();

	const replace = (id: string, text: string) =>
		send(`${UPLOAD}/files/${id}?uploadType=media`, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: text
		});

	return { files, create, read, replace };
}

export function createDriveProvider(access: DriveAccess): SyncProvider {
	const drive = driveCalls(access);
	/** The Drive id of each file by its name, so a file is replaced and not made again. */
	const ids = new Map<string, string>();

	async function make(name: string, text: string) {
		const id = await drive.create(name, text);
		if (id) ids.set(name, id);
	}

	return {
		id: 'gdrive',
		label: 'Google Drive',
		problem: async () => {
			try {
				await access.token(true);
				return null;
			} catch (error) {
				return error instanceof PlaceProblem
					? error.message
					: "Couldn't sign in to Google Drive. Please try again ♡";
			}
		},
		list: async () => {
			const found = await drive.files();
			ids.clear();
			for (const f of found) ids.set(f.name, f.id);
			return Promise.all(found.map((f) => drive.read(f.id)));
		},
		write: async (deviceId, text) => {
			const name = nameFor(deviceId);
			const known = ids.get(name) ?? (await drive.files()).find((f) => f.name === name)?.id;
			if (!known) return make(name, text);
			try {
				await drive.replace(known, text);
				ids.set(name, known);
			} catch (error) {
				// the file was deleted from Drive since: make it again
				if (!(error instanceof Error) || !error.message.endsWith('404')) throw error;
				ids.delete(name);
				await make(name, text);
			}
		}
	};
}
