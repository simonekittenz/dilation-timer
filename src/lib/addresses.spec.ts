import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

describe('where things live on the website (dilation.site)', () => {
	it('shows the welcome page at the front page, sends /welcome there, and has the app at /app', () => {
		expect(read('src/routes/+page.svelte')).toContain("import Landing from '#lib/Landing.svelte'");
		expect(read('src/routes/welcome/+page.ts')).toContain("redirect(308, '/')");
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
		expect(existsSync(new URL('src/routes/privacy/+page.svelte', root))).toBe(true);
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

	it('opens the installed web app and the phone apps on Today, not on the welcome page', () => {
		expect(JSON.parse(read('static/manifest.webmanifest')).start_url).toBe('/app');
		expect(read('capacitor.config.ts')).toMatch(/appStartPath: '\/app'/);
		// and if one of them lands on the front page anyway, it goes on to the app
		const landing = read('src/lib/Landing.svelte');
		expect(landing).toContain('belongsInApp');
		expect(landing).toContain("goto('/app', { replace: true })");
	});

	it('shows the privacy page and the terms as public pages: a way back on the website, the menu only in the apps', () => {
		for (const page of ['src/routes/privacy/+page.svelte', 'src/routes/terms/+page.svelte']) {
			expect(read(page), page).toContain('<LegalBack />');
		}
		const back = read('src/lib/LegalBack.svelte');
		expect(back).toContain('{#if !inside}');
		expect(back).toContain('belongsInApp');
		expect(read('src/routes/+layout.svelte')).toContain(
			'(inApp || (legal && (isNative() || isStandalonePwa()))) && !focus'
		);
	});

	it('has no link in the app that still points at an old address', () => {
		for (const file of [
			'src/routes/+layout.svelte',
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
