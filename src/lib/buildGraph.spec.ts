import { describe, expect, it } from 'vitest';
import { componentOf, filesFor, isFrontPage, isWebsite } from '../../scripts/build-graph.mjs';

const N = '.svelte-kit/generated/build/client-optimized/nodes';
const manifest = {
	'app.js': {
		file: 'entry/app.js',
		isEntry: true,
		imports: ['_runtime.js'],
		dynamicImports: [`${N}/0.js`, `${N}/1.js`, `${N}/2.js`, `${N}/3.js`]
	},
	'_runtime.js': { file: 'chunks/runtime.js' },
	[`${N}/0.js`]: { file: 'nodes/0.js', imports: ['_runtime.js'], css: ['assets/0.css'] },
	[`${N}/1.js`]: { file: 'nodes/1.js' },
	[`${N}/2.js`]: { file: 'nodes/2.js', imports: ['_store.js', '_legal.js'] },
	[`${N}/3.js`]: { file: 'nodes/3.js', imports: ['_legal.js', '_site.js'], css: ['assets/3.css'] },
	'_store.js': { file: 'chunks/store.js', dynamicImports: ['later.js'] },
	'later.js': { file: 'chunks/later.js' },
	'_legal.js': { file: 'chunks/legal.js' },
	'_site.js': { file: 'chunks/site.js' }
};
const sources = {
	[`${N}/0.js`]: 'src/routes/+layout.svelte',
	[`${N}/1.js`]: 'node_modules/@sveltejs/kit/src/runtime/components/error.svelte',
	[`${N}/2.js`]: 'src/routes/app/+page.svelte',
	[`${N}/3.js`]: 'src/routes/(site)/+page.svelte'
};

describe('which files of the build belong to the app and which to the website', () => {
	it('tells the website from the app by where the page lives', () => {
		expect(isWebsite('src/routes/(site)/get/+page.svelte')).toBe(true);
		expect(isWebsite('src/routes/app/+page.svelte')).toBe(false);
		expect(isWebsite('src/routes/+layout.svelte')).toBe(false);
		expect(isFrontPage('src/routes/(site)/+page.svelte')).toBe(true);
		expect(isFrontPage('src/routes/(site)/support/+page.svelte')).toBe(false);
	});

	it('reads which page a node file shows', () => {
		const node =
			'export { default as component } from "../../../../../src/routes/app/+page.svelte";';
		expect(componentOf(node)).toBe('src/routes/app/+page.svelte');
		expect(componentOf('nothing here')).toBe('');
	});

	it('collects what the app needs, following imports now and later, and leaves out the website', () => {
		const app = filesFor(manifest, sources, (source) => !isWebsite(source));
		expect([...app].sort()).toEqual(
			[
				'assets/0.css',
				'chunks/later.js',
				'chunks/legal.js',
				'chunks/runtime.js',
				'chunks/store.js',
				'entry/app.js',
				'nodes/0.js',
				'nodes/1.js',
				'nodes/2.js'
			].sort()
		);
	});

	it('collects what the front page needs, with what is shared, and not the app', () => {
		const front = filesFor(manifest, sources, isFrontPage);
		expect(front.has('nodes/3.js')).toBe(true);
		expect(front.has('assets/3.css')).toBe(true);
		expect(front.has('chunks/legal.js')).toBe(true);
		expect(front.has('chunks/site.js')).toBe(true);
		expect(front.has('chunks/store.js')).toBe(false);
		expect(front.has('nodes/2.js')).toBe(false);
	});
});
