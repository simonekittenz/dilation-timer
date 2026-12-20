/**
 * Properties: things that must hold for any input of a given kind, not just the examples the other specs use.
 * fast-check makes the inputs, and when one fails it shrinks it to a small case and prints a seed to replay it
 * (`{ seed }` as the second argument of `test.prop`). Keep each property to one plain sentence.
 */
import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { at, moved } from './arrays';
import { dayNumber, addDays, toDateString } from './dates';
import { defaultSettings } from './defaults';
import {
	B_ARM,
	DILATOR_SETS,
	SOUL_SOURCE,
	placeBySize,
	removeSet,
	withPicked,
	withSet
} from './dilatorSets';
import { WIH_DILATORS } from './dilators';
import { addNextTo, swapDilators, type Side } from './dilatorSwap';
import { cleanPattern, onPatternDay, toggleWeekday } from './dayPattern';
import { migrateSettings } from './migrate';
import { nextSessionDate, plannedPhase, slotsForDate } from './schedule';
import { alignLog } from './dilatorLinks';
import { buildSyncFile, mergeSync, type SyncState } from './syncMerge';
import {
	chainPhases,
	copyPhaseAfter,
	findPhaseProblems,
	phaseLength,
	pushBackPhase,
	resizePhase
} from './phases';
import type { DayPattern, Dilator, LogEntry, Phase, Settings, Step } from './types';

const sum = (steps: Step[]) => steps.reduce((total, s) => total + s.minutes, 0);
const idsOf = (list: readonly { id: string }[]) => list.map((d) => d.id);

// ---- generators

const POOL: Dilator[] = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({
	id,
	name: id.toUpperCase(),
	color: '#fff',
	diameterMm: 20 + i * 3
}));
const POOL_IDS = idsOf(POOL);

/** Steps on some of the pool's dilators, each once, in the order of the pool (smallest first). */
const stepsArb = fc
	.subarray(POOL_IDS, { minLength: 1 })
	.chain((ids) =>
		fc
			.array(fc.integer({ min: 1, max: 90 }), { minLength: ids.length, maxLength: ids.length })
			.map((minutes) => ids.map((dilatorId, i) => ({ dilatorId, minutes: at(minutes, i) })))
	);

/** A schedule with no gaps and no overlaps: phases of different lengths one after another, the last one maybe open. */
const scheduleArb = fc
	.tuple(
		fc.array(fc.tuple(stepsArb, fc.integer({ min: 1, max: 30 })), { minLength: 1, maxLength: 7 }),
		fc.boolean()
	)
	.map(([parts, openEnded]) => {
		let from = 1;
		return parts.map(([steps, length], i): Phase => {
			const phase: Phase = {
				id: `p${i}`,
				label: `Phase ${i}`,
				fromDay: from,
				toDay: openEnded && i === parts.length - 1 ? null : from + length - 1,
				slots: ['daily'],
				steps
			};
			from += length;
			return phase;
		});
	});

const everyDilator = [...WIH_DILATORS, ...SOUL_SOURCE, ...B_ARM];
const listArb = fc.shuffledSubarray(everyDilator);
const setArb = fc.constantFrom(...DILATOR_SETS);

const dateArb = fc
	.date({ min: new Date(1970, 0, 2), max: new Date(2200, 0, 1), noInvalidDate: true })
	.map(toDateString);

// ---- lists

describe('moving an item in a list', () => {
	const moveArb = fc.tuple(
		fc.array(fc.integer(), { minLength: 1, maxLength: 12 }),
		fc.nat(),
		fc.integer({ min: -15, max: 15 })
	);

	test.prop([moveArb])('gives the same items, only in another order', ([list, index, by]) => {
		const out = moved(list, index % list.length, by);
		expect([...out].sort((a, b) => a - b)).toEqual([...list].sort((a, b) => a - b));
	});

	test.prop([moveArb])('puts the item where it was sent, and back again', ([list, index, by]) => {
		const from = index % list.length;
		const to = from + by;
		fc.pre(to >= 0 && to < list.length);
		const out = moved(list, from, by);
		expect(at(out, to)).toBe(at(list, from));
		expect(moved(out, to, -by)).toEqual(list);
	});

	test.prop([moveArb])(
		'leaves the list alone when it would go off the end',
		([list, index, by]) => {
			const from = index % list.length;
			fc.pre(from + by < 0 || from + by >= list.length);
			expect(moved(list, from, by)).toEqual(list);
		}
	);
});

// ---- dilator sets

describe('placing a dilator by size', () => {
	const listWithSizes = fc.array(fc.option(fc.integer({ min: 10, max: 50 }), { nil: undefined }), {
		maxLength: 8
	});
	const dilator = (id: string, size: number | undefined): Dilator => ({
		id,
		name: id,
		color: '#fff',
		...(size === undefined ? {} : { diameterMm: size })
	});

	test.prop([listWithSizes, fc.option(fc.integer({ min: 10, max: 50 }), { nil: undefined })])(
		'adds it once and never moves what was there',
		(sizes, size) => {
			const list = sizes.map((s, i) => dilator(`x${i}`, s));
			const out = placeBySize(list, dilator('new', size));
			expect(out).toHaveLength(list.length + 1);
			expect(out.filter((d) => d.id !== 'new')).toEqual(list);
		}
	);

	test.prop([listWithSizes, fc.integer({ min: 10, max: 50 })])(
		'goes before the first one as big or bigger, or last when none is',
		(sizes, size) => {
			const list = sizes.map((s, i) => dilator(`x${i}`, s));
			const out = placeBySize(list, dilator('new', size));
			const firstBigger = list.findIndex((d) => (d.diameterMm ?? -Infinity) >= size);
			expect(out.findIndex((d) => d.id === 'new')).toBe(
				firstBigger === -1 ? list.length : firstBigger
			);
		}
	);
});

describe('adding a set', () => {
	test.prop([listArb, setArb])('keeps your order, whatever else comes in', (list, set) => {
		const had = new Set(idsOf(list));
		expect(withSet(list, set).filter((d) => had.has(d.id))).toEqual(list);
	});

	test.prop([listArb, setArb])('has all of the set afterwards, each dilator once', (list, set) => {
		const out = withSet(list, set);
		for (const d of set.dilators) expect(idsOf(out)).toContain(d.id);
		expect(new Set(idsOf(out)).size).toBe(out.length);
	});

	test.prop([listArb, setArb])('twice is the same as once', (list, set) => {
		const once = withSet(list, set);
		expect(withSet(once, set)).toEqual(once);
	});

	test.prop([listArb, setArb, fc.subarray(everyDilator.map((d) => d.id))])(
		'adds only what was picked',
		(list, set, picked) => {
			const had = new Set(idsOf(list));
			const added = withPicked(list, set, picked).filter((d) => !had.has(d.id));
			for (const d of added) expect(picked).toContain(d.id);
			for (const d of added) expect(set.dilators.map((s) => s.id)).toContain(d.id);
		}
	);
});

describe('removing a set', () => {
	const usedArb = fc.subarray(everyDilator.map((d) => d.id));

	test.prop([listArb, setArb, usedArb])('never takes one that a phase uses', (list, set, used) => {
		const out = removeSet(list, set, new Set(used));
		for (const id of used) expect(idsOf(out.dilators).includes(id)).toBe(idsOf(list).includes(id));
		for (const d of out.removed) expect(used).not.toContain(d.id);
	});

	test.prop([listArb, setArb, usedArb])(
		'splits the set into what went and what stayed, and keeps the order of the rest',
		(list, set, used) => {
			const out = removeSet(list, set, new Set(used));
			const own = new Set(set.dilators.map((d) => d.id));
			expect(new Set([...idsOf(out.removed), ...idsOf(out.kept)])).toEqual(
				new Set(idsOf(list).filter((id) => own.has(id)))
			);
			const gone = new Set(idsOf(out.removed));
			expect(out.dilators).toEqual(list.filter((d) => !gone.has(d.id)));
		}
	);
});

// ---- changing the schedule

describe('swapping dilators in a schedule', () => {
	const swapArb = fc.dictionary(fc.constantFrom(...POOL_IDS), fc.constantFrom(...POOL_IDS));
	const include = (p: Phase) => p.id !== 'p0';

	test.prop([scheduleArb, swapArb])('keeps every phase as long as it was', (phases, swap) => {
		const out = swapDilators(phases, swap, include).phases;
		out.forEach((p, i) => expect(sum(p.steps)).toBe(sum(at(phases, i).steps)));
	});

	test.prop([scheduleArb, swapArb])('uses each dilator at most once in a phase', (phases, swap) => {
		for (const p of swapDilators(phases, swap, include).phases) {
			expect(new Set(idsOf(p.steps.map((s) => ({ id: s.dilatorId })))).size).toBe(p.steps.length);
		}
	});

	test.prop([scheduleArb, swapArb])(
		'turns each dilator into what the swap says, once',
		(phases, swap) => {
			const out = swapDilators(phases, swap, include).phases;
			out.forEach((p, i) => {
				if (!include(p)) return;
				const expected = new Set(at(phases, i).steps.map((s) => swap[s.dilatorId] ?? s.dilatorId));
				expect(new Set(p.steps.map((s) => s.dilatorId))).toEqual(expected);
			});
		}
	);

	test.prop([scheduleArb, swapArb])(
		'leaves the phases that do not count exactly as they were',
		(phases, swap) => {
			const out = swapDilators(phases, swap, include).phases;
			phases.forEach((p, i) => {
				if (!include(p)) expect(at(out, i)).toBe(p);
			});
		}
	);
});

describe('adding a dilator next to another', () => {
	const addArb = fc.tuple(
		scheduleArb,
		fc.constantFrom(...POOL_IDS),
		fc.constantFrom(...POOL_IDS),
		fc.constantFrom<Side>('before', 'after'),
		fc.integer({ min: 1, max: 60 }),
		fc.boolean()
	);
	const everyPhase = () => true;

	test.prop([addArb])(
		'keeps sessions as long as they were, when asked to',
		([phases, id, anchor, side, minutes]) => {
			const out = addNextTo(
				phases,
				id,
				anchor,
				side,
				{ minutes, keepLength: true },
				everyPhase
			).phases;
			out.forEach((p, i) => expect(sum(p.steps)).toBe(sum(at(phases, i).steps)));
		}
	);

	test.prop([addArb])(
		'puts it in at most once, right beside the dilator it goes next to',
		([phases, id, anchor, side, minutes, keepLength]) => {
			const out = addNextTo(phases, id, anchor, side, { minutes, keepLength }, everyPhase).phases;
			out.forEach((p, i) => {
				expect(p.steps.filter((s) => s.dilatorId === id).length).toBeLessThanOrEqual(1);
				if (p === at(phases, i)) return;
				const where = p.steps.findIndex((s) => s.dilatorId === id);
				const next = at(p.steps, where + (side === 'before' ? 1 : -1));
				expect(next.dilatorId).toBe(anchor);
			});
		}
	);

	test.prop([addArb])(
		'only touches phases that use the dilator it goes next to, and counts them',
		([phases, id, anchor, side, minutes, keepLength]) => {
			const result = addNextTo(phases, id, anchor, side, { minutes, keepLength }, everyPhase);
			const changed = result.phases.filter((p, i) => p !== at(phases, i));
			expect(changed).toHaveLength(result.added);
			for (const p of changed)
				expect(
					phases.some((o) => o.id === p.id && o.steps.some((s) => s.dilatorId === anchor))
				).toBe(true);
		}
	);

	test.prop([addArb])(
		'never leaves a step with no minutes',
		([phases, id, anchor, side, minutes, keepLength]) => {
			const out = addNextTo(phases, id, anchor, side, { minutes, keepLength }, everyPhase).phases;
			for (const p of out) for (const s of p.steps) expect(s.minutes).toBeGreaterThanOrEqual(1);
		}
	);
});

describe('moving phases about', () => {
	const noProblems = (phases: Phase[]) => expect(findPhaseProblems(phases)).toEqual([]);

	test.prop([scheduleArb, fc.nat(), fc.integer({ min: -10, max: 200 })])(
		'changing where a phase ends leaves no gap or overlap',
		(phases, index, newEnd) => {
			noProblems(resizePhase(phases, at(phases, index % phases.length).id, newEnd));
		}
	);

	test.prop([scheduleArb, fc.nat(), fc.integer({ min: 1, max: 40 })])(
		'starting a phase later leaves no gap or overlap',
		(phases, index, days) => {
			noProblems(pushBackPhase(phases, at(phases, index % phases.length).id, days));
		}
	);

	test.prop([scheduleArb, fc.nat()])(
		'copying a phase leaves no gap or overlap, and adds exactly one phase',
		(phases, index) => {
			const out = copyPhaseAfter(phases, at(phases, index % phases.length).id, 'copy');
			noProblems(out);
			expect(out).toHaveLength(phases.length + 1);
		}
	);

	test.prop([
		fc.array(fc.tuple(fc.integer({ min: 1, max: 50 }), fc.integer({ min: 1, max: 30 })), {
			minLength: 1,
			maxLength: 7
		})
	])('tidying up lines phases up again and keeps each one as long as it was', (parts) => {
		const phases = parts.map(([from, length], i): Phase => ({
			id: `p${i}`,
			label: `P${i}`,
			fromDay: from,
			toDay: from + length - 1,
			slots: ['daily'],
			steps: []
		}));
		const out = chainPhases(phases);
		noProblems(out);
		out.forEach((p, i) => expect(phaseLength(p)).toBe(phaseLength(at(phases, i))));
	});
});

// ---- saved data

describe('opening saved settings', () => {
	const savedArb = fc.record({
		volume: fc.integer({ min: -100, max: 300 }),
		switchWindowMinutes: fc.integer({ min: -5, max: 30 }),
		setup: fc.constantFrom('ask-program', 'ask-dilators', 'ask-date', 'done', 'bogus', undefined),
		mascot: fc.constantFrom('bunny', 'kitty', 'dragon'),
		streak: fc.boolean(),
		dilators: fc.shuffledSubarray(WIH_DILATORS, { minLength: 1 })
	});

	test.prop([savedArb])('opening twice gives what opening once does', (saved) => {
		const once = migrateSettings({ ...defaultSettings(), ...saved } as never);
		expect(migrateSettings(once)).toEqual(once);
	});
});

// ---- dates

describe('counting days', () => {
	test.prop([dateArb, fc.integer({ min: -5000, max: 5000 })])(
		'the day number is how many days on, plus one',
		(date, n) => {
			expect(dayNumber(date, addDays(date, n))).toBe(n + 1);
		}
	);

	test.prop([dateArb, fc.integer({ min: -5000, max: 5000 })])(
		'adding days and taking them off again is no change',
		(date, n) => {
			expect(addDays(addDays(date, n), -n)).toBe(date);
		}
	);
});

// ---- days off

describe('days with and without sessions', () => {
	const patternArb: fc.Arbitrary<DayPattern | undefined> = fc.oneof(
		fc.constant(undefined),
		fc.constant<DayPattern>({ kind: 'every-other' }),
		fc
			.subarray([0, 1, 2, 3, 4, 5, 6], { minLength: 1, maxLength: 6 })
			.map((days): DayPattern => ({ kind: 'weekdays', days }))
	);
	const inPhase = (days: DayPattern | undefined, fromDay: number): Phase => ({
		id: 'p',
		label: 'P',
		fromDay,
		toDay: null,
		slots: ['daily'],
		steps: [{ dilatorId: 'a', minutes: 5 }],
		...(days ? { days } : {})
	});
	const scheduleOf = (start: string, phase: Phase): Settings => ({
		...defaultSettings(),
		startDate: start,
		phases: [phase]
	});
	const caseArb = fc.tuple(dateArb, fc.integer({ min: 1, max: 30 }), patternArb);

	test.prop([caseArb, fc.integer({ min: 0, max: 400 })])(
		'every other day alternates, from the first day of the phase',
		([start, fromDay], n) => {
			const phase = inPhase({ kind: 'every-other' }, fromDay);
			const day = (k: number) => onPatternDay(phase, start, addDays(start, fromDay - 1 + k));
			expect(day(n)).toBe(n % 2 === 0);
		}
	);

	test.prop([caseArb, fc.subarray([0, 1, 2, 3, 4, 5, 6], { minLength: 1, maxLength: 6 })])(
		'chosen weekdays give exactly that many session days in any week',
		([start, fromDay], days) => {
			const phase = inPhase({ kind: 'weekdays', days }, fromDay);
			const week = Array.from({ length: 7 }, (_, k) =>
				onPatternDay(phase, start, addDays(start, k))
			);
			expect(week.filter(Boolean)).toHaveLength(days.length);
		}
	);

	test.prop([caseArb])('the day has slots exactly when it is planned', ([start, fromDay, days]) => {
		const settings = scheduleOf(start, inPhase(days, fromDay));
		for (let k = fromDay - 1; k < fromDay + 14; k++) {
			const date = addDays(start, k);
			expect(slotsForDate(settings, date, '00:00', []).length > 0).toBe(
				plannedPhase(settings, date) !== undefined
			);
		}
	});

	test.prop([caseArb, fc.integer({ min: 0, max: 60 })])(
		'the next session day is a session day, with none before it',
		([start, fromDay, days], k) => {
			const settings = scheduleOf(start, inPhase(days, fromDay));
			const from = addDays(start, k);
			const next = nextSessionDate(settings, from);
			fc.pre(next !== null);
			expect(plannedPhase(settings, next as string)).toBeDefined();
			for (let d = from; d < (next as string); d = addDays(d, 1))
				expect(plannedPhase(settings, d)).toBeUndefined();
		}
	);

	test.prop([
		fc.subarray([0, 1, 2, 3, 4, 5, 6], { minLength: 2, maxLength: 5 }),
		fc.integer({ min: 0, max: 6 })
	])('switching a weekday twice is no change', (days, day) => {
		const pattern = cleanPattern({ kind: 'weekdays', days });
		expect(toggleWeekday(toggleWeekday(pattern, day), day)).toEqual(pattern);
	});

	test.prop([patternArb])('cleaning twice is the same as cleaning once', (pattern) => {
		const once = cleanPattern(pattern);
		expect(cleanPattern(once)).toEqual(once);
	});
});

describe('merging the history of two phones', () => {
	const NOW = Date.UTC(2026, 11, 19);
	const base = { ...defaultSettings(new Date(2026, 0, 1)), setup: 'done' as const };
	const ids = ['a', 'b', 'c', 'd', 'e', 'f'];

	const entry = (id: string): LogEntry => ({
		id,
		date: '2026-03-02',
		slot: null,
		startedAt: 1000 * (ids.indexOf(id) + 1),
		finishedAt: 1000 * (ids.indexOf(id) + 1) + 500,
		steps: []
	});

	/** One phone: some of the entries, and some it has deleted. */
	const phoneArb = fc.tuple(fc.subarray(ids), fc.subarray(ids)).map(([have, gone]): SyncState => ({
		settings: base,
		settingsAt: 0,
		log: have
			.filter((id) => !gone.includes(id))
			.map(entry)
			.sort((x, y) => y.finishedAt - x.finishedAt),
		deleted: Object.fromEntries(gone.map((id) => [id, NOW - 1000]))
	}));

	const merge = (me: SyncState, you: SyncState) =>
		mergeSync(me, [buildSyncFile('you', you, NOW)], NOW).state;
	const idsIn = (s: SyncState) => s.log.map((e) => e.id);

	test.prop([phoneArb, phoneArb])('gives both phones the same history, whoever merges', (a, b) => {
		expect(idsIn(merge(a, b))).toEqual(idsIn(merge(b, a)));
	});

	test.prop([phoneArb, phoneArb])('never brings back an entry that anyone deleted', (a, b) => {
		const merged = merge(a, b);
		for (const id of [...Object.keys(a.deleted), ...Object.keys(b.deleted)]) {
			expect(idsIn(merged)).not.toContain(id);
		}
	});

	test.prop([phoneArb, phoneArb])('keeps every entry that nobody deleted', (a, b) => {
		const gone = new Set([...Object.keys(a.deleted), ...Object.keys(b.deleted)]);
		const wanted = [...idsIn(a), ...idsIn(b)].filter((id) => !gone.has(id));
		expect(new Set(idsIn(merge(a, b)))).toEqual(new Set(wanted));
	});

	test.prop([phoneArb, phoneArb])('is newest first, with each entry once', (a, b) => {
		const out = merge(a, b).log;
		expect(new Set(idsIn(merge(a, b))).size).toBe(out.length);
		expect(out.map((e) => e.finishedAt)).toEqual(
			out.map((e) => e.finishedAt).sort((x, y) => y - x)
		);
	});

	test.prop([phoneArb, phoneArb])('is no change the second time', (a, b) => {
		const once = merge(a, b);
		const twice = merge(once, b);
		expect(idsIn(twice)).toEqual(idsIn(once));
		expect(twice.log).toBe(once.log);
	});
});

describe('tying the history to the dilators by id', () => {
	const names = ['Dilator 0', 'Dilator 1', 'Dilator 2', 'Old name'];
	const dilatorsArb = fc
		.shuffledSubarray(['d0', 'd1', 'd2'], { minLength: 1 })
		.chain((ids) =>
			fc
				.array(fc.constantFrom(...names), { minLength: ids.length, maxLength: ids.length })
				.map((ns) => ids.map((id, i): Dilator => ({ id, name: at(ns, i), color: '#fff' })))
		);
	const stepArb = fc.record({
		label: fc.constantFrom(...names),
		dilatorId: fc.option(fc.constantFrom('d0', 'd1', 'd2', 'gone'), { nil: undefined }),
		plannedMinutes: fc.integer({ min: 1, max: 60 }),
		actualSeconds: fc.integer({ min: 0, max: 4000 })
	});
	const logArb = fc.array(
		fc.record({
			id: fc.uuid(),
			date: fc.constant('2026-03-02'),
			slot: fc.constant('morning' as const),
			startedAt: fc.constant(0),
			finishedAt: fc.constant(1),
			steps: fc.array(stepArb, { maxLength: 4 })
		}),
		{ maxLength: 6 }
	);

	test.prop([logArb, dilatorsArb])(
		'doing it twice is the same as doing it once',
		(log, dilators) => {
			const once = alignLog(log, dilators);
			expect(alignLog(once, dilators)).toBe(once);
		}
	);

	test.prop([logArb, dilatorsArb])(
		'only ever changes which dilator a step is and what it is called',
		(log, dilators) => {
			const strip = (l: LogEntry[]) =>
				l.map((e) => ({
					...e,
					steps: e.steps.map(({ label: _l, dilatorId: _d, ...rest }) => rest)
				}));
			expect(strip(alignLog(log, dilators))).toEqual(strip(log));
		}
	);

	test.prop([logArb, dilatorsArb])(
		'gives a step the name of the dilator it is tied to',
		(log, dilators) => {
			for (const entry of alignLog(log, dilators)) {
				for (const step of entry.steps) {
					const dilator = dilators.find((d) => d.id === step.dilatorId);
					if (dilator) expect(step.label).toBe(dilator.name);
				}
			}
		}
	);
});
