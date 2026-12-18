import { describe, expect, it } from 'vitest';
import { FORGET_DELETED_MS } from './syncMerge';
import { newSyncMeta, readSyncMeta, withDeleted } from './syncMeta';

describe('what a phone remembers about syncing', () => {
	it('starts off, with a name of its own', () => {
		expect(readSyncMeta(null, () => 'new-id')).toEqual(newSyncMeta('new-id'));
		expect(readSyncMeta('{{', () => 'new-id').deviceId).toBe('new-id');
		expect(readSyncMeta('[]', () => 'new-id').provider).toBeNull();
	});

	it('keeps what was saved, and repairs what is broken', () => {
		const meta = readSyncMeta(
			JSON.stringify({
				provider: 'dev',
				deviceId: 'phone',
				settingsAt: 5,
				deleted: { a: 1, b: 'x' },
				lastSyncedAt: 'yesterday',
				lastWritten: 7
			}),
			() => 'new-id'
		);
		expect(meta).toEqual({
			provider: 'dev',
			deviceId: 'phone',
			settingsAt: 5,
			deleted: { a: 1 },
			lastSyncedAt: null,
			lastWritten: null
		});
	});

	it('gives a name to a phone that has none', () => {
		expect(readSyncMeta(JSON.stringify({ deviceId: '' }), () => 'new-id').deviceId).toBe('new-id');
	});
});

describe('remembering deleted entries', () => {
	it('adds them with the time, and forgets the old ones', () => {
		const now = 10 * FORGET_DELETED_MS;
		const meta = { ...newSyncMeta('x'), deleted: { old: 1, recent: now - 5 } };
		expect(withDeleted(meta, ['new'], now).deleted).toEqual({ recent: now - 5, new: now });
	});
});
