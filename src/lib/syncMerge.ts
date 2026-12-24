import { newerCheckin } from './checkin';
import { migrateLog, migrateSettings } from './migrate';
import { isSettingUp } from './setup';
import type { LogEntry, Settings } from './types';

/**
 * Keeping the history and settings of one person the same on their phones, through a place of their own
 * (iCloud Drive, Google Drive). Every phone writes only its own file, and reads the others' files; this
 * file is the merging of them. It knows nothing about where the files are kept (see syncEngine.ts).
 */
export const SYNC_APP = 'dilation-timer-sync';
export const SYNC_VERSION = 1;

/** A deleted entry is remembered this long, so a phone that has not synced for a while cannot bring it back. */
export const FORGET_DELETED_MS = 365 * 86_400_000;

/** Settings that belong to one phone: its own volume, sounds and reminders stay as they are. */
export const DEVICE_ONLY = [
	'volume',
	'motion',
	'soundPack',
	'reminders',
	'lockScreenTimer',
	'ringLikeAlarm',
	'diagnostics'
] as const satisfies readonly (keyof Settings)[];

type DeviceOnlyKey = (typeof DEVICE_ONLY)[number];
export type SharedSettings = Omit<Settings, DeviceOnlyKey>;

/** What a phone knows, as far as syncing is concerned. */
export interface SyncState {
	settings: Settings;
	/** When the shared part of the settings was last changed by a person, in ms. 0 when never. */
	settingsAt: number;
	/** Newest first. */
	log: LogEntry[];
	/** Entries that were deleted, by id, and when. */
	deleted: Record<string, number>;
}

/** The file one phone keeps in the shared place. */
export interface SyncFile {
	app: typeof SYNC_APP;
	version: number;
	deviceId: string;
	writtenAt: number;
	settingsAt: number;
	settings: SharedSettings;
	log: LogEntry[];
	deleted: Record<string, number>;
}

export function sharedSettings(settings: Settings): SharedSettings {
	const shared: Partial<Settings> = { ...settings };
	for (const key of DEVICE_ONLY) delete shared[key];
	return shared as SharedSettings;
}

function deviceOnly(settings: Settings): Partial<Settings> {
	const own: Partial<Settings> = {};
	for (const key of DEVICE_ONLY) {
		if (settings[key] !== undefined) Object.assign(own, { [key]: settings[key] });
	}
	return own;
}

/** JSON with the keys in a fixed order, so two equal things always give the same text. */
export function stableJson(value: unknown): string {
	return JSON.stringify(value, (_key, v: unknown) =>
		v && typeof v === 'object' && !Array.isArray(v)
			? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
			: v
	);
}

export const sameShared = (a: Settings, b: Settings): boolean =>
	stableJson(sharedSettings(a)) === stableJson(sharedSettings(b));

export function buildSyncFile(deviceId: string, state: SyncState, now: number): SyncFile {
	return {
		app: SYNC_APP,
		version: SYNC_VERSION,
		deviceId,
		writtenAt: now,
		settingsAt: state.settingsAt,
		settings: sharedSettings(state.settings),
		log: state.log,
		deleted: state.deleted
	};
}

/** What a file says about the data, not about when it was written: it is only written again when this changes. */
export const fingerprint = (file: SyncFile): string =>
	stableJson({
		settingsAt: file.settingsAt,
		settings: file.settings,
		log: file.log,
		deleted: file.deleted
	});

export type ParsedSyncFile =
	{ ok: true; file: SyncFile } | { ok: false; error: string; newer?: true };

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

const isEntry = (e: unknown): boolean =>
	isRecord(e) && typeof e.id === 'string' && typeof e.date === 'string' && Array.isArray(e.steps);

/** The ids that were deleted, with a time: anything else in there is dropped. */
export function cleanDeleted(raw: Record<string, unknown>): Record<string, number> {
	const deleted: Record<string, number> = {};
	for (const [id, at] of Object.entries(raw)) {
		if (typeof at === 'number' && Number.isFinite(at)) deleted[id] = at;
	}
	return deleted;
}

/** Why a file cannot be used, or null when it can. */
function problemWith(data: unknown): Exclude<ParsedSyncFile, { ok: true }> | null {
	if (!isRecord(data) || data.app !== SYNC_APP) return { ok: false, error: 'not ours' };
	if (typeof data.version !== 'number' || data.version > SYNC_VERSION) {
		return { ok: false, error: 'from a newer version', newer: true };
	}
	if (typeof data.deviceId !== 'string' || data.deviceId === '') {
		return { ok: false, error: 'no device' };
	}
	if (!isRecord(data.settings) || !Array.isArray(data.log) || !isRecord(data.deleted)) {
		return { ok: false, error: 'incomplete' };
	}
	return data.log.every(isEntry) ? null : { ok: false, error: 'damaged history' };
}

/** Reads another phone's file. Nothing is trusted: a damaged or foreign file is skipped, never merged. */
export function parseSyncFile(text: string): ParsedSyncFile {
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		return { ok: false, error: 'not readable' };
	}
	const problem = problemWith(data);
	if (problem || !isRecord(data)) return problem ?? { ok: false, error: 'not ours' };
	const settings = migrateSettings(data.settings as Partial<Settings>);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(settings.startDate)) return { ok: false, error: 'no Day 1' };
	const number = (v: unknown) => (typeof v === 'number' ? v : 0);
	return {
		ok: true,
		file: {
			app: SYNC_APP,
			version: number(data.version),
			deviceId: String(data.deviceId),
			writtenAt: number(data.writtenAt),
			settingsAt: number(data.settingsAt),
			settings: sharedSettings(settings),
			log: migrateLog(data.log as LogEntry[], settings.dilators),
			deleted: cleanDeleted(data.deleted as Record<string, unknown>)
		}
	};
}

export interface MergeResult {
	state: SyncState;
	/** Entries that came from the other phones, and entries removed because another phone deleted them. */
	added: number;
	removed: number;
	/** The shared settings were taken from another phone. */
	settingsAdopted: boolean;
}

const newestFirst = (e: LogEntry) => Math.max(e.finishedAt, e.startedAt);

function mergeDeleted(
	local: SyncState,
	remotes: readonly SyncFile[],
	now: number
): Record<string, number> {
	const deleted: Record<string, number> = {};
	for (const source of [local.deleted, ...remotes.map((r) => r.deleted)]) {
		for (const [id, at] of Object.entries(source)) deleted[id] = Math.max(deleted[id] ?? at, at);
	}
	for (const [id, at] of Object.entries(deleted)) {
		if (now - at > FORGET_DELETED_MS) delete deleted[id];
	}
	return deleted;
}

/** Every entry anyone has, minus the deleted ones; the list itself is kept as it is when nothing changed. */
function mergeLog(local: SyncState, remotes: readonly SyncFile[], deleted: Record<string, number>) {
	const have = new Set(local.log.map((e) => e.id));
	const incoming: LogEntry[] = [];
	const remoteEntries = remotes.flatMap((r) => r.log).filter((e) => !(e.id in deleted));
	// a check-in changed on another phone after this one's version wins
	const newest = new Map<string, LogEntry['checkin']>();
	for (const entry of remoteEntries) {
		if (have.has(entry.id)) newest.set(entry.id, newerCheckin(newest.get(entry.id), entry.checkin));
	}
	let updated = 0;
	const kept = local.log
		.filter((e) => !(e.id in deleted))
		.map((e) => {
			const best = newerCheckin(e.checkin, newest.get(e.id));
			if (best === e.checkin) return e;
			updated++;
			return { ...e, checkin: best };
		});
	for (const entry of remoteEntries) {
		if (have.has(entry.id)) continue;
		have.add(entry.id);
		incoming.push(entry);
	}
	const removed = local.log.length - local.log.filter((e) => !(e.id in deleted)).length;
	const log =
		incoming.length === 0 && removed === 0 && updated === 0
			? local.log
			: [...kept, ...incoming].sort((a, b) => newestFirst(b) - newestFirst(a));
	return { log, added: incoming.length, removed };
}

/** The newest edit wins; a phone still in its first-run questions takes the newest finished one's settings. */
function mergeSettings(local: SyncState, remotes: readonly SyncFile[]) {
	const finished = remotes.filter((r) => !isSettingUp(r.settings));
	const choices = isSettingUp(local.settings)
		? finished
		: finished.filter((r) => r.settingsAt > local.settingsAt);
	const best = choices.reduce<SyncFile | null>(
		(top, r) => (!top || r.settingsAt > top.settingsAt ? r : top),
		null
	);
	if (!best) return { settings: local.settings, settingsAt: local.settingsAt, adopted: false };
	const settings = { ...migrateSettings(best.settings), ...deviceOnly(local.settings) };
	for (const key of DEVICE_ONLY) if (local.settings[key] === undefined) delete settings[key];
	return {
		settings,
		settingsAt: best.settingsAt,
		adopted: !sameShared(local.settings, settings)
	};
}

/**
 * Puts what the other phones know together with what this one knows. The history is every entry anyone has, minus the ones
 * anyone deleted. The settings are the newest edit, except that a phone still in its first-run questions takes a finished
 * phone's settings. With `keepSettings` (a session is running) only the history is merged.
 */
export function mergeSync(
	local: SyncState,
	remotes: readonly SyncFile[],
	now: number,
	keepSettings = false
): MergeResult {
	const deleted = mergeDeleted(local, remotes, now);
	const { log, added, removed } = mergeLog(local, remotes, deleted);
	const { settings, settingsAt, adopted } = keepSettings
		? { settings: local.settings, settingsAt: local.settingsAt, adopted: false }
		: mergeSettings(local, remotes);
	return {
		state: { settings, settingsAt, log, deleted },
		added,
		removed,
		settingsAdopted: adopted
	};
}
