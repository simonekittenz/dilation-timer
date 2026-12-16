// The notes left on the flow map (flows/notes/*.json): what is waiting, and optionally a picture of each.
//   npm run notes                  lists the notes that are still open
//   npm run notes -- --all         also the ones marked done
//   npm run notes -- --shots       also makes a picture of each, with the element outlined, next to its file
//                                  (flows/notes/<id>.png), and says when an element can no longer be found
// The pictures need Chrome (CHROME_PATH, default the Mac one); they start their own development server.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';

const root = new URL('..', import.meta.url).pathname;
const dir = join(root, 'flows', 'notes');
const args = process.argv.slice(2);
const wantShots = args.includes('--shots');
const wantAll = args.includes('--all');
const CHROME =
	process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 5298;

const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
const notes = files
	.map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')))
	.filter((n) => wantAll || n.status === 'open')
	.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

if (notes.length === 0) {
	console.log(wantAll ? 'There are no notes.' : 'No notes are waiting.');
	process.exit(0);
}

const shots = new Map();
if (wantShots) {
	const server = await createServer({
		server: { port: PORT, strictPort: true },
		logLevel: 'error'
	});
	await server.listen();
	const { getScenario } = await server.ssrLoadModule('/src/lib/scenarios.ts');
	const browser = await puppeteer.launch({
		executablePath: CHROME,
		headless: true,
		args: process.env.CI ? ['--no-sandbox'] : []
	});
	for (const note of notes) {
		const scenario = getScenario(note.scenario);
		if (!scenario) {
			shots.set(note.id, { problem: `there is no scenario called ${note.scenario} any more` });
			continue;
		}
		const page = await browser.newPage();
		await page.setViewport({ width: 440, height: 880, deviceScaleFactor: 2 });
		await page.goto(`http://localhost:${PORT}${scenario.path}?scenario=${scenario.id}`, {
			waitUntil: 'networkidle0'
		});
		await page.mouse.click(5, 5);
		await new Promise((r) => setTimeout(r, 700));
		const found = note.element
			? await page.evaluate(async (selector) => {
					const { highlight } = await import('/src/lib/dev/annotate.ts');
					const matches = document.querySelectorAll(selector);
					if (matches.length === 1) highlight(document, matches[0]);
					return matches.length;
				}, note.element.selector)
			: 1;
		const file = join(dir, `${note.id}.png`);
		await page.screenshot({ path: file });
		await page.close();
		shots.set(note.id, {
			file,
			problem:
				found === 1 ? null : `its element is not on the screen any more (${note.element.selector})`
		});
	}
	await browser.close();
	await server.close();
}

console.log(`${notes.length} note${notes.length === 1 ? '' : 's'}${wantAll ? '' : ' waiting'}\n`);
for (const note of notes) {
	const shot = shots.get(note.id);
	console.log(`${note.status === 'done' ? '✓' : '•'} ${note.scenario}  (${note.id}.json)`);
	console.log(`    ${note.text.replace(/\n/g, '\n    ')}`);
	if (note.element) {
		const words = note.element.text ? ` “${note.element.text}”` : '';
		console.log(`    on: ${note.element.tag}${words}   ${note.element.selector}`);
	} else console.log('    on: the whole screen');
	if (note.source) console.log(`    written at: ${note.source.file}:${note.source.line}`);
	if (shot?.file) console.log(`    picture: ${shot.file}`);
	if (shot?.problem) console.log(`    ! ${shot.problem}`);
	console.log('');
}
