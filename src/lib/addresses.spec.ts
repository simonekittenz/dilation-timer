import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

describe('where things live on the website (dilation.site)', () => {
	it('has the website at the front page, sends /welcome there, and has the app at /app', () => {
		for (const page of ['', 'get/', 'support/', 'privacy/', 'terms/']) {
			expect(existsSync(new URL(`src/routes/(site)/${page}+page.svelte`, root)), page).toBe(true);
		}
		expect(read('src/routes/(site)/welcome/+page.ts')).toContain("redirect(308, '/')");
		for (const page of [
			'app/+page.svelte',
			'app/history/+page.svelte',
			'app/history/stats/+page.svelte',
			'app/settings/+page.svelte',
			'app/custom/+page.svelte'
		]) {
			expect(existsSync(new URL(`src/routes/${page}`, root)), page).toBe(true);
		}
		// nothing of the app is left at its old address
		for (const old of ['history', 'settings', 'custom'])
			expect(existsSync(new URL(`src/routes/${old}`, root)), old).toBe(false);
	});

	it('sends the old addresses of the app to the new ones, and www to the plain address', () => {
		const redirects = JSON.parse(read('vercel.json')).redirects as {
			source: string;
			destination: string;
			has?: { value: string }[];
		}[];
		const to = (source: string) => redirects.find((r) => r.source === source)?.destination;
		expect(to('/history')).toBe('/app/history');
		expect(to('/history/:path*')).toBe('/app/history/:path*');
		expect(to('/settings')).toBe('/app/settings');
		expect(to('/settings/:path*')).toBe('/app/settings/:path*');
		expect(to('/custom')).toBe('/app/custom');
		expect(to('/welcome')).toBe('/');
		const www = redirects.find((r) => r.has?.some((h) => h.value === 'www.dilation.site'));
		expect(www?.destination).toBe('https://dilation.site/$1');
		// redirects are looked at before the catch-all rewrite
		expect(JSON.parse(read('vercel.json')).rewrites[0].source).toBe('/(.*)');
	});

	it('opens the installed web app and the phone apps on Today, not on the website', () => {
		expect(JSON.parse(read('static/manifest.webmanifest')).start_url).toBe('/app');
		expect(read('capacitor.config.ts')).toMatch(/appStartPath: '\/app'/);
		// and if one of them lands on the front page anyway, it goes on to the app
		const home = read('src/routes/(site)/+page.svelte');
		expect(home).toContain('belongsInApp');
		expect(home).toContain("goto('/app', { replace: true })");
	});

	it('keeps the privacy page and the terms in two places: public pages on the website, and Settings pages in the app', () => {
		expect(read('src/routes/(site)/privacy/+page.svelte')).toContain('<PrivacyText />');
		expect(read('src/routes/(site)/terms/+page.svelte')).toContain('<TermsText />');
		expect(read('src/routes/app/settings/privacy/+page.svelte')).toContain(
			'<PrivacyText heading={false} />'
		);
		expect(read('src/routes/app/settings/terms/+page.svelte')).toContain(
			'<TermsText heading={false}'
		);
		// the app never sends anyone out to the website for them
		const menu = read('src/routes/app/settings/+page.svelte');
		expect(menu).toContain('href="/app/settings/privacy"');
		expect(menu).toContain('href="/app/settings/terms"');
		expect(read('src/routes/app/+layout.svelte')).toContain('{#if !focus}');
	});

	it('has no link in the app that still points at an old address', () => {
		for (const file of [
			'src/routes/app/+layout.svelte',
			'src/routes/app/+page.svelte',
			'src/routes/app/settings/+layout.svelte',
			'src/lib/SessionOverview.svelte',
			'src/lib/Timer.svelte',
			'src/lib/Setup.svelte',
			'src/lib/YearCard.svelte'
		]) {
			expect(read(file), file).not.toMatch(/(href=|goto\()["'](\/history|\/settings|\/custom)/);
		}
	});
});
