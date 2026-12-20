import { describe, expect, it } from 'vitest';
import { at } from './arrays';
import { defaultSettings } from './defaults';
import {
	DEVICE_ONLY,
	FORGET_DELETED_MS,
	buildSyncFile,
	fingerprint,
	mergeSync,
	parseSyncFile,
	sameShared,
	sharedSettings,
	stableJson,
	type SyncFile,
	type SyncState
} from './syncMerge';
import type { LogEntry } from './types';

const NOW = Date.UTC(2026, 11, 19, 12);
const settings = { ...defaultSettings(new Date(2026, 0, 1)), setup: 'done' as const };

const entry = (id: string, finishedAt: number, skipped = false): LogEntry => ({
	id,
	date: '2026-03-02',
	slot: 'morning',
	startedAt: finishedAt - 1000,
	finishedAt,
	skipped,
	steps: []
});

const state = (over: Partial<SyncState> = {}): SyncState => ({
	settings,
	settingsAt: 0,
	log: [],
	deleted: {},
	...over
});

const remote = (over: Partial<SyncFile> = {}): SyncFile => ({
	...buildSyncFile('other', state(), NOW),
	...over
});

describe('the settings that travel', () => {
	it('leave out what belongs to one phone', () => {
		const shared = sharedSettings({ ...settings, volume: 40, soundPack: 'meow' });
		for (const key of DEVICE_ONLY) expect(shared).not.toHaveProperty(key);
		expect(shared.startDate).toBe(settings.startDate);
	});

	it('are the same however the keys are ordered, and differ only in what travels', () => {
		const reordered = { ...settings, phases: settings.phases, dilators: settings.dilators };
		expect(sameShared(settings, reordered)).toBe(true);
		expect(sameShared(settings, { ...settings, volume: 5 })).toBe(true);
		expect(sameShared(settings, { ...settings, startDate: '2026-02-02' })).toBe(false);
		expect(stableJson({ b: 1, a: { d: 1, c: 2 } })).toBe(stableJson({ a: { c: 2, d: 1 }, b: 1 }));
	});
});

describe('reading another phone’s file', () => {
	const good = JSON.stringify(buildSyncFile('phone-2', state({ log: [entry('a', 5000)] }), NOW));

	it('accepts a file of ours', () => {
		const parsed = parseSyncFile(good);
		expect(parsed.ok && parsed.file.log.map((e) => e.id)).toEqual(['a']);
	});

	it('skips anything that is not a usable file of ours, and says when it is from a newer app', () => {
		const file = JSON.parse(good) as Record<string, unknown>;
		const bad = (over: Record<string, unknown>) =>
			parseSyncFile(JSON.stringify({ ...file, ...over }));
		expect(parseSyncFile('{{')).toMatchObject({ ok: false });
		expect(parseSyncFile('[]')).toMatchObject({ ok: false });
		expect(bad({ app: 'other' })).toMatchObject({ ok: false });
		expect(bad({ version: 99 })).toMatchObject({ ok: false, newer: true });
		expect(bad({ deviceId: '' })).toMatchObject({ ok: false });
		expect(bad({ log: 'no' })).toMatchObject({ ok: false });
		expect(bad({ deleted: [] })).toMatchObject({ ok: false });
		expect(bad({ log: [{ id: 1 }] })).toMatchObject({ ok: false });
		expect(bad({ settings: { ...settings, startDate: 'soon' } })).toMatchObject({ ok: false });
	});

	it('keeps only deletions that have a time', () => {
		const file = { ...JSON.parse(good), deleted: { a: 5, b: 'x', c: null } } as Record<
			string,
			unknown
		>;
		const parsed = parseSyncFile(JSON.stringify(file));
		expect(parsed.ok && parsed.file.deleted).toEqual({ a: 5 });
	});

	it('does not need the time it was written', () => {
		const { writtenAt: _w, settingsAt: _s, ...rest } = JSON.parse(good) as Record<string, unknown>;
		const parsed = parseSyncFile(JSON.stringify(rest));
		expect(parsed.ok && [parsed.file.writtenAt, parsed.file.settingsAt]).toEqual([0, 0]);
	});
});

describe('merging the history', () => {
	it('has every entry from every phone, newest first', () => {
		const here = state({ log: [entry('c', 3000), entry('a', 1000)] });
		const there = remote({ log: [entry('b', 2000), entry('d', 4000)] });
		const merged = mergeSync(here, [there], NOW);
		expect(merged.state.log.map((e) => e.id)).toEqual(['d', 'c', 'b', 'a']);
		expect(merged.added).toBe(2);
	});

	it('keeps the very same list when there is nothing new', () => {
		const here = state({ log: [entry('a', 1000)] });
		const merged = mergeSync(here, [remote({ log: [entry('a', 1000)] })], NOW);
		expect(merged.state.log).toBe(here.log);
		expect(merged.added).toBe(0);
	});

	it('takes an entry that two other phones both have once', () => {
		const one = remote({ deviceId: 'x', log: [entry('a', 1000)] });
		const two = remote({ deviceId: 'y', log: [entry('a', 1000)] });
		expect(mergeSync(state(), [one, two], NOW).state.log).toHaveLength(1);
	});

	it('keeps this phone’s own copy of an entry that both have', () => {
		const mine = { ...entry('a', 1000), custom: true };
		const merged = mergeSync(state({ log: [mine] }), [remote({ log: [entry('a', 1000)] })], NOW);
		expect(at(merged.state.log, 0).custom).toBe(true);
	});

	it('does not bring back an entry that was deleted, wherever it was deleted', () => {
		const here = state({ log: [entry('a', 1000)], deleted: { gone: NOW - 1000 } });
		const there = remote({ log: [entry('gone', 2000)], deleted: { a: NOW - 500 } });
		const merged = mergeSync(here, [there], NOW);
		expect(merged.state.log).toEqual([]);
		expect(merged.removed).toBe(1);
		expect(Object.keys(merged.state.deleted).sort()).toEqual(['a', 'gone']);
	});

	it('forgets deletions that are old enough that no phone can still have the entry', () => {
		const old = NOW - FORGET_DELETED_MS - 1;
		const merged = mergeSync(state({ deleted: { old, recent: NOW - 5 } }), [], NOW);
		expect(Object.keys(merged.state.deleted)).toEqual(['recent']);
	});

	it('merges skipped entries like any other', () => {
		const merged = mergeSync(state(), [remote({ log: [entry('s', 1000, true)] })], NOW);
		expect(at(merged.state.log, 0).skipped).toBe(true);
	});
});

describe('merging the settings', () => {
	const edited = { ...settings, startDate: '2026-02-02' };

	it('takes the newest edit', () => {
		const here = state({ settingsAt: 100 });
		const newer = remote({ settingsAt: 200, settings: sharedSettings(edited) });
		const older = remote({ settingsAt: 50, settings: sharedSettings(edited) });
		const taken = mergeSync(here, [newer], NOW);
		expect(taken.state.settings.startDate).toBe('2026-02-02');
		expect([taken.settingsAdopted, taken.state.settingsAt]).toEqual([true, 200]);
		expect(mergeSync(here, [older], NOW).settingsAdopted).toBe(false);
	});

	it('keeps this phone’s own volume, sounds and reminders', () => {
		const mine = { ...settings, volume: 20, soundPack: 'meow' as const };
		const there = remote({ settingsAt: 9, settings: sharedSettings({ ...edited, volume: 90 }) });
		const merged = mergeSync(state({ settings: mine }), [there], NOW);
		expect(merged.state.settings).toMatchObject({ volume: 20, soundPack: 'meow' });
		expect(merged.state.settings.startDate).toBe('2026-02-02');
	});

	it('does not give this phone a sound pack it never had', () => {
		const there = remote({ settingsAt: 9, settings: sharedSettings(edited) });
		const merged = mergeSync(state(), [there], NOW);
		expect(merged.state.settings.soundPack).toBeUndefined();
		expect(merged.state.settings.motion).toBeUndefined();
	});

	it('is not taken over at all while a session is running, but the history is', () => {
		const there = remote({
			settingsAt: 9,
			settings: sharedSettings(edited),
			log: [entry('a', 1000)]
		});
		const merged = mergeSync(state(), [there], NOW, true);
		expect(merged.state.settings).toBe(settings);
		expect([merged.settingsAdopted, merged.added]).toEqual([false, 1]);
	});

	it('is taken from a finished phone by one that is still asking its first questions, even if newer here', () => {
		const asking = { ...settings, setup: 'ask-date' as const };
		const there = remote({ settingsAt: 5, settings: sharedSettings(edited) });
		const merged = mergeSync(state({ settings: asking, settingsAt: 900 }), [there], NOW);
		expect(merged.state.settings).toMatchObject({ startDate: '2026-02-02', setup: 'done' });
	});

	it('never takes the settings of a phone that is still asking its first questions', () => {
		const asking = { ...settings, setup: 'ask-date' as const };
		const there = remote({ settingsAt: 5000, settings: sharedSettings(asking) });
		expect(mergeSync(state({ settingsAt: 1 }), [there], NOW).settingsAdopted).toBe(false);
	});

	it('does not count the same settings as news', () => {
		const same = remote({ settingsAt: 500, settings: sharedSettings(settings) });
		const merged = mergeSync(state({ settingsAt: 1 }), [same], NOW);
		expect([merged.settingsAdopted, merged.state.settingsAt]).toEqual([false, 500]);
	});
});

describe('what a phone writes', () => {
	it('is the same until something changes, whatever time it is', () => {
		const a = buildSyncFile('me', state({ log: [entry('a', 1000)] }), 1);
		const b = buildSyncFile('me', state({ log: [entry('a', 1000)] }), 2);
		expect(fingerprint(a)).toBe(fingerprint(b));
		expect(fingerprint(buildSyncFile('me', state({ log: [] }), 1))).not.toBe(fingerprint(a));
	});
});
