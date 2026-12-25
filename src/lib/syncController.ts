import { createBackup, parseBackup } from './backup';
import { NeedsSignIn, runSync, type SyncProvider } from './syncEngine';
import { newSyncMeta, readSyncMeta, withDeleted, type SyncMeta } from './syncMeta';
import { sameShared, type MergeResult } from './syncMerge';
import { STORAGE_KEYS } from './storageKeys';
import type { LogEntry, Settings } from './types';

/** What the Data page shows about syncing. */
export interface SyncView {
	/** The place that is used, or null when syncing is off. */
	provider: string | null;
	lastAt: number | null;
	busy: boolean;
	note: string;
	/** There is a copy from before the last sync changed something here. */
	canUndo: boolean;
}

/** What the controller needs from the app around it, so it can be tried without one. */
export interface SyncDeps {
	places(): SyncProvider[];
	/** Reads, writes and removes small texts (the phone's storage). They may throw when there is no room. */
	read(key: string): string | null;
	write(key: string, text: string): void;
	remove(key: string): void;
	state(): { settings: Settings; log: LogEntry[]; sessionRunning: boolean };
	/** Takes the merged history (and the settings, when `settingsAdopted`) over as what this phone has. */
	apply(merged: MergeResult): void;
	/** Puts back a copy of everything. */
	restore(copy: { settings: Settings; log: LogEntry[] }): void;
	now(): number;
	newId(): string;
	/** Runs `task` after `ms`; the returned function cancels it. */
	later(task: () => void, ms: number): () => void;
	show(view: SyncView): void;
}

/** After a change on this phone the others are told this long later, not on every tick of a running session. */
export const SYNC_DELAY_MS = 8000;

/** What to say after a sync, in words. */
export function describeSync(merged: MergeResult, newer: number): string {
	if (newer > 0) return 'Another phone has a newer version. Update this one to sync with it ♡';
	const parts: string[] = [];
	if (merged.added > 0) parts.push(`${merged.added} new session${merged.added === 1 ? '' : 's'}`);
	if (merged.removed > 0) parts.push(`${merged.removed} deleted`);
	if (merged.settingsAdopted) parts.push('your settings');
	return parts.length > 0 ? `Synced: ${parts.join(', ')} ♡` : 'Everything is up to date ♡';
}

/** Keeps this phone's history and settings in step with the other phones: when to sync, what to remember, how to undo. */
export class SyncController {
	private meta: SyncMeta = newSyncMeta('');
	private view: SyncView = { provider: null, lastAt: null, busy: false, note: '', canUndo: false };
	private cancelLater: (() => void) | null = null;
	private applying = false;

	constructor(private deps: SyncDeps) {}

	private update(over: Partial<SyncView>) {
		this.view = { ...this.view, ...over };
		this.deps.show(this.view);
	}

	private remember(meta: SyncMeta) {
		this.meta = meta;
		try {
			this.deps.write(STORAGE_KEYS.sync, JSON.stringify(meta));
		} catch {
			// no room to remember: it is remembered until the app is closed
		}
	}

	private place(): SyncProvider | undefined {
		return this.deps.places().find((p) => p.id === this.meta.provider);
	}

	/** What this phone knows, as far as syncing is concerned. */
	get settingsAt() {
		return this.meta.settingsAt;
	}

	/** Reads what was remembered. Call it once, when the app starts. */
	load() {
		let raw: string | null = null;
		let copy: string | null = null;
		try {
			raw = this.deps.read(STORAGE_KEYS.sync);
			copy = this.deps.read(STORAGE_KEYS.beforeSync);
		} catch {
			// storage is not available: syncing is off
		}
		this.meta = readSyncMeta(raw, this.deps.newId);
		if (!this.place()) this.meta = { ...this.meta, provider: null };
		this.update({
			provider: this.meta.provider,
			lastAt: this.meta.lastSyncedAt,
			canUndo: copy !== null
		});
	}

	async start(providerId: string) {
		const provider = this.deps.places().find((p) => p.id === providerId);
		if (!provider || this.view.busy) return;
		this.update({ busy: true, note: '' });
		try {
			const problem = await provider.problem?.();
			if (problem) return this.update({ note: problem });
		} catch {
			return this.update({ note: `Couldn't connect to ${provider.label}. Please try again ♡` });
		} finally {
			this.update({ busy: false });
		}
		// A fingerprint from another cloud says nothing about what this one has.
		this.remember({ ...this.meta, provider: providerId, lastWritten: null, lastSyncedAt: null });
		this.update({ provider: providerId, lastAt: null, note: '' });
		await this.run();
	}

	stop() {
		this.cancelLater?.();
		this.cancelLater = null;
		this.remember({ ...this.meta, provider: null });
		this.update({ provider: null, note: '' });
	}

	/** Something was saved: tell the other phones in a moment. */
	soon() {
		if (!this.meta.provider || this.applying) return;
		this.cancelLater?.();
		this.cancelLater = this.deps.later(() => void this.run(), SYNC_DELAY_MS);
	}

	/** The person changed the settings. Only a change to what travels counts as newer than the other phones'. */
	settingsChanged(before: Settings, after: Settings) {
		if (!sameShared(before, after)) this.remember({ ...this.meta, settingsAt: this.deps.now() });
	}

	/** Entries were deleted, so the other phones must not bring them back. */
	deleted(ids: readonly string[]) {
		this.remember(withDeleted(this.meta, ids, this.deps.now()));
	}

	/** Everything was replaced by a backup: what it leaves out counts as deleted, and the settings as just changed. */
	replaced(left: readonly string[]) {
		const now = this.deps.now();
		this.remember({ ...withDeleted(this.meta, left, now), settingsAt: now });
	}

	/** `byPerson`: they tapped it, so the place may show its sign-in (a quiet sync in the background never does). */
	async run(byPerson = false) {
		const provider = this.place();
		if (!provider || this.view.busy) return;
		this.update({ busy: true });
		try {
			const problem = byPerson ? await provider.problem?.() : null;
			if (problem) return this.update({ note: problem });
			const { settings, log, sessionRunning } = this.deps.state();
			const outcome = await runSync(provider, {
				deviceId: this.meta.deviceId,
				state: { settings, settingsAt: this.meta.settingsAt, log, deleted: this.meta.deleted },
				lastWritten: this.meta.lastWritten,
				keepSettings: sessionRunning,
				now: this.deps.now(),
				apply: (merged) => this.take(merged)
			});
			const now = this.deps.now();
			this.remember({ ...this.meta, lastSyncedAt: now, lastWritten: outcome.written });
			this.update({ lastAt: now, note: describeSync(outcome.merged, outcome.newer) });
		} catch (error) {
			if (error instanceof NeedsSignIn) {
				this.update({ note: `Sign in to ${provider.label} again, then press "Sync now" ♡` });
			} else {
				console.warn('Syncing did not work.', error);
				this.update({ note: `Couldn't reach ${provider.label}. It will try again ♡` });
			}
		} finally {
			this.update({ busy: false });
		}
	}

	/** Takes over what the other phones had. A copy of everything is kept first, so the last sync can be undone. */
	private take(merged: MergeResult) {
		if (merged.added > 0 || merged.removed > 0 || merged.settingsAdopted) {
			try {
				const { settings, log } = this.deps.state();
				this.deps.write(STORAGE_KEYS.beforeSync, JSON.stringify(createBackup(settings, log)));
				this.update({ canUndo: true });
			} catch {
				// no room for a copy: the sync still goes ahead, and the history only ever grows
			}
		}
		this.remember({
			...this.meta,
			settingsAt: merged.state.settingsAt,
			deleted: merged.state.deleted
		});
		this.applying = true;
		try {
			this.deps.apply(merged);
		} finally {
			this.applying = false;
		}
	}

	/** Puts back what this phone had before the last sync changed it, and turns syncing off so it is not changed again. */
	undo(): boolean {
		let text: string | null = null;
		try {
			text = this.deps.read(STORAGE_KEYS.beforeSync);
		} catch {
			// nothing to put back
		}
		const copy = text === null ? null : parseBackup(text);
		if (!copy?.ok) return false;
		this.stop();
		this.deps.restore({ settings: copy.settings, log: copy.log });
		// what the copy has back again is not deleted any more
		const back = new Set(copy.log.map((e) => e.id));
		const deleted = Object.fromEntries(
			Object.entries(this.meta.deleted).filter(([id]) => !back.has(id))
		);
		this.remember({ ...this.meta, deleted, settingsAt: this.deps.now() });
		try {
			this.deps.remove(STORAGE_KEYS.beforeSync);
		} catch {
			// it is only a copy
		}
		this.update({ canUndo: false, note: '' });
		return true;
	}
}
