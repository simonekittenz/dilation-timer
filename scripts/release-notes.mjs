// Turns docs/release-notes/<version>.md into static/site/releases.json: what the website's What's new page shows,
// and what the app's Settings → Announcements → What's new reads. Run it with `npm run releases` after writing a note.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const plain = (s) =>
	s
		.replace(/\*\*(.+?)\*\*/g, '$1')
		.replace(/`([^`]+)`/g, '$1')
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		.replace(/\s+/g, ' ')
		.trim();

/** One bullet per change. A bold lead (`**Short name.** The rest`) becomes the title. */
export function parseNotes(markdown) {
	return markdown
		.split('\n')
		.filter((line) => line.startsWith('- '))
		.map((line) => {
			const body = line.slice(2).trim();
			const lead = /^\*\*([^*]+?)\.?\*\*\s*(.*)$/.exec(body);
			// "**Name**, and more" reads on from the bold part, so it stays one sentence
			if (lead?.[1] && lead[2] !== undefined && !/^[,;:]/.test(lead[2])) {
				const text = plain(lead[2]);
				return text ? { title: plain(lead[1]), text } : { text: plain(lead[1]) };
			}
			return { text: plain(body) };
		});
}

const order = (a, b) => {
	const [x, y] = [a, b].map((v) => v.split('.').map(Number));
	return (y[0] ?? 0) - (x[0] ?? 0) || (y[1] ?? 0) - (x[1] ?? 0);
};

const firstCommitDay = (path, cwd) => {
	try {
		const days = execFileSync('git', ['log', '--diff-filter=A', '--format=%as', '--', path], {
			cwd,
			encoding: 'utf8'
		})
			.trim()
			.split('\n');
		return days.at(-1) || null;
	} catch {
		return null;
	}
};

/** Newest first. A published date never changes: it is kept from the file that is already there. */
export function buildReleases(root, previous = []) {
	const dir = join(root, 'docs/release-notes');
	const known = new Map(previous.map((r) => [r.version, r.date]));
	const today = new Date().toLocaleDateString('en-CA');
	return readdirSync(dir)
		.filter((name) => /^\d+\.\d+\.md$/.test(name))
		.map((name) => name.slice(0, -3))
		.sort(order)
		.map((version) => ({
			version,
			date: known.get(version) ?? firstCommitDay(`docs/release-notes/${version}.md`, root) ?? today,
			items: parseNotes(readFileSync(join(dir, `${version}.md`), 'utf8'))
		}));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const root = fileURLToPath(new URL('..', import.meta.url));
	const file = join(root, 'static/site/releases.json');
	const previous = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
	writeFileSync(file, JSON.stringify(buildReleases(root, previous), null, '\t') + '\n');
	console.log(`Wrote ${file}`);
}
