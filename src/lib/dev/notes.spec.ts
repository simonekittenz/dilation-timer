import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getScenario } from '../scenarios';
import { makeNoteId, NOTE_ID, parseNewNote, parseNote, type Note } from './notes';

const element = { selector: 'button.ghost', tag: 'button', text: "I'm unsure", label: '' };
const source = { file: 'src/lib/NewDilatorCard.svelte', line: 58 };
const note: Note = {
	id: 'today-new-dilator-20261216-113045-k3f9',
	scenario: 'today-new-dilator',
	createdAt: '2026-12-16T11:30:45.000Z',
	status: 'open',
	text: 'Say what happens next',
	element,
	source
};

describe('a new note', () => {
	it('is accepted with an element and where it is written, or about the whole screen', () => {
		expect(parseNewNote({ scenario: 'timer-switch', text: ' Bigger ', element, source })).toEqual({
			scenario: 'timer-switch',
			text: 'Bigger',
			element,
			source
		});
		expect(parseNewNote({ scenario: 'timer-switch', text: 'Hmm' })).toEqual({
			scenario: 'timer-switch',
			text: 'Hmm',
			element: null,
			source: null
		});
	});

	it('is refused when it has no words, a scenario that is not a name, or a source that leaves the project', () => {
		const bad = (change: object) =>
			parseNewNote({ scenario: 'timer-switch', text: 'x', ...change });
		expect(bad({ text: '   ' })).toHaveProperty('error');
		expect(bad({ scenario: '../etc/passwd' })).toHaveProperty('error');
		expect(bad({ scenario: 'A b' })).toHaveProperty('error');
		expect(bad({ text: 'x'.repeat(4001) })).toHaveProperty('error');
		expect(bad({ source: { file: 'src/../../secret', line: 1 } })).toHaveProperty('error');
		expect(bad({ source: { file: '/etc/passwd', line: 1 } })).toHaveProperty('error');
		expect(bad({ source: { file: 'src/lib/a.svelte', line: 0 } })).toHaveProperty('error');
		expect(bad({ element: { ...element, selector: '' } })).toHaveProperty('error');
		expect(parseNewNote('hello')).toHaveProperty('error');
	});
});

describe('a note id', () => {
	it('names the scenario and the moment, and is safe as a file name', () => {
		const id = makeNoteId('today-due', new Date(2026, 11, 16, 9, 5, 7), 'ab12');
		expect(id).toBe('today-due-20261216-090507-ab12');
		expect(NOTE_ID.test(id)).toBe(true);
		expect(NOTE_ID.test('../x-20261216-090507-ab12')).toBe(false);
		expect(NOTE_ID.test('a/b-20261216-090507-ab12')).toBe(false);
	});
});

describe('a note read back from its file', () => {
	it('round-trips', () => {
		expect(parseNote(JSON.parse(JSON.stringify(note)))).toEqual(note);
	});

	it('is refused when it is not one: wrong id for its scenario, odd status, broken date', () => {
		expect(parseNote({ ...note, id: 'timer-switch-20261216-113045-k3f9' })).toBeNull();
		expect(parseNote({ ...note, status: 'maybe' })).toBeNull();
		expect(parseNote({ ...note, createdAt: 'yesterday' })).toBeNull();
		expect(parseNote(null)).toBeNull();
	});
});

describe('the notes in flows/notes', () => {
	const dir = new URL('../../../flows/notes/', import.meta.url);
	const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];

	it('are all readable, named after their id, and about a screen that exists', () => {
		for (const file of files) {
			const found = parseNote(JSON.parse(readFileSync(new URL(file, dir), 'utf8')));
			expect(found, file).not.toBeNull();
			expect(`${found?.id}.json`, file).toBe(file);
			expect(
				getScenario(found?.scenario ?? ''),
				`${file} is about a screen that is gone`
			).toBeDefined();
		}
	});
});
