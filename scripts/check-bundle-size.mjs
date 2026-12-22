// How big the finished website (and the apps, which carry the same files) is, against a budget.
//   npm run build && npm run size
// The budgets are the numbers when they were set, plus about 10%, so ordinary growth fits and a surprise (a heavy
// new library, a picture where an icon was meant) does not. When something is meant to be bigger, change the number
// here in the same commit, and say why.
// Raised again on 22 December 2026 (JavaScript 165 to 178 KB, styles 18.5 to 22 KB, whole build 1.3 to 1.4 MB): the website became
// its own frame with a front page, "Get the app" and Support pages and two phone pictures (the phone apps leave the pictures out).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = new URL('..', import.meta.url).pathname;
const build = join(root, 'build');

const BUDGET = {
	/** All the JavaScript the pages load, compressed as a server sends it. */
	javascriptKB: 178,
	/** All the styles, compressed. */
	stylesKB: 22,
	/** The biggest single file, compressed: the first thing a slow phone has to wait for. */
	biggestFileKB: 26,
	/** Everything in the build, as it sits on disk (the sounds are most of it). */
	wholeBuildMB: 1.4
};

function files(dir) {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? files(path) : [path];
	});
}

let all;
try {
	all = files(build);
} catch {
	console.error('There is no build/ folder. Run `npm run build` first.');
	process.exit(1);
}

const compressedKB = (path) => gzipSync(readFileSync(path), { level: 9 }).length / 1024;
const app = all.filter((p) => p.includes('/_app/') && /\.(js|css)$/.test(p));
const sizes = app.map((path) => ({ path, kb: compressedKB(path) }));
const sum = (list) => list.reduce((total, { kb }) => total + kb, 0);
const biggest = sizes.reduce((a, b) => (b.kb > a.kb ? b : a));

const measured = [
	[
		'JavaScript (compressed)',
		sum(sizes.filter((s) => s.path.endsWith('.js'))),
		BUDGET.javascriptKB,
		'KB'
	],
	['Styles (compressed)', sum(sizes.filter((s) => s.path.endsWith('.css'))), BUDGET.stylesKB, 'KB'],
	[`Biggest file (${biggest.path.split('/').pop()})`, biggest.kb, BUDGET.biggestFileKB, 'KB'],
	[
		'Whole build',
		all.reduce((total, p) => total + statSync(p).size, 0) / 1048576,
		BUDGET.wholeBuildMB,
		'MB'
	]
];

let over = 0;
for (const [name, value, limit, unit] of measured) {
	const fine = value <= limit;
	if (!fine) over++;
	const percent = Math.round((value / limit) * 100);
	console.log(
		`${fine ? '✓' : '✗'} ${name.padEnd(42)} ${value.toFixed(1).padStart(7)} ${unit} of ${limit} ${unit} (${percent}%)`
	);
}
if (over) {
	console.error(
		`\n${over} over budget. Find what grew (the build prints the biggest files), or raise the number in scripts/check-bundle-size.mjs on purpose.`
	);
	process.exit(1);
}
