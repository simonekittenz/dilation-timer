import { FORGET_DELETED_MS, cleanDeleted } from './syncMerge';

/** What this phone remembers about syncing. It belongs to this phone only and is never put in the shared place as it is. */
export interface SyncMeta {
	/** Which place is used (see syncProviders.ts), or null when syncing is off. */
	provider: string | null;
	/** Names this phone's file. */
	deviceId: string;
	/** When the shared settings were last changed on this phone, in ms. 0 when never. */
	settingsAt: number;
	/** Entries deleted on any phone, by id, and when. */
	deleted: Record<string, number>;
	lastSyncedAt: number | null;
	/** What this phone's file said when it was last written (see `fingerprint`). */
	lastWritten: string | null;
}

export const newSyncMeta = (deviceId: string): SyncMeta => ({
	provider: null,
	deviceId,
	settingsAt: 0,
	deleted: {},
	lastSyncedAt: null,
	lastWritten: null
});

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

/** What was saved, made safe to use: anything missing or broken is replaced by its starting value. */
export function readSyncMeta(raw: string | null, makeDeviceId: () => string): SyncMeta {
	let data: unknown;
	try {
		data = JSON.parse(raw ?? 'null');
	} catch {
		data = null;
	}
	const start = newSyncMeta(makeDeviceId());
	if (!isRecord(data)) return start;
	const deleted = isRecord(data.deleted) ? cleanDeleted(data.deleted) : {};
	const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
	return {
		provider: typeof data.provider === 'string' ? data.provider : null,
		deviceId: typeof data.deviceId === 'string' && data.deviceId ? data.deviceId : start.deviceId,
		settingsAt: number(data.settingsAt) ?? 0,
		deleted,
		lastSyncedAt: number(data.lastSyncedAt),
		lastWritten: typeof data.lastWritten === 'string' ? data.lastWritten : null
	};
}

/** Remembers entries that were deleted, forgetting the ones that are old enough that no phone can still have them. */
export function withDeleted(meta: SyncMeta, ids: readonly string[], now: number): SyncMeta {
	const deleted: Record<string, number> = {};
	for (const [id, at] of Object.entries(meta.deleted)) {
		if (now - at <= FORGET_DELETED_MS) deleted[id] = at;
	}
	for (const id of ids) deleted[id] = now;
	return { ...meta, deleted };
}
