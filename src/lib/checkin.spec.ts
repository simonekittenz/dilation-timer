import { describe, expect, it } from 'vitest';
import { createBackup, parseBackup } from './backup';
import {
	READY_MADE,
	checkedIn,
	checkinOf,
	isReadyMade,
	cleanAnswers,
	cleanCheckin,
	cleanStored,
	defaultCheckin,
	describeAnswer,
	level,
	measureStart,
	measureStep,
	tone,
	newField,
	notesFor,
	questions,
	seriesFor,
	topLevel,
	withCheckin
} from './checkin';
import { at } from './arrays';
import { buildSummaryHtml } from './checkinSummary';
import { defaultSettings } from './defaults';
import { migrateSettings } from './migrate';
import { buildSettings, messagesToText } from './settingsDraft';
import { mergeSync, type SyncFile, type SyncState } from './syncMerge';
import type { LogEntry } from './types';

const fields = defaultCheckin().fields;
const field = (id: string) => {
	const found = fields.find((f) => f.id === id);
	if (!found) throw new Error(id);
	return found;
};
const entry = (id: string, date: string, answers?: Record<string, number | string>): LogEntry => ({
	id,
	date,
	slot: 'morning',
	startedAt: Date.parse(date),
	finishedAt: Date.parse(date) + 1000,
	steps: [],
	...(answers ? { checkin: { at: 1, answers } } : {})
});

describe('the check-in settings', () => {
	it('starts off, with the five ready-made questions on', () => {
		const c = defaultCheckin();
		expect(c.on).toBe(false);
		expect(c.fields.map((f) => f.id)).toEqual(READY_MADE.map((f) => f.id));
		expect(c.fields.every((f) => f.on)).toBe(true);
		expect(
			questions({
				...defaultSettings(),
				checkin: { ...c, fields: [{ ...field('pain'), on: false }] }
			})
		).toEqual([]);
	});

	it('repairs what was saved: bad fields go, limits hold, the ready-made ones come back switched off', () => {
		const clean = cleanCheckin({
			on: true,
			fields: [
				{ id: 'pain', label: '  Ache   today ', kind: 'scale', max: 99 },
				{ id: 'pain', label: 'Twice', kind: 'scale' },
				{ id: 'c-one', label: 'Mood', kind: 'choice', choices: ['Low', 'Low', ' ', 'High'] },
				{ id: 'c-two', label: 'Few', kind: 'choice', choices: ['Only'] },
				{ id: 'BAD ID', label: 'x', kind: 'note' },
				{ id: 'c-three', label: '', kind: 'note' },
				{ id: 'c-four', label: 'x', kind: 'other' },
				null
			]
		});
		expect(clean.on).toBe(true);
		expect(clean.fields.slice(0, 3)).toEqual([
			{ id: 'pain', label: 'Ache today', kind: 'scale', on: true, max: 10 },
			{ id: 'c-one', label: 'Mood', kind: 'choice', on: true, choices: ['Low', 'High'] },
			{ id: 'c-two', label: 'Few', kind: 'choice', on: true, choices: ['No', 'Yes'] }
		]);
		expect(clean.fields.filter((f) => !f.on).map((f) => f.id)).toEqual([
			'bleeding',
			'insertion',
			'depth',
			'removal',
			'notes'
		]);
		expect(cleanCheckin(null)).toEqual(defaultCheckin());
		expect(cleanCheckin({ fields: Array(30).fill(newField()) }).fields.length).toBeLessThanOrEqual(
			12
		);
	});

	it('is kept when the settings are saved, loaded and stored', () => {
		const checkin = { ...defaultCheckin(), on: true };
		const draft = { ...defaultSettings(new Date(2026, 0, 1)), checkin };
		const built = buildSettings(draft, messagesToText(draft.messages));
		expect(built?.checkin).toEqual(checkin);
		expect(migrateSettings(JSON.parse(JSON.stringify(built)) as typeof draft).checkin).toEqual(
			checkin
		);
		expect(migrateSettings({}).checkin).toBeUndefined();
	});

	it('measures something, like depth, in a unit of your choice', () => {
		const depth = field('depth');
		expect(depth).toMatchObject({ kind: 'measure', unit: 'in' });
		expect(
			cleanCheckin({ fields: [{ ...depth, unit: '  centimetres please  ' }] }).fields[0]?.unit
		).toBe('centimet');
		expect(cleanCheckin({ fields: [{ ...depth, unit: '' }] }).fields[0]?.unit).toBe('in');
		expect(newField('measure')).toMatchObject({
			kind: 'measure',
			unit: 'in',
			start: 6,
			step: 0.5,
			on: true
		});
		expect(cleanAnswers({ depth: 5.256 }, fields)).toEqual({ depth: 5.26 });
		expect(cleanAnswers({ depth: -3 }, fields)).toEqual({ depth: 0 });
		expect(cleanAnswers({ depth: 5000 }, fields)).toEqual({ depth: 999 });
		expect(cleanAnswers({ depth: '5' }, fields)).toEqual({});
		expect(describeAnswer(depth, 5.5)).toBe('5.5 in');
		expect(level(depth, 5.5)).toBe(5.5);
		expect(topLevel(depth, [3.2, 5.5])).toBe(6);
		expect(topLevel(depth)).toBe(1);
	});

	it('knows its own questions from the ready-made ones, and starts from the default when never set up', () => {
		expect(isReadyMade(field('pain'))).toBe(true);
		expect(isReadyMade(newField('note'))).toBe(false);
		expect(checkinOf(defaultSettings())).toEqual(defaultCheckin());
	});

	it('starts a measure where people usually are, unless they said otherwise', () => {
		const depth = field('depth');
		expect([measureStart(depth), measureStep(depth)]).toEqual([6, 0.5]);
		const bare = { ...depth, start: undefined, step: undefined };
		expect([measureStart(bare), measureStep(bare)]).toEqual([6, 0.5]);
		expect([measureStart({ ...bare, unit: 'cm' }), measureStep({ ...bare, unit: 'cm' })]).toEqual([
			15, 1
		]);
		expect([measureStart({ ...bare, unit: 'mm' }), measureStep({ ...bare, unit: 'mm' })]).toEqual([
			150, 5
		]);
		const kept = cleanCheckin({ fields: [{ ...depth, start: 5.256, step: 0.25 }] }).fields[0];
		expect([kept?.start, kept?.step]).toEqual([5.26, 0.25]);
		const odd = cleanCheckin({ fields: [{ ...depth, start: -1, step: 0 }] }).fields[0];
		expect([odd?.start, odd?.step]).toEqual([undefined, undefined]);
	});

	it('says how good an answer is, so it can be coloured, and lets a question flip which end is good', () => {
		const pain = field('pain');
		expect([0, 3, 5, 8, 10].map((n) => tone(pain, n))).toEqual([0, 1, 2, 3, 4]);
		expect(['None', 'Spotting', 'More'].map((c) => tone(field('bleeding'), c))).toEqual([0, 2, 4]);
		expect(tone({ ...pain, better: 'high' }, 10)).toBe(0);
		expect(tone({ ...pain, better: 'high' }, 0)).toBe(4);
		expect(tone(field('depth'), 6)).toBeNull();
		expect(tone(field('notes'), 'x')).toBeNull();
		expect(tone(pain, undefined)).toBeNull();
		expect(tone(field('bleeding'), 'Lots')).toBeNull();
		expect(cleanCheckin({ fields: [{ ...pain, better: 'high' }] }).fields[0]?.better).toBe('high');
		expect(
			cleanCheckin({ fields: [{ ...pain, better: 'sideways' }] }).fields[0]?.better
		).toBeUndefined();
		expect(
			cleanCheckin({ fields: [{ ...field('notes'), better: 'high' }] }).fields[0]?.better
		).toBeUndefined();
	});

	it('makes your own questions', () => {
		expect(newField('scale')).toMatchObject({ kind: 'scale', max: 10, on: true });
		expect(newField('choice').choices).toEqual(['No', 'Yes']);
		expect(newField('note').kind).toBe('note');
		expect(newField('note').id).toMatch(/^c-/);
	});
});

describe('answers', () => {
	it('keeps only what each question can hold', () => {
		expect(
			cleanAnswers(
				{ pain: 14.4, bleeding: 'Spotting', insertion: 5, notes: '  sore  ', gone: 3, removal: '' },
				fields
			)
		).toEqual({ pain: 10, bleeding: 'Spotting', notes: 'sore' });
		expect(cleanAnswers({ pain: -2 }, fields)).toEqual({ pain: 0 });
		expect(cleanAnswers('nope', fields)).toEqual({});
		expect(cleanAnswers({ notes: 'x'.repeat(5000) }, fields).notes).toHaveLength(2000);
	});

	it('keeps what an entry says, even for a question that was removed since', () => {
		expect(cleanStored({ at: 5, answers: { old: 'x', n: 3, bad: {}, e: '' } })).toEqual({
			at: 5,
			answers: { old: 'x', n: 3 }
		});
		for (const raw of [
			null,
			{},
			{ at: 'x', answers: {} },
			{ at: 1, answers: {} },
			{ at: 1, answers: [] }
		])
			expect(cleanStored(raw)).toBeUndefined();
	});

	it('puts answers on one entry, replacing or taking them away', () => {
		const log = [entry('a', '2026-12-01'), entry('b', '2026-12-02')];
		const set = withCheckin(log, 'a', { pain: 3, bogus: 1 }, fields, 99);
		expect(at(set, 0).checkin).toEqual({ at: 99, answers: { pain: 3 } });
		expect(at(set, 1)).toBe(at(log, 1));
		expect(at(withCheckin(set, 'a', {}, fields, 100), 0)).not.toHaveProperty('checkin');
	});

	it('describes an answer in the words people use', () => {
		expect(describeAnswer(field('pain'), 4)).toBe('4/10');
		expect(describeAnswer(field('bleeding'), 'None')).toBe('None');
		expect(level(field('bleeding'), 'More')).toBe(2);
		expect(level(field('bleeding'), 'Lots')).toBeNull();
		expect(level(field('notes'), 'hi')).toBeNull();
		expect(topLevel(field('pain'))).toBe(10);
		expect(topLevel(field('bleeding'))).toBe(2);
	});
});

describe('trends', () => {
	const log = [
		entry('1', '2026-12-20', { pain: 4, bleeding: 'None', notes: 'tired', depth: 4 }),
		entry('2', '2026-12-20', { pain: 5, bleeding: 'Spotting', depth: 5.5 }),
		entry('3', '2026-12-10', { pain: 8 }),
		entry('4', '2026-09-01', { pain: 9, notes: 'long ago' }),
		{ ...entry('5', '2026-12-21', { pain: 1 }), skipped: true },
		entry('6', '2026-12-22')
	];

	it('shows one point per day, oldest first: a scale is averaged and a choice shows the worst', () => {
		expect(seriesFor(log, field('pain'), '2026-12-23', 30)).toEqual([
			{ date: '2026-12-10', value: 8 },
			{ date: '2026-12-20', value: 4.5 }
		]);
		expect(seriesFor(log, field('bleeding'), '2026-12-23', 30)).toEqual([
			{ date: '2026-12-20', value: 1 }
		]);
		expect(seriesFor(log, field('depth'), '2026-12-23', 30)).toEqual([
			{ date: '2026-12-20', value: 4.75 }
		]);
		expect(seriesFor(log, field('pain'), '2026-12-23')).toHaveLength(3);
		expect(seriesFor(log, field('pain'), '2026-12-23', 90)).toHaveLength(2);
	});

	it('lists notes newest first and counts the sessions that were checked in', () => {
		expect(notesFor(log, field('notes'), '2026-12-23')).toEqual([
			{ date: '2026-12-20', text: 'tired' },
			{ date: '2026-09-01', text: 'long ago' }
		]);
		expect(notesFor(log, field('notes'), '2026-12-23', 30)).toHaveLength(1);
		expect(checkedIn(log)).toBe(4);
	});
});

describe('moving the history around', () => {
	it('survives a backup and restore', () => {
		const settings = { ...defaultSettings(new Date(2026, 0, 1)), checkin: defaultCheckin() };
		const log = [entry('a', '2026-12-20', { pain: 3, notes: 'ok' })];
		const parsed = parseBackup(JSON.stringify(createBackup(settings, log)));
		if (!parsed.ok) throw new Error(parsed.error);
		expect(at(parsed.log, 0).checkin).toEqual({ at: 1, answers: { pain: 3, notes: 'ok' } });
		expect(parsed.settings.checkin).toEqual(defaultCheckin());
	});

	it('syncs between phones, and the last change to a check-in wins', () => {
		const settings = defaultSettings(new Date(2026, 0, 1));
		const here = entry('a', '2026-12-20', { pain: 3 });
		const local: SyncState = { settings, settingsAt: 0, log: [here], deleted: {} };
		const there = (e: LogEntry): SyncFile => ({
			app: 'dilation-timer-sync',
			version: 1,
			deviceId: 'phone-2',
			writtenAt: 1,
			settingsAt: 0,
			settings,
			log: [e],
			deleted: {}
		});
		const edited = { ...here, checkin: { at: 50, answers: { pain: 6 } } };
		const merged = mergeSync(local, [there(edited)], 100);
		expect(at(merged.state.log, 0).checkin).toEqual({ at: 50, answers: { pain: 6 } });
		const older = { ...here, checkin: { at: 0, answers: { pain: 9 } } };
		expect(mergeSync(local, [there(older)], 100).state.log).toBe(local.log);
		const added = mergeSync(
			{ ...local, log: [{ ...here, checkin: undefined }] },
			[there(here)],
			100
		);
		expect(at(added.state.log, 0).checkin).toEqual(here.checkin);
	});
});

describe('the summary to share', () => {
	const settings = {
		...defaultSettings(new Date(2026, 0, 1)),
		checkin: { ...defaultCheckin(), on: true }
	};
	const log = [
		entry('1', '2026-12-20', { pain: 4, bleeding: 'None', depth: 6, notes: '<b>tired</b> & sore' }),
		entry('2', '2026-12-10', { pain: 8, bleeding: 'Spotting', insertion: 'Hard' }),
		entry('3', '2026-12-22')
	];

	it('has a chart per question, the notes, a table and the disclaimer, and escapes what was typed', () => {
		const html = buildSummaryHtml(settings, log, '2026-12-23', 30);
		expect(html).toContain('Dilation check-in summary');
		expect(html).toContain('3 sessions logged, 2 with a check-in.');
		expect(html).toContain('<svg');
		expect(html).toContain('Lowest 4, highest 8 (out of 10), across 2 days.');
		expect(html).toContain('Smallest 6 in, largest 6 in, across 1 day.');
		expect(html).toContain('Every check-in');
		expect(html).toContain('4/10');
		expect(html).toContain('&#60;b&#62;tired&#60;/b&#62; &#38; sore');
		expect(html).not.toContain('<b>tired</b>');
		expect(html).toContain('not a medical diagnosis');
	});

	it('copes with nothing filled in, nothing switched on, and everything-so-far', () => {
		expect(buildSummaryHtml(settings, [entry('1', '2026-12-20')], '2026-12-23', 30)).toContain(
			'Not filled in during this time.'
		);
		const none = { ...settings, checkin: { ...defaultCheckin(), fields: [] } };
		expect(buildSummaryHtml(none, log, '2026-12-23', null)).toContain('No check-in questions');
		const all = buildSummaryHtml(settings, log, '2026-12-23', null);
		expect(all).toContain('Everything so far');
		expect(buildSummaryHtml(settings, [], '2026-12-23', null)).toContain('0 sessions logged');
	});
});
