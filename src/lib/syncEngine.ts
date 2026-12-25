import {
	buildSyncFile,
	fingerprint,
	mergeSync,
	stableJson,
	parseSyncFile,
	type MergeResult,
	type SyncFile,
	type SyncState
} from './syncMerge';

/**
 * Where the files are kept: a folder of the person's own (iCloud Drive, Google Drive), with one file per phone. A provider only
 * lists and writes text; everything about what the text means is in syncMerge.ts.
 */
export interface SyncProvider {
	id: string;
	label: string;
	/** A new storage format needs a first upload even if the history hasn't changed. */
	storageVersion?: string;
	/**
	 * Called when the person asks (turning syncing on, "Sync now"): checks that the place can be used, and signs in if that takes
	 * a screen. Says what stops it in words for the person, or null when nothing does.
	 */
	problem?(): Promise<string | null>;
	/** The text of every file in the folder, this phone's own included. */
	list(): Promise<string[]>;
	/** Writes (or replaces) this phone's own file. */
	write(deviceId: string, text: string): Promise<void>;
}

/** The place wants the person to sign in again (a sign-in that ran out, or was taken away). Only a tap can fix it. */
export class NeedsSignIn extends Error {
	constructor() {
		super('Sign in again');
	}
}

/** Something the person can fix, said in words for them. */
export class PlaceProblem extends Error {}

export interface SyncRun {
	deviceId: string;
	state: SyncState;
	/** What this phone's file said the last time it was written (see `fingerprint`), or null when never. */
	lastWritten: string | null;
	/** A session is running: only the history is merged. */
	keepSettings: boolean;
	now: number;
	/** Called with the merged state when it differs from what this phone had, before anything is written. */
	apply: (merged: MergeResult) => void;
}

export interface SyncOutcome {
	merged: MergeResult;
	/** Files from other phones that could not be used, and how many of them are from a newer version of the app. */
	skipped: number;
	newer: number;
	/** What this phone's file says now. */
	written: string;
	wroteFile: boolean;
}

/**
 * One round of syncing: read the other phones' files, merge them into this phone's data, then write this phone's file if its
 * content changed. Nothing is changed on this phone when the folder cannot be read, and a file that cannot be understood is
 * skipped rather than trusted.
 */
export async function runSync(provider: SyncProvider, run: SyncRun): Promise<SyncOutcome> {
	const remotes: SyncFile[] = [];
	let skipped = 0;
	let newer = 0;
	for (const text of await provider.list()) {
		const parsed = parseSyncFile(text);
		if (!parsed.ok) {
			skipped++;
			if (parsed.newer) newer++;
		} else if (parsed.file.deviceId !== run.deviceId) {
			remotes.push(parsed.file);
		}
	}

	const merged = mergeSync(run.state, remotes, run.now, run.keepSettings);
	const changed =
		merged.added > 0 ||
		merged.removed > 0 ||
		merged.settingsAdopted ||
		merged.state.settingsAt !== run.state.settingsAt ||
		stableJson(merged.state.deleted) !== stableJson(run.state.deleted);
	if (changed) run.apply(merged);

	const file = buildSyncFile(run.deviceId, merged.state, run.now);
	const written = (provider.storageVersion ?? '') + fingerprint(file);
	const wroteFile = written !== run.lastWritten;
	if (wroteFile) await provider.write(run.deviceId, JSON.stringify(file));
	return { merged, skipped, newer, written, wroteFile };
}
