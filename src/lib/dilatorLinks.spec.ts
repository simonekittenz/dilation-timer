import { describe, expect, it } from 'vitest';
import { at } from './arrays';
import { alignLog, renamedKeys } from './dilatorLinks';
import { migrateLog } from './migrate';
import type { Dilator, LogEntry } from './types';

const dilator = (id: string, name: string): Dilator => ({ id, name, color: '#fff' });
const D0 = dilator('d0', 'Dilator 0');
const D1 = dilator('d1', 'Dilator 1');

const entry = (id: string, labels: { label: string; dilatorId?: string }[]): LogEntry => ({
	id,
	date: '2026-03-02',
	slot: 'morning',
	startedAt: 0,
	finishedAt: 1,
	steps: labels.map((l) => ({ ...l, plannedMinutes: 10, actualSeconds: 600 }))
});

describe('tying the history to the dilators by id', () => {
	it('links a step from before ids were kept by its name, so the history is not lost', () => {
		const log = [entry('a', [{ label: 'Dilator 0' }, { label: 'Dilator 1' }])];
		const out = alignLog(log, [D0, D1]);
		expect(at(out, 0).steps.map((s) => [s.label, s.dilatorId])).toEqual([
			['Dilator 0', 'd0'],
			['Dilator 1', 'd1']
		]);
	});

	it('follows a dilator that was renamed: the history says the new name, still the same dilator', () => {
		const log = [
			entry('new', [{ label: 'Dilator 0', dilatorId: 'd0' }]),
			entry('old', [{ label: 'Dilator 0', dilatorId: 'd0' }])
		];
		const renamed = alignLog(log, [{ ...D0, name: 'Dilator #0' }, D1]);
		expect(renamed.flatMap((e) => e.steps.map((s) => [s.label, s.dilatorId]))).toEqual([
			['Dilator #0', 'd0'],
			['Dilator #0', 'd0']
		]);
	});

	it('leaves a step alone that it cannot tie to anything: renamed in the past, removed, or two with the same name', () => {
		const log = [
			entry('a', [{ label: 'Gone' }]),
			entry('b', [{ label: 'Twin' }]),
			entry('c', [{ label: 'Whatever', dilatorId: 'removed' }])
		];
		const out = alignLog(log, [dilator('t1', 'Twin'), dilator('t2', 'Twin'), D0]);
		expect(out).toBe(log);
	});

	it('gives the very same list when there is nothing to change', () => {
		const log = [entry('a', [{ label: 'Dilator 0', dilatorId: 'd0' }])];
		expect(alignLog(log, [D0])).toBe(log);
		expect(alignLog([], [D0])).toEqual([]);
	});

	it('keeps everything else about the entries', () => {
		const log = [{ ...entry('a', [{ label: 'Dilator 0' }]), custom: true, skipped: false }];
		const out = at(alignLog(log, [D0]), 0);
		expect(out).toMatchObject({ id: 'a', custom: true, date: '2026-03-02' });
		expect(at(out.steps, 0)).toMatchObject({ plannedMinutes: 10, actualSeconds: 600 });
	});

	it('is part of loading a history that was saved before (old data keeps working)', () => {
		const old = [
			{
				id: 'x',
				date: '2025-01-01',
				slot: 'morning',
				startedAt: 0,
				finishedAt: 1,
				steps: [{ label: 'Dilator 0', plannedMinutes: 5, actualSeconds: 300 }]
			}
		] as unknown as LogEntry[];
		expect(at(at(migrateLog(old, [D0]), 0).steps, 0).dilatorId).toBe('d0');
		expect(at(at(migrateLog(old), 0).steps, 0).dilatorId).toBeUndefined();
	});
});

describe('things kept by a dilator’s name follow it when it is renamed', () => {
	const kept = { 'Dilator 0': { ms: 60_000 }, 'Dilator 1': { ms: 90_000 } };

	it('moves the entry to the new name', () => {
		const out = renamedKeys(kept, [D0, D1], [{ ...D0, name: 'Dilator #0' }, D1]);
		expect(out).toEqual({ 'Dilator #0': { ms: 60_000 }, 'Dilator 1': { ms: 90_000 } });
	});

	it('is the very same object when nothing was renamed, or there is nothing kept', () => {
		expect(renamedKeys(kept, [D0, D1], [D0, D1])).toBe(kept);
		expect(renamedKeys(undefined, [D0], [{ ...D0, name: 'X' }])).toBeUndefined();
		expect(renamedKeys(kept, [D0], [{ ...D1, id: 'new', name: 'Other' }])).toBe(kept);
	});

	it('does not overwrite what is already kept under the new name', () => {
		const out = renamedKeys(kept, [D0, D1], [{ ...D0, name: 'Dilator 1' }, D1]);
		expect(out).toBe(kept);
	});
});
