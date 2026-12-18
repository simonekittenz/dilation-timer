import { describe, expect, it } from 'vitest';
import { defaultSettings } from './defaults';
import { runSync, type SyncProvider, type SyncRun } from './syncEngine';
import { buildSyncFile, type SyncState } from './syncMerge';
import type { LogEntry } from './types';

const NOW = Date.UTC(2026, 11, 19, 12);
const settings = { ...defaultSettings(new Date(2026, 0, 1)), setup: 'done' as const };

const entry = (id: string, finishedAt: number): LogEntry => ({
	id,
	date: '2026-03-02',
	slot: 'morning',
	startedAt: finishedAt - 1000,
	finishedAt,
	steps: []
});

const state = (over: Partial<SyncState> = {}): SyncState => ({
	settings,
	settingsAt: 0,
	log: [],
	deleted: {},
	...over
});

/** A shared place held in memory. */
function place(
	files: Record<string, string> = {}
): SyncProvider & { files: Record<string, string> } {
	return {
		id: 'test',
		label: 'the test place',
		files,
		list: () => Promise.resolve(Object.values(files)),
		write: (deviceId, text) => {
			files[deviceId] = text;
			return Promise.resolve();
		}
	};
}

const fileOf = (deviceId: string, s: SyncState) => JSON.stringify(buildSyncFile(deviceId, s, NOW));

function run(over: Partial<SyncRun> = {}): SyncRun & { applied: number } {
	const r = {
		deviceId: 'me',
		state: state(),
		lastWritten: null,
		keepSettings: false,
		now: NOW,
		applied: 0,
		apply: () => {
			r.applied++;
		},
		...over
	};
	return r;
}

describe('one round of syncing', () => {
	it('writes this phone’s file the first time, even with nothing to share', async () => {
		const p = place();
		const out = await runSync(p, run());
		expect(out.wroteFile).toBe(true);
		expect(Object.keys(p.files)).toEqual(['me']);
	});

	it('takes in what another phone has and writes it into its own file', async () => {
		const p = place({ you: fileOf('you', state({ log: [entry('a', 1000)] })) });
		const r = run({ state: state({ log: [entry('b', 2000)] }) });
		const out = await runSync(p, r);
		expect(r.applied).toBe(1);
		expect(out.merged.state.log.map((e) => e.id)).toEqual(['b', 'a']);
		expect(JSON.parse(p.files.me ?? '{}').log).toHaveLength(2);
	});

	it('does not touch anything when there is nothing new, and does not write the file again', async () => {
		const p = place();
		const first = await runSync(p, run({ state: state({ log: [entry('a', 1000)] }) }));
		const r = run({ state: state({ log: [entry('a', 1000)] }), lastWritten: first.written });
		const again = await runSync(p, r);
		expect([r.applied, again.wroteFile]).toEqual([0, false]);
	});

	it('does not read its own file as another phone', async () => {
		const p = place({ me: fileOf('me', state({ log: [entry('old', 1000)] })) });
		const r = run();
		await runSync(p, r);
		expect(r.applied).toBe(0);
	});

	it('skips files it cannot use, and counts the ones from a newer app', async () => {
		const newer = JSON.stringify({ ...JSON.parse(fileOf('x', state())), version: 99 });
		const p = place({ junk: 'not json', x: newer });
		const out = await runSync(p, run());
		expect([out.skipped, out.newer]).toEqual([2, 1]);
	});

	it('changes nothing here when the place cannot be read', async () => {
		const p = { ...place(), list: () => Promise.reject(new Error('offline')) };
		const r = run();
		await expect(runSync(p, r)).rejects.toThrow('offline');
		expect(r.applied).toBe(0);
	});

	it('has already taken in the other phones’ news when writing its own file fails', async () => {
		const p = {
			...place({ you: fileOf('you', state({ log: [entry('a', 1000)] })) }),
			write: () => Promise.reject(new Error('full'))
		};
		const r = run();
		await expect(runSync(p, r)).rejects.toThrow('full');
		expect(r.applied).toBe(1);
	});

	it('brings two phones to the same history, whoever syncs first', async () => {
		const p = place();
		const mine = state({ log: [entry('a', 1000)] });
		const yours = state({ log: [entry('b', 2000)] });
		let a = await runSync(p, run({ deviceId: 'me', state: mine }));
		let b = await runSync(p, run({ deviceId: 'you', state: yours }));
		a = await runSync(p, run({ deviceId: 'me', state: a.merged.state, lastWritten: a.written }));
		b = await runSync(p, run({ deviceId: 'you', state: b.merged.state, lastWritten: b.written }));
		const ids = (s: SyncState) => s.log.map((e) => e.id);
		expect(ids(a.merged.state)).toEqual(['b', 'a']);
		expect(ids(b.merged.state)).toEqual(['b', 'a']);
	});

	it('carries a deletion from one phone to the other', async () => {
		const p = place();
		const both = state({ log: [entry('a', 1000), entry('b', 2000)] });
		const first = await runSync(p, run({ deviceId: 'me', state: both }));
		const second = await runSync(p, run({ deviceId: 'you', state: both }));
		const deleted = state({ log: [entry('b', 2000)], deleted: { a: NOW } });
		await runSync(p, run({ deviceId: 'me', state: deleted, lastWritten: first.written }));
		const out = await runSync(
			p,
			run({ deviceId: 'you', state: second.merged.state, lastWritten: second.written })
		);
		expect(out.merged.state.log.map((e) => e.id)).toEqual(['b']);
		expect(out.merged.removed).toBe(1);
	});
});
