// Which files of the finished build belong to which part of the app. Vite writes down what every file imports
// (.svelte-kit/output/client/.vite/manifest.json), and SvelteKit has one "node" file for each page and layout, so
// starting from the pages of one part and following the imports gives the files that part needs.
//   npm run size             budgets for the app and for the website's front page (scripts/check-bundle-size.mjs)
//   npm run build:native     leaves the website's own files out of the phone apps (scripts/prune-website.mjs)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const NODE = /\/nodes\/\d+\.js$/;

/** The page or layout a node file shows, like `src/routes/app/+page.svelte`, from what the node file says. */
export function componentOf(nodeFile) {
	return /export \{ default as component \} from "(?:\.\.\/)+(.+?)";/.exec(nodeFile)?.[1] ?? '';
}

/** A page or layout that belongs to the website and not to the app. */
export const isWebsite = (source) => source.startsWith('src/routes/(site)/');

/** Only the front page: the website's frame and its home page. */
export const isFrontPage = (source) =>
	source === 'src/routes/+layout.svelte' ||
	source.includes('/runtime/components/error') ||
	source === 'src/routes/(site)/+layout.svelte' ||
	source === 'src/routes/(site)/+page.svelte';

/**
 * Every file (JavaScript and styles, as paths inside the build folder) that the pages chosen by `wanted` need: what the
 * entry files load, plus the page files themselves, followed through everything they import now or later.
 *
 * @param {Record<string, { file: string; imports?: string[]; dynamicImports?: string[]; css?: string[]; isEntry?: boolean }>} manifest
 * @param {Record<string, string>} sources  for each node's key in the manifest, the page or layout file it shows
 * @param {(source: string) => boolean} wanted
 * @returns {Set<string>}
 */
export function filesFor(manifest, sources, wanted) {
	const keys = Object.keys(manifest);
	const roots = keys.filter((key) =>
		NODE.test(key) ? wanted(sources[key] ?? '') : Boolean(manifest[key]?.isEntry)
	);
	const seen = new Set();
	const files = new Set();
	const visit = (key) => {
		const chunk = manifest[key];
		if (!chunk || seen.has(key)) return;
		seen.add(key);
		files.add(chunk.file);
		for (const css of chunk.css ?? []) files.add(css);
		for (const next of [...(chunk.imports ?? []), ...(chunk.dynamicImports ?? [])]) {
			// the entry file lists every page as a later import: only the chosen ones count
			if (!NODE.test(next)) visit(next);
		}
	};
	for (const key of roots) visit(key);
	return files;
}

/** Reads the manifest and the node files of the build in `root`. */
export function readBuild(root) {
	const manifest = JSON.parse(
		readFileSync(join(root, '.svelte-kit/output/client/.vite/manifest.json'), 'utf8')
	);
	const sources = {};
	for (const key of Object.keys(manifest)) {
		if (!NODE.test(key)) continue;
		sources[key] = componentOf(readFileSync(join(root, key), 'utf8'));
	}
	return { manifest, sources };
}
