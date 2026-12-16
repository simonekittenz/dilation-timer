/**
 * Notes left on the flow map: "this button should say something else". One small file each, in
 * `flows/notes/`, written by the development server (`flowNotesPlugin.ts`) and read by people and by
 * `npm run notes`.
 */
export type NoteStatus = 'open' | 'done';

export const isNoteStatus = (v: unknown): v is NoteStatus => v === 'open' || v === 'done';

/** The thing pointed at: enough to find it again, and to say what it is. */
export interface NoteElement {
	/** A CSS selector that finds it again in the scenario. */
	selector: string;
	tag: string;
	/** What it says, for a button or a heading. */
	text: string;
	/** Its accessible name, when it has one that is not its text. */
	label: string;
}

/** Where in the code the element is written. */
export interface NoteSource {
	file: string;
	line: number;
}

export interface Note {
	id: string;
	/** The scenario it was left on. */
	scenario: string;
	createdAt: string;
	status: NoteStatus;
	text: string;
	/** Null when the note is about the whole screen. */
	element: NoteElement | null;
	source: NoteSource | null;
}

/** What the viewer sends; the server adds the rest. */
export type NewNote = Pick<Note, 'scenario' | 'text' | 'element' | 'source'>;

export const MAX_TEXT = 4000;
const MAX_SHORT = 500;
const SCENARIO = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SOURCE_FILE = /^src\/[A-Za-z0-9_./+()[\]-]+$/;

/** `scenario-20261216-113045-k3f9`: sorts by time, and is safe to use as a file name. */
export const NOTE_ID = /^[a-z0-9]+(-[a-z0-9]+)*-\d{8}-\d{6}-[a-z0-9]{4}$/;

export function makeNoteId(scenario: string, at: Date, random: string): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	const day = `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}`;
	const time = `${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}`;
	return `${scenario}-${day}-${time}-${random}`;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);
const isShortText = (v: unknown, max = MAX_SHORT): v is string =>
	typeof v === 'string' && v.length <= max;

function parseElement(v: unknown): NoteElement | null | undefined {
	if (v === null) return null;
	if (!isRecord(v)) return undefined;
	const { selector, tag, text, label } = v;
	if (!isShortText(selector) || selector === '') return undefined;
	if (!isShortText(tag, 40) || !isShortText(text, 200) || !isShortText(label, 200))
		return undefined;
	return { selector, tag, text, label };
}

function parseSource(v: unknown): NoteSource | null | undefined {
	if (v === null) return null;
	if (!isRecord(v)) return undefined;
	const { file, line } = v;
	if (typeof file !== 'string' || !SOURCE_FILE.test(file) || file.includes('..')) return undefined;
	if (typeof line !== 'number' || !Number.isInteger(line) || line < 1) return undefined;
	return { file, line };
}

/** A new note from the viewer, or why it was refused. */
export function parseNewNote(input: unknown): NewNote | { error: string } {
	if (!isRecord(input)) return { error: 'The note must be an object.' };
	const { scenario, text } = input;
	if (typeof scenario !== 'string' || !SCENARIO.test(scenario) || scenario.length > 60)
		return { error: 'The scenario is not a valid name.' };
	if (typeof text !== 'string' || text.trim() === '' || text.length > MAX_TEXT)
		return { error: 'The note needs some words (up to 4000 characters).' };
	const element = parseElement(input.element ?? null);
	if (element === undefined) return { error: 'The element is not valid.' };
	const source = parseSource(input.source ?? null);
	if (source === undefined) return { error: 'The source is not valid.' };
	return { scenario, text: text.trim(), element, source };
}

/** A note read back from its file, or null when the file is not one. */
export function parseNote(input: unknown): Note | null {
	if (!isRecord(input)) return null;
	const { id, createdAt, status } = input;
	const fresh = parseNewNote(input);
	if ('error' in fresh) return null;
	if (typeof id !== 'string' || !NOTE_ID.test(id) || !id.startsWith(`${fresh.scenario}-`))
		return null;
	if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) return null;
	if (!isNoteStatus(status)) return null;
	return { id, createdAt, status, ...fresh };
}
