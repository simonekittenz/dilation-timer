import { parseBackup } from './backup';
import { readSaved, writeSaved, type Saved } from './persistence';
import { STORAGE_KEYS } from './storageKeys';
import { readSyncMeta } from './syncMeta';

export function idleSave(raw: string): Saved {
	const { saved } = readSaved(raw);
	if (!saved || !Array.isArray(saved.log) || !JSON.parse(raw)?.settings)
		throw new Error('Could not read the saved data. Keep the original and contact support.');
	if (saved.active) throw new Error('Finish the session on this site first, then try again.');
	return saved;
}

/** Only add missing entries. Never replace a current entry, restore a deletion or import a cloud connection. */
export function planMove(backup: string, storage: Storage) {
	const incoming = parseBackup(backup);
	if (!incoming.ok) throw new Error(incoming.error);
	const raw = storage.getItem(STORAGE_KEYS.store);
	const sync = storage.getItem(STORAGE_KEYS.sync);
	const local = raw === null ? null : idleSave(raw);
	const history = local?.log ?? [];
	const { deleted } = readSyncMeta(sync, () => '');
	const ids = new Set([...history.map((e) => e.id), ...Object.keys(deleted)]);
	const missing = incoming.log.filter((e) => {
		if (ids.has(e.id)) return false;
		ids.add(e.id);
		return true;
	});
	const log = [...history, ...missing].sort((a, b) => b.finishedAt - a.finishedAt);
	const settings = local?.settings ?? incoming.settings;
	const text = writeSaved({ settings, log, active: null });
	return {
		conflict: local !== null,
		existing: history.length,
		added: missing.length,
		commit() {
			if (
				storage.getItem(STORAGE_KEYS.store) !== raw ||
				storage.getItem(STORAGE_KEYS.sync) !== sync
			)
				throw new Error('Your data changed in another tab. Close it and try again.');
			if (local && !missing.length) return;
			storage.setItem(STORAGE_KEYS.store, text);
			if (storage.getItem(STORAGE_KEYS.store) !== text)
				throw new Error('Could not verify the saved copy.');
		}
	};
}
