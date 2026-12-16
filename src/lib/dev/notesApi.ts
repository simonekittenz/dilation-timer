import type { NewNote, Note, NoteStatus } from './notes';

/** Talks to the development server's notes (`flowNotesPlugin.ts`). */
const BASE = '/__flows/notes';

async function call<T>(url: string, init?: RequestInit): Promise<T> {
	const response = await fetch(url, init);
	const body: unknown = await response.json();
	if (!response.ok) {
		const reason = (body as { error?: string }).error;
		throw new Error(reason ?? 'The notes could not be reached.');
	}
	return body as T;
}

const json = (method: string, body: unknown): RequestInit => ({
	method,
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify(body)
});

export const listNotes = () => call<Note[]>(BASE);
export const addNote = (note: NewNote) => call<Note>(BASE, json('POST', note));
export const setNoteStatus = (id: string, status: NoteStatus) =>
	call<Note>(`${BASE}/${id}`, json('PATCH', { status }));
export const removeNote = (id: string) => call<{ ok: true }>(`${BASE}/${id}`, { method: 'DELETE' });
