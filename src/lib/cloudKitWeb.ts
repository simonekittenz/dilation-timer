import { NeedsSignIn } from './syncEngine';

// CloudKit JS is loaded only for people who choose iCloud, never as part of the initial page.
interface RecordPage {
	hasErrors: boolean;
	continuationMarker?: string;
	records: {
		recordName: string;
		recordChangeTag: string;
		fields: { payload: { value: { downloadURL: string } } };
	}[];
}

interface Container {
	setUpAuth(): Promise<{ userRecordName: string } | null>;
	whenUserSignsIn(): Promise<unknown>;
	privateCloudDatabase: {
		performQuery(
			query: { recordType: string },
			options: { continuationMarker?: string }
		): Promise<RecordPage>;
		saveRecords(record: {
			recordType: string;
			recordName: string;
			recordChangeTag?: string;
			fields: { payload: { value: Blob } };
		}): Promise<RecordPage>;
	};
}

interface Apple {
	configure(options: {
		containers: {
			containerIdentifier: string;
			environment: string;
			apiTokenAuth: { apiToken: string; persist: boolean };
		}[];
	}): void;
	getDefaultContainer(): Container;
}

const recordType = 'TimerSync';
let loading: Promise<Container> | undefined;

async function load(): Promise<Container> {
	const apple = () => (window as Window & { CloudKit?: Apple }).CloudKit;
	if (!apple()) {
		await new Promise<void>((resolve, reject) => {
			const tag = document.createElement('script');
			tag.src = 'https://cdn.apple-cloudkit.com/ck/2/cloudkit.js';
			tag.onload = () => resolve();
			tag.onerror = () => reject(new Error('Could not load iCloud'));
			document.head.append(tag);
		});
	}
	const kit = apple();
	if (!kit) throw new Error('CloudKit unavailable');
	kit.configure({
		containers: [
			{
				containerIdentifier: 'iCloud.com.simonekittenz.dilationtimer',
				environment: import.meta.env.VITE_CLOUDKIT_ENVIRONMENT,
				apiTokenAuth: { apiToken: import.meta.env.VITE_CLOUDKIT_API_TOKEN, persist: true }
			}
		]
	});
	return kit.getDefaultContainer();
}

function container() {
	loading ??= load().catch((error) => {
		loading = undefined;
		throw error;
	});
	return loading;
}

/** Apple renders its own button here so the popup opens directly from a user gesture. */
export async function signIn(): Promise<string | null> {
	const dialog = document.createElement('dialog');
	dialog.className = 'icloud-auth';
	const title = document.createElement('h2');
	title.textContent = 'Sign in to iCloud';
	dialog.setAttribute('aria-label', 'Sign in to iCloud');
	const button = document.createElement('div');
	button.id = 'apple-sign-in-button';
	const cancel = document.createElement('button');
	cancel.textContent = 'Cancel';
	cancel.onclick = () => dialog.close();
	dialog.append(title, button, cancel);
	document.body.append(dialog);
	try {
		const kit = await container();
		if (await kit.setUpAuth()) return null;
		const closed = new Promise<string>((resolve) => {
			dialog.onclose = () => resolve('iCloud sign-in cancelled ♡');
		});
		dialog.showModal();
		return await Promise.race([kit.whenUserSignsIn().then(() => null), closed]);
	} catch {
		return "Couldn't sign in to iCloud. Please try again ♡";
	} finally {
		dialog.remove();
	}
}

// Reuse the change tag from this round's query. Never overwrite a concurrent edit or
// write the merge to a different Apple account if sign-in changed during the round.
let snapshot: { account: string; tags: Map<string, string> } | undefined;

async function download(url: string) {
	const response = await fetch(url.replace('${f}', 'history.json'), {
		cache: 'no-store',
		credentials: 'omit'
	});
	if (!response.ok) throw new Error('Could not download iCloud data');
	return response.text();
}

export async function list(): Promise<string[]> {
	snapshot = undefined;
	const kit = await container();
	const user = await kit.setUpAuth();
	if (!user) throw new NeedsSignIn();
	const tags = new Map<string, string>();
	const files: string[] = [];
	let marker: string | undefined;
	do {
		const page = await kit.privateCloudDatabase.performQuery(
			{ recordType },
			marker ? { continuationMarker: marker } : {}
		);
		if (page.hasErrors) throw new Error('Could not read private iCloud records');
		for (const record of page.records) {
			tags.set(record.recordName, record.recordChangeTag);
			files.push(await download(record.fields.payload.value.downloadURL));
		}
		marker = page.continuationMarker;
	} while (marker);
	snapshot = { account: user.userRecordName, tags };
	return files;
}

export async function write(recordName: string, text: string): Promise<void> {
	const kit = await container();
	const user = await kit.setUpAuth();
	if (!user || !snapshot || snapshot.account !== user.userRecordName) throw new NeedsSignIn();
	const recordChangeTag = snapshot.tags.get(recordName);
	const result = await kit.privateCloudDatabase.saveRecords({
		recordType,
		recordName,
		...(recordChangeTag ? { recordChangeTag } : {}),
		fields: { payload: { value: new Blob([text], { type: 'application/json' }) } }
	});
	if (result.hasErrors || !result.records.length)
		throw new Error('Could not save private iCloud record');
}
