import { randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import {
	isNoteStatus,
	makeNoteId,
	NOTE_ID,
	parseNewNote,
	parseNote,
	type Note
} from './src/lib/dev/notes.ts';

/**
 * The flow viewer's notes live in files, and a page cannot write files, so while developing the Vite server
 * does it: `/__flows/notes` lists, adds, marks done and removes them. It only exists in development, only
 * writes inside `flows/notes/`, and only answers this computer and this page.
 */
const PATH = '/__flows/notes';
const MAX_BODY = 100_000;
const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

type Handler = (
	req: IncomingMessage,
	res: ServerResponse,
	dir: string,
	id: string
) => Promise<void>;

function send(res: ServerResponse, status: number, body: unknown) {
	res.statusCode = status;
	res.setHeader('content-type', 'application/json');
	res.end(JSON.stringify(body));
}

/** The request comes from this computer, and (when it says where from) from this very page. */
function isOwnRequest(req: IncomingMessage): boolean {
	if (!LOCAL.has(req.socket.remoteAddress ?? '')) return false;
	const origin = req.headers.origin;
	return origin === undefined || origin === `http://${req.headers.host}`;
}

async function readJson(req: IncomingMessage): Promise<unknown> {
	const chunks: Buffer[] = [];
	let size = 0;
	for await (const chunk of req) {
		size += (chunk as Buffer).length;
		if (size > MAX_BODY) throw new Error('too big');
		chunks.push(chunk as Buffer);
	}
	return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function readAll(dir: string): Note[] {
	mkdirSync(dir, { recursive: true });
	return readdirSync(dir)
		.filter((name) => name.endsWith('.json'))
		.flatMap((name) => {
			try {
				const note = parseNote(JSON.parse(readFileSync(join(dir, name), 'utf8')));
				return note && `${note.id}.json` === name ? [note] : [];
			} catch {
				return [];
			}
		})
		.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

const write = (dir: string, note: Note) =>
	writeFileSync(join(dir, `${note.id}.json`), `${JSON.stringify(note, null, '\t')}\n`);

const list: Handler = async (_req, res, dir) => send(res, 200, readAll(dir));

const add: Handler = async (req, res, dir) => {
	const fresh = parseNewNote(await readJson(req));
	if ('error' in fresh) return send(res, 400, fresh);
	const now = new Date();
	const id = makeNoteId(fresh.scenario, now, randomBytes(2).toString('hex'));
	const note: Note = { id, createdAt: now.toISOString(), status: 'open', ...fresh };
	mkdirSync(dir, { recursive: true });
	write(dir, note);
	send(res, 201, note);
};

const update: Handler = async (req, res, dir, id) => {
	const note = readAll(dir).find((n) => n.id === id);
	if (!note) return send(res, 404, { error: 'No such note.' });
	const body = (await readJson(req)) as { status?: unknown };
	if (!isNoteStatus(body.status)) return send(res, 400, { error: 'Bad status.' });
	const changed: Note = { ...note, status: body.status };
	write(dir, changed);
	send(res, 200, changed);
};

const remove: Handler = async (_req, res, dir, id) => {
	if (!readAll(dir).some((n) => n.id === id)) return send(res, 404, { error: 'No such note.' });
	rmSync(join(dir, `${id}.json`));
	send(res, 200, { ok: true });
};

const HANDLERS: Record<string, { withId: boolean; run: Handler }> = {
	GET: { withId: false, run: list },
	POST: { withId: false, run: add },
	PATCH: { withId: true, run: update },
	DELETE: { withId: true, run: remove }
};

export function flowNotes(): Plugin {
	let dir = '';
	return {
		name: 'flow-notes',
		apply: 'serve',
		configResolved(config) {
			dir = join(config.root, 'flows', 'notes');
		},
		configureServer(server) {
			server.middlewares.use(PATH, async (req, res) => {
				try {
					if (!isOwnRequest(req)) return send(res, 403, { error: 'Not from here.' });
					const handler = HANDLERS[req.method ?? ''];
					const id = (req.url ?? '/').replace(/^\//, '').split('?')[0] ?? '';
					if (!handler || handler.withId !== (id !== '')) return send(res, 405, { error: 'No.' });
					if (handler.withId && !NOTE_ID.test(id)) return send(res, 400, { error: 'Bad id.' });
					await handler.run(req, res, dir, id);
				} catch {
					send(res, 400, { error: 'That did not work.' });
				}
			});
		}
	};
}
