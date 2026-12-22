// Leaves the website's own files out of the phone apps (part of `npm run build:native`). The apps open on /app and never show the
// front page, "Get the app", Support or the public privacy and terms pages, so the files only those pages need are deleted:
// what is left is what the app itself needs (the same set `npm run size` measures as "the app").
import { readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { filesFor, isWebsite, readBuild } from './build-graph.mjs';

const root = new URL('..', import.meta.url).pathname;
const build = join(root, 'build');
const { manifest, sources } = readBuild(root);
const keep = filesFor(manifest, sources, (source) => !isWebsite(source));

const files = (dir) =>
	readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? files(path) : [path];
	});

let removed = 0;
for (const path of files(join(build, '_app/immutable'))) {
	if (!/\.(js|css)$/.test(path)) continue;
	if (keep.has(relative(build, path))) continue;
	rmSync(path);
	removed++;
}
// the website's own files that are not scripts (the "Get the app" page shows the App Store badge)
rmSync(join(build, 'app-store-badge.svg'), { force: true });

// a page of the app must still be there, and so must everything the app starts with
const missing = [...keep].filter((file) => {
	try {
		readFileSync(join(build, file));
		return false;
	} catch {
		return true;
	}
});
if (missing.length) {
	console.error(`The app needs files that are not in the build: ${missing.slice(0, 5).join(', ')}`);
	process.exit(1);
}
console.log(`Left the website out of the app: ${removed} files removed, ${keep.size} kept.`);
