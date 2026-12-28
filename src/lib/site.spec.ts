import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

const SITE_PAGES = {
	home: 'src/routes/(site)/+page.svelte',
	get: 'src/routes/(site)/get/+page.svelte',
	support: 'src/routes/(site)/support/+page.svelte'
};

describe('the website, apart from the app', () => {
	it('is a frame of its own: header, footer, and text people can select', () => {
		const layout = read('src/routes/(site)/+layout.svelte');
		expect(layout).toContain('<SiteHeader />');
		expect(layout).toContain('<SiteFooter />');
		// the app's rules (no selecting text, no double-tap zoom) belong to /app only
		for (const file of [
			'src/routes/(site)/+layout.svelte',
			...Object.values(SITE_PAGES),
			'src/lib/site/SiteHeader.svelte',
			'src/lib/site/SiteFooter.svelte',
			'src/lib/site/PhoneShot.svelte'
		]) {
			expect(read(file), file).not.toMatch(/user-select|touch-action|app-frame/);
		}
		expect(read('src/routes/app/+layout.svelte')).toContain('class="app-frame"');
		expect(read('src/routes/app/app.css')).toContain('user-select: none');
	});

	it('is called dilation.site in the header, and still names the app on the pages about it', () => {
		const header = read('src/lib/site/SiteHeader.svelte');
		expect(header).toContain('dilation<span class="tld">.site</span>');
		// a mouse and a keyboard can see it is a link, and calmer movement turns the tilt off
		expect(header).toContain('.brand:hover');
		expect(header).toContain('.brand:focus-visible');
		expect(header).toContain(':global(html.calm) .brand:hover img');
		expect(read(SITE_PAGES.home)).toContain('<p class="eyebrow">Dilation Timer</p>');
		expect(read(SITE_PAGES.get)).toContain('<h1>Get Dilation Timer</h1>');
		expect(read(SITE_PAGES.support)).toContain('Support · Dilation Timer');
	});

	it('links to its pages from the header and the footer, and to the support places', () => {
		const header = read('src/lib/site/SiteHeader.svelte');
		for (const href of ['/get', '/support']) expect(header).toContain(`href: '${href}'`);
		const footer = read('src/lib/site/SiteFooter.svelte');
		for (const href of ['/privacy', '/terms', '/support'])
			expect(footer).toContain(`href="${href}"`);
		const contacts = [...read(SITE_PAGES.support).matchAll(/href="mailto:([^"]+)"/g)];
		expect(contacts.map((match) => match[1]).sort()).toEqual([
			'bugs@dilation.site',
			'features@dilation.site',
			'support@dilation.site'
		]);
		const links = read('src/lib/site/links.ts');
		expect(links).toContain('https://github.com/simonekittenz/dilation-timer');
		for (const template of ['problem', 'idea']) {
			expect(existsSync(new URL(`.github/ISSUE_TEMPLATE/${template}.md`, root)), template).toBe(
				true
			);
			expect(links).toContain(`template=${template}.md`);
		}
	});

	it('has one way into the app on the front page, and says what it is for in the promo words', () => {
		const home = read(SITE_PAGES.home);
		expect(home.match(/class="btn big"/g)).toHaveLength(2); // one or the other, never both
		expect(home).toContain('{#if returning}');
		expect(home).toContain('Stay on top of your dilation routine.');
		expect(home).toContain('Less juggling timers and wondering if you pressed start.');
		expect(home).toContain('Bunny or kitty included for extra cuteness!');
		// the pictures it shows are in the project, and are left out of the phone apps
		for (const picture of ['timer-bunny', 'switch-kitty']) {
			expect(home).toContain(`/site/${picture}.webp`);
			expect(existsSync(new URL(`static/site/${picture}.webp`, root)), picture).toBe(true);
		}
		const native = JSON.parse(read('package.json')).scripts['build:native'];
		expect(native).toContain('build/site');
		expect(native).toContain('scripts/prune-website.mjs');
	});

	it('keeps the choice of version on the get-the-app page, one button for each', () => {
		const get = read(SITE_PAGES.get);
		for (const id of ['app-store-link', 'download-info']) expect(get).toContain(id);
		expect(get).toContain('id="ios"');
		expect(get).toContain('id="android"');
		expect(get).toContain('id="web"');
		expect(get.match(/onclick=\{useWeb\}/g)).toHaveLength(1);
	});

	it('is the same in every page it has: no page of the website imports the app', () => {
		const files = (dir: string): string[] =>
			readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((entry) =>
				entry.isDirectory() ? files(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]
			);
		for (const file of [...files('src/routes/(site)'), ...files('src/lib/site')]) {
			if (!file.endsWith('.svelte') && !file.endsWith('.ts')) continue;
			const source = read(file);
			expect(source, file).not.toContain('store.svelte');
			expect(source, file).not.toContain('routes/app');
		}
	});
});
