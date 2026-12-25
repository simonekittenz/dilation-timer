import { beforeEach, describe, expect, it, vi } from 'vitest';
import { at } from './arrays';
import { defaultSettings } from './defaults';
import { STORAGE_KEYS } from './storageKeys';
import {
	SYNC_DELAY_MS,
	SyncController,
	describeSync,
	type SyncDeps,
	type SyncView
} from './syncController';
import { NeedsSignIn, type SyncProvider } from './syncEngine';
import { buildSyncFile, type MergeResult } from './syncMerge';
import type { LogEntry, Settings } from './types';

const NOW = Date.UTC(2026, 11, 19, 12);
const settings: Settings = { ...defaultSettings(new Date(2026, 0, 1)), setup: 'done' };

const entry = (id: string, finishedAt = 5000): LogEntry => ({
	id,
	date: '2026-03-02',
	slot: 'morning',
	startedAt: finishedAt - 1000,
	finishedAt,
	steps: []
});

/** An app around the controller, held in memory. */
function app(own: { log?: LogEntry[]; settings?: Settings; running?: boolean } = {}) {
	const storage: Record<string, string> = {};
	const files: Record<string, string> = {};
	const timers: (() => void)[] = [];
	const views: SyncView[] = [];
	const world = {
		settings: own.settings ?? settings,
		log: own.log ?? [],
		running: own.running ?? false
	};
	const place: SyncProvider = {
		id: 'test',
		label: 'the test place',
		list: () => Promise.resolve(Object.values(files)),
		write: (id, text) => {
			files[id] = text;
			return Promise.resolve();
		}
	};
	let ids = 0;
	const deps: SyncDeps = {
		places: () => [place],
		read: (key) => storage[key] ?? null,
		write: (key, text) => void (storage[key] = text),
		remove: (key) => void delete storage[key],
		state: () => ({ settings: world.settings, log: world.log, sessionRunning: world.running }),
		apply: (merged) => {
			world.log = merged.state.log;
			if (merged.settingsAdopted) world.settings = merged.state.settings;
		},
		restore: (copy) => {
			world.log = copy.log;
			world.settings = copy.settings;
		},
		now: () => NOW,
		newId: () => `phone-${++ids}`,
		later: (task) => {
			timers.push(task);
			return () => void timers.splice(timers.indexOf(task), 1);
		},
		show: (view) => void views.push(view)
	};
	const controller = new SyncController(deps);
	controller.load();
	return { controller, storage, files, timers, views, world, place, deps };
}

const lastView = (a: ReturnType<typeof app>) => at(a.views, a.views.length - 1);

describe('starting and stopping', () => {
	it('is off until it is turned on, and names this phone', () => {
		const a = app();
		expect(lastView(a)).toMatchObject({ provider: null, canUndo: false });
		expect(a.controller.settingsAt).toBe(0);
	});

	it('does a first round when turned on, and remembers it', async () => {
		const a = app({ log: [entry('mine')] });
		await a.controller.start('test');
		expect(lastView(a)).toMatchObject({ provider: 'test', lastAt: NOW, busy: false });
		expect(lastView(a).note).toContain('up to date');
		expect(Object.keys(a.files)).toEqual(['phone-1']);
		const again = new SyncController(a.deps);
		again.load();
		expect(at(a.views, a.views.length - 1)).toMatchObject({ provider: 'test' });
	});

	it('does not turn on when the place says something is in the way, and says what', async () => {
		const a = app();
		a.place.problem = () => Promise.resolve('Sign in to iCloud first ♡');
		await a.controller.start('test');
		expect(lastView(a)).toMatchObject({ provider: null, note: 'Sign in to iCloud first ♡' });
		expect(a.storage[STORAGE_KEYS.sync]).toBeUndefined();
	});

	it('keeps syncing off when sign-in cannot start', async () => {
		const a = app();
		a.place.problem = () => Promise.reject(new Error('plugin missing'));
		await a.controller.start('test');
		expect(lastView(a)).toMatchObject({ provider: null, busy: false });
		expect(a.files).toEqual({});
	});

	it('writes unchanged history to a newly chosen cloud', async () => {
		const a = app({ log: [entry('mine')] });
		const other = app();
		other.place.id = 'other';
		a.deps.places = () => [a.place, other.place];
		await a.controller.start('test');
		a.controller.stop();
		await a.controller.start('other');
		expect(other.files).toEqual(a.files);
	});

	it('ignores a place that does not exist, and forgets one that is gone', async () => {
		const a = app();
		await a.controller.start('nowhere');
		expect(lastView(a).provider).toBeNull();
		await a.controller.start('test');
		const gone = new SyncController({ ...a.deps, places: () => [] });
		gone.load();
		expect(lastView(a).provider).toBeNull();
	});

	it('stops, and does not sync after a change any more', async () => {
		const a = app();
		await a.controller.start('test');
		a.controller.soon();
		expect(a.timers).toHaveLength(1);
		a.controller.stop();
		expect(a.timers).toHaveLength(0);
		expect(lastView(a).provider).toBeNull();
		a.controller.soon();
		expect(a.timers).toHaveLength(0);
	});
});

describe('syncing after a change', () => {
	it('waits a moment, and only the last change counts', async () => {
		const a = app();
		await a.controller.start('test');
		a.controller.soon();
		a.controller.soon();
		expect(a.timers).toHaveLength(1);
		expect(SYNC_DELAY_MS).toBeGreaterThan(1000);
	});

	it('writes the new history into this phone’s file when the timer fires', async () => {
		const a = app();
		await a.controller.start('test');
		a.world.log = [entry('new')];
		a.controller.soon();
		at(a.timers, 0)();
		await vi.waitFor(() => expect(JSON.parse(a.files['phone-1'] ?? '{}').log).toHaveLength(1));
	});

	it('does not schedule another sync for the changes that a sync made itself', async () => {
		const other = JSON.stringify(
			buildSyncFile('you', { settings, settingsAt: 0, log: [entry('theirs')], deleted: {} }, NOW)
		);
		const a = app();
		a.files.you = other;
		const spy = vi.spyOn(a.deps, 'apply').mockImplementation(() => a.controller.soon());
		const c = new SyncController({ ...a.deps, apply: spy });
		c.load();
		await c.start('test');
		expect(a.timers).toHaveLength(0);
	});
});

describe('signing in again', () => {
	it('asks for a tap when the sign-in ran out, instead of saying it could not reach the place', async () => {
		const a = app();
		await a.controller.start('test');
		vi.spyOn(a.place, 'list').mockRejectedValue(new NeedsSignIn());
		await a.controller.run();
		expect(lastView(a).note).toBe('Sign in to the test place again, then press "Sync now" ♡');
	});

	it('lets the place show its sign-in only when the person asked', async () => {
		const a = app();
		const asked = vi.fn(() => Promise.resolve(null));
		a.place.problem = asked;
		await a.controller.start('test');
		asked.mockClear();
		await a.controller.run();
		expect(asked).not.toHaveBeenCalled();
		await a.controller.run(true);
		expect(asked).toHaveBeenCalledTimes(1);
	});

	it('does not sync, and says why, when the place has a problem on a tap', async () => {
		const a = app();
		await a.controller.start('test');
		a.place.problem = () => Promise.resolve('Allow pop-ups ♡');
		const list = vi.spyOn(a.place, 'list');
		await a.controller.run(true);
		expect(list).not.toHaveBeenCalled();
		expect(lastView(a)).toMatchObject({ note: 'Allow pop-ups ♡', busy: false });
	});
});

describe('what comes from the other phones', () => {
	let a: ReturnType<typeof app>;
	beforeEach(() => {
		a = app({ log: [entry('mine', 1000)] });
		a.files.you = JSON.stringify(
			buildSyncFile(
				'you',
				{ settings, settingsAt: 0, log: [entry('theirs', 2000)], deleted: {} },
				NOW
			)
		);
	});

	it('is taken in, with a copy of what was here before', async () => {
		await a.controller.start('test');
		expect(a.world.log.map((e) => e.id)).toEqual(['theirs', 'mine']);
		expect(lastView(a)).toMatchObject({ canUndo: true, note: 'Synced: 1 new session ♡' });
		const copy = JSON.parse(a.storage[STORAGE_KEYS.beforeSync] ?? '{}');
		expect(copy.log.map((e: LogEntry) => e.id)).toEqual(['mine']);
	});

	it('can be undone, which also turns syncing off', async () => {
		await a.controller.start('test');
		expect(a.controller.undo()).toBe(true);
		expect(a.world.log.map((e) => e.id)).toEqual(['mine']);
		expect(lastView(a)).toMatchObject({ provider: null, canUndo: false });
		expect(a.storage[STORAGE_KEYS.beforeSync]).toBeUndefined();
		expect(a.controller.undo()).toBe(false);
	});

	it('is not brought back by the undo when it was deleted before', async () => {
		a.controller.deleted(['theirs']);
		await a.controller.start('test');
		expect(a.world.log.map((e) => e.id)).toEqual(['mine']);
	});

	it('does not put back an entry that this phone deleted, but lets an undone one come back', async () => {
		await a.controller.start('test');
		a.controller.deleted(['theirs']);
		a.world.log = a.world.log.filter((e) => e.id !== 'theirs');
		await a.controller.run();
		expect(a.world.log.map((e) => e.id)).toEqual(['mine']);
		expect(a.controller.undo()).toBe(true);
		expect(JSON.parse(a.storage[STORAGE_KEYS.sync] ?? '{}').deleted).toEqual({ theirs: NOW });
	});

	it('says so when the place cannot be reached, and tries again later', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		await a.controller.start('test');
		vi.spyOn(a.place, 'list').mockRejectedValue(new Error('offline'));
		await a.controller.run();
		expect(lastView(a).note).toContain("Couldn't reach the test place");
		expect(lastView(a).busy).toBe(false);
	});

	it('keeps going without a copy when there is no room for one', async () => {
		vi.spyOn(a.deps, 'write');
		const full = new SyncController({
			...a.deps,
			write: (key, text) => {
				if (key === STORAGE_KEYS.beforeSync) throw new Error('quota');
				a.storage[key] = text;
			}
		});
		full.load();
		await full.start('test');
		expect(a.world.log).toHaveLength(2);
	});
});

describe('what this phone changes', () => {
	it('counts a change to the schedule as newer, and a change of volume as nothing', () => {
		const a = app();
		a.controller.settingsChanged(settings, { ...settings, volume: 3 });
		expect(a.controller.settingsAt).toBe(0);
		a.controller.settingsChanged(settings, { ...settings, startDate: '2026-02-02' });
		expect(a.controller.settingsAt).toBe(NOW);
	});

	it('counts a restored backup as new settings, and what it leaves out as deleted', async () => {
		const a = app();
		a.controller.replaced(['x', 'y']);
		expect(a.controller.settingsAt).toBe(NOW);
		expect(JSON.parse(a.storage[STORAGE_KEYS.sync] ?? '{}').deleted).toEqual({ x: NOW, y: NOW });
	});

	it('does not let a running session’s settings be replaced', async () => {
		const a = app({ running: true });
		const theirs = { ...settings, startDate: '2026-02-02' };
		a.files.you = JSON.stringify(
			buildSyncFile('you', { settings: theirs, settingsAt: 9, log: [], deleted: {} }, NOW)
		);
		await a.controller.start('test');
		expect(a.world.settings.startDate).toBe(settings.startDate);
	});

	it('takes settings from a newer edit on another phone when nothing is running', async () => {
		const a = app();
		const theirs = { ...settings, startDate: '2026-02-02' };
		a.files.you = JSON.stringify(
			buildSyncFile('you', { settings: theirs, settingsAt: 9, log: [], deleted: {} }, NOW)
		);
		await a.controller.start('test');
		expect(a.world.settings.startDate).toBe('2026-02-02');
		expect(lastView(a).note).toBe('Synced: your settings ♡');
	});
});

describe('describing a sync', () => {
	const merged = (over: Partial<MergeResult>): MergeResult => ({
		state: { settings, settingsAt: 0, log: [], deleted: {} },
		added: 0,
		removed: 0,
		settingsAdopted: false,
		...over
	});

	it('says what changed, in words', () => {
		expect(describeSync(merged({}), 0)).toBe('Everything is up to date ♡');
		expect(describeSync(merged({ added: 1 }), 0)).toBe('Synced: 1 new session ♡');
		expect(describeSync(merged({ added: 3, removed: 2, settingsAdopted: true }), 0)).toBe(
			'Synced: 3 new sessions, 2 deleted, your settings ♡'
		);
	});

	it('asks for an update when another phone is ahead', () => {
		expect(describeSync(merged({}), 1)).toContain('newer version');
	});
});
