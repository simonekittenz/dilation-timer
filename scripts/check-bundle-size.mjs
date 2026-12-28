// How big the finished build is, against a budget. The app and the website's front page each have their own numbers:
//   npm run build && npm run size
// The budgets are the numbers when they were set, plus about 10%, so ordinary growth fits and a surprise (a heavy
// new library, a picture where an icon was meant) does not. When something is meant to be bigger, change the number
// here in the same commit, and say why.
// 22 December 2026: the website became a frame of its own, so the one budget for all the JavaScript and styles became one for
// the app (what the phone apps carry: `npm run build:native` leaves the website out of them) and one for the front page.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { filesFor, isFrontPage, isWebsite, readBuild } from './build-graph.mjs';

const root = new URL('..', import.meta.url).pathname;
const build = join(root, 'build');

const BUDGET = {
	/** The JavaScript and the styles of everything under /app, compressed as a server sends them. */
	/** December 2026: the feature counts sent with App.opened (featureUse.ts) brought it to 188.2 KB, so a little room. */
	appJavascriptKB: 190,
	/** December 2026: the History calendar and expandable sessions brought styles to 23.7 KB, plus 10% headroom. */
	appStylesKB: 26,
	/** What a visitor to the front page (/) downloads. */
	frontJavascriptKB: 54,
	frontStylesKB: 3,
	/** The biggest single file, compressed: the first thing a slow phone has to wait for. */
	biggestFileKB: 26,
	/** December 2026: compact History and multi-select brought the full build to 1.501 MB. Allow 10% headroom. */
	wholeBuildMB: 1.65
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

const graph = readBuild(root);
/** What one part of the site needs, by kind of file. */
function part(wanted) {
	const needed = filesFor(graph.manifest, graph.sources, wanted);
	const own = sizes.filter(({ path }) => needed.has(path.slice(build.length + 1)));
	return {
		js: sum(own.filter((s) => s.path.endsWith('.js'))),
		css: sum(own.filter((s) => s.path.endsWith('.css')))
	};
}
const theApp = part((source) => !isWebsite(source));
const frontPage = part(isFrontPage);

const measured = [
	['The app, JavaScript (compressed)', theApp.js, BUDGET.appJavascriptKB, 'KB'],
	['The app, styles (compressed)', theApp.css, BUDGET.appStylesKB, 'KB'],
	['The front page, JavaScript (compressed)', frontPage.js, BUDGET.frontJavascriptKB, 'KB'],
	['The front page, styles (compressed)', frontPage.css, BUDGET.frontStylesKB, 'KB'],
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
		`${fine ? '✓' : '✗'} ${name.padEnd(44)} ${value.toFixed(1).padStart(7)} ${unit} of ${limit} ${unit} (${percent}%)`
	);
}
if (over) {
	console.error(
		`\n${over} over budget. Find what grew (the build prints the biggest files), or raise the number in scripts/check-bundle-size.mjs on purpose.`
	);
	process.exit(1);
}
