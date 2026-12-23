import { addDays } from './dates';
import type { LogEntry, Settings } from './types';

/**
 * The optional check-in after a session: how it felt, in the person's own words and scales. Every question is a field they
 * can switch off, rename or give other choices, and they can add their own. It is a private record for looking back (and
 * showing a surgeon), never advice.
 */
export type CheckinKind = 'scale' | 'choice' | 'measure' | 'note';

export interface CheckinField {
	/** 'pain', 'bleeding', 'insertion', 'removal' and 'notes' are the ready-made ones; yours start with "c-". */
	id: string;
	label: string;
	kind: CheckinKind;
	on: boolean;
	/** A scale runs from 0 to this number. */
	max?: number;
	/** A choice lists its answers from the lowest to the highest. */
	choices?: string[];
	/** A measure is a number with a unit ("in", "cm"), like how deep. */
	unit?: string;
}

export interface CheckinSettings {
	/** Whether the check-in is asked after a finished session at all. Off until someone turns it on. */
	on: boolean;
	fields: CheckinField[];
}

/** What was said for each field, by field id: a number on a scale, the words of a choice, or a note. */
export type Answers = Record<string, number | string>;

/** What one entry in the history keeps. `at` is when it was last changed, so the newest edit wins between phones. */
export interface StoredCheckin {
	at: number;
	answers: Answers;
}

export const MAX_FIELDS = 12;
export const MAX_NOTE = 2000;
const LABEL = 40;
const CHOICE = 24;
const UNIT = 8;
export const MAX_MEASURE = 999;

const EASY = ['Easy', 'OK', 'Hard'];

export const READY_MADE: readonly CheckinField[] = [
	{ id: 'pain', label: 'Pain or discomfort', kind: 'scale', on: true, max: 10 },
	{
		id: 'bleeding',
		label: 'Bleeding',
		kind: 'choice',
		on: true,
		choices: ['None', 'Spotting', 'More']
	},
	{ id: 'insertion', label: 'Insertion', kind: 'choice', on: true, choices: EASY },
	{ id: 'depth', label: 'Depth', kind: 'measure', on: true, unit: 'in' },
	{ id: 'removal', label: 'Removal', kind: 'choice', on: true, choices: EASY },
	{ id: 'notes', label: 'Notes', kind: 'note', on: true }
];

export const defaultCheckin = (): CheckinSettings => ({
	on: false,
	fields: READY_MADE.map((f) => structuredClone(f))
});

export const isReadyMade = (field: CheckinField) => READY_MADE.some((f) => f.id === field.id);

export function newField(kind: CheckinKind = 'scale'): CheckinField {
	const id = `c-${crypto.randomUUID().slice(0, 8)}`;
	if (kind === 'choice')
		return { id, label: 'New question', kind, on: true, choices: ['No', 'Yes'] };
	if (kind === 'scale') return { id, label: 'New question', kind, on: true, max: 10 };
	if (kind === 'measure') return { id, label: 'New measurement', kind, on: true, unit: 'in' };
	return { id, label: 'New note', kind, on: true };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

const words = (v: unknown, limit: number) =>
	typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, limit) : '';

/** True the first time a value is met. */
function fresh(seen: Set<string>, value: string): boolean {
	if (seen.has(value)) return false;
	seen.add(value);
	return true;
}

const KINDS: readonly CheckinKind[] = ['scale', 'choice', 'measure', 'note'];

function cleanChoices(raw: unknown): string[] {
	const seen = new Set<string>();
	const choices = (Array.isArray(raw) ? raw : [])
		.map((c) => words(c, CHOICE))
		.filter((c) => c && fresh(seen, c));
	return choices.length >= 2 ? choices.slice(0, 6) : ['No', 'Yes'];
}

function cleanField(raw: unknown): CheckinField | null {
	if (!isRecord(raw) || typeof raw.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(raw.id))
		return null;
	const kind = KINDS.find((k) => k === raw.kind);
	const label = words(raw.label, LABEL);
	if (!kind || !label) return null;
	const field: CheckinField = { id: raw.id, label, kind, on: raw.on !== false };
	if (kind === 'scale') {
		const max = Math.round(Number(raw.max));
		field.max = Number.isFinite(max) ? Math.min(10, Math.max(2, max)) : 10;
	}
	if (kind === 'measure') field.unit = words(raw.unit, UNIT) || 'in';
	if (kind === 'choice') field.choices = cleanChoices(raw.choices);
	return field;
}

/** Whatever was saved, made safe to use: damaged fields are dropped, and the ready-made ones always come back. */
export function cleanCheckin(raw: unknown): CheckinSettings {
	const base = defaultCheckin();
	if (!isRecord(raw)) return base;
	const seen = new Set<string>();
	const fields = (Array.isArray(raw.fields) ? raw.fields : [])
		.map(cleanField)
		.filter((f): f is CheckinField => f !== null && fresh(seen, f.id))
		.slice(0, MAX_FIELDS);
	for (const ready of READY_MADE) {
		if (!seen.has(ready.id)) fields.push({ ...structuredClone(ready), on: false });
	}
	return { on: raw.on === true, fields: fields.slice(0, MAX_FIELDS) };
}

export const checkinOf = (settings: Settings): CheckinSettings =>
	settings.checkin ?? defaultCheckin();
export const questions = (settings: Settings): CheckinField[] =>
	checkinOf(settings).fields.filter((f) => f.on);

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (n: number, top: number) => Math.min(top, Math.max(0, n));

/** What one field makes of a value, or undefined when it cannot hold it. */
function cleanAnswer(field: CheckinField, value: unknown): number | string | undefined {
	if (field.kind === 'scale' && finite(value)) return clamp(Math.round(value), field.max ?? 10);
	if (field.kind === 'measure' && finite(value))
		return Math.round(clamp(value, MAX_MEASURE) * 100) / 100;
	if (field.kind === 'choice' && typeof value === 'string' && value) return value.slice(0, CHOICE);
	if (field.kind === 'note' && typeof value === 'string' && value.trim()) {
		return value.trim().slice(0, MAX_NOTE);
	}
	return undefined;
}

/** The answers the fields can hold: a number on its scale, a measurement, one of its choices, a note. Anything else is left out. */
export function cleanAnswers(raw: unknown, fields: readonly CheckinField[]): Answers {
	const answers: Answers = {};
	if (!isRecord(raw)) return answers;
	for (const field of fields) {
		const value = cleanAnswer(field, raw[field.id]);
		if (value !== undefined) answers[field.id] = value;
	}
	return answers;
}

/** The check-in an entry was saved with, if it still looks right. It keeps the words of fields that were later removed. */
export function cleanStored(raw: unknown): StoredCheckin | undefined {
	if (!isRecord(raw) || typeof raw.at !== 'number' || !isRecord(raw.answers)) return undefined;
	const answers: Answers = {};
	for (const [id, value] of Object.entries(raw.answers).slice(0, 40)) {
		if (typeof value === 'number' && Number.isFinite(value)) answers[id] = value;
		else if (typeof value === 'string' && value) answers[id] = value.slice(0, MAX_NOTE);
	}
	return Object.keys(answers).length ? { at: raw.at, answers } : undefined;
}

export const hasAnswers = (answers: Answers | undefined) =>
	!!answers && Object.keys(answers).length > 0;

/** How high an answer sits on its field: a number as it is, a choice by its place in the list. Notes have none. */
export function level(field: CheckinField, value: number | string | undefined): number | null {
	if (field.kind === 'scale' || field.kind === 'measure') {
		return typeof value === 'number' ? value : null;
	}
	if (field.kind === 'choice' && typeof value === 'string') {
		const at = (field.choices ?? []).indexOf(value);
		return at < 0 ? null : at;
	}
	return null;
}

/** The highest level a field can reach, for drawing it. A measure has no top, so it is the next whole number above what was measured. */
export function topLevel(field: CheckinField, values: readonly number[] = []): number {
	if (field.kind === 'measure') return Math.max(1, Math.ceil(Math.max(0, ...values)));
	return field.kind === 'scale' ? (field.max ?? 10) : Math.max(1, (field.choices?.length ?? 2) - 1);
}

export function describeAnswer(field: CheckinField, value: number | string): string {
	if (field.kind === 'scale') return `${value}/${field.max ?? 10}`;
	if (field.kind === 'measure') return `${value} ${field.unit ?? 'in'}`;
	return String(value);
}

export interface Point {
	date: string;
	/** A scale averages the day's answers; a choice shows the highest. */
	value: number;
}

export type Range = 30 | 90 | null;

/** One point per day with an answer, oldest first. `range` counts days back from today; null is everything. */
export function seriesFor(
	log: readonly LogEntry[],
	field: CheckinField,
	today: string,
	range: Range = null
): Point[] {
	const from = range === null ? '' : addDays(today, -range + 1);
	const days = new Map<string, number[]>();
	for (const entry of log) {
		if (entry.skipped || entry.date < from || entry.date > today) continue;
		const value = level(field, entry.checkin?.answers[field.id]);
		if (value !== null) days.set(entry.date, [...(days.get(entry.date) ?? []), value]);
	}
	return [...days.entries()]
		.map(([date, values]) => ({
			date,
			value:
				field.kind === 'choice'
					? Math.max(...values)
					: Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100
		}))
		.sort((a, b) => a.date.localeCompare(b.date));
}

/** Notes, newest first. */
export function notesFor(
	log: readonly LogEntry[],
	field: CheckinField,
	today: string,
	range: Range = null
): { date: string; text: string }[] {
	const from = range === null ? '' : addDays(today, -range + 1);
	return log
		.filter((e) => !e.skipped && e.date >= from && e.date <= today)
		.flatMap((e) => {
			const text = e.checkin?.answers[field.id];
			return typeof text === 'string' && text ? [{ date: e.date, text, at: e.startedAt }] : [];
		})
		.sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at)
		.map(({ date, text }) => ({ date, text }));
}

export const checkedIn = (log: readonly LogEntry[]) =>
	log.filter((e) => !e.skipped && hasAnswers(e.checkin?.answers)).length;

/** The same entry from two phones: the one whose check-in was changed last keeps it. */
export function newerCheckin(a: StoredCheckin | undefined, b: StoredCheckin | undefined) {
	return (b?.at ?? 0) > (a?.at ?? 0) ? b : a;
}

/** The history with one entry's check-in set to these answers (or taken away, when there are none). */
export function withCheckin(
	log: readonly LogEntry[],
	id: string,
	answers: Answers,
	fields: readonly CheckinField[],
	at: number
): LogEntry[] {
	const clean = cleanAnswers(answers, fields);
	return log.map((entry) => {
		if (entry.id !== id) return entry;
		const { checkin: _before, ...rest } = entry;
		return hasAnswers(clean) ? { ...rest, checkin: { at, answers: clean } } : rest;
	});
}
