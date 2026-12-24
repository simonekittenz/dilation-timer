import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import release from './appRelease.json';
import { versionNameFor } from '../../scripts/version.mjs';

// The Android app is published as a GitHub release. The website only links to it, and publishes the
// version information the installed apps compare against. These tests keep those honest, and keep the
// app file out of git for good.
const root = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root));
const LATEST =
	'https://github.com/simonekittenz/dilation-timer/releases/latest/download/Dilation-timer.apk';

describe('the Android download', () => {
	it('is a GitHub release asset that the old website link forwards to', () => {
		expect(release.android.file).toBe('/downloads/Dilation-timer.apk');
		const vercel = JSON.parse(read('vercel.json').toString());
		expect(vercel.redirects).toContainEqual({
			source: release.android.file,
			destination: LATEST,
			permanent: false
		});
	});

	it('is not committed to git, and there is no copy in the website', () => {
		const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n');
		expect(tracked.filter((f) => /\.(apk|aab)$/.test(f))).toEqual([]);
		expect(existsSync(new URL('static/downloads', root))).toBe(false);
		expect(read('.gitignore').toString()).not.toContain('downloads');
	});

	it('describes the file well enough to check it', () => {
		expect(release.android.sha256).toMatch(/^[0-9a-f]{64}$/);
		expect(release.android.sizeBytes).toBeGreaterThan(1_000_000);
		expect(Number.isNaN(new Date(release.android.builtAt).getTime())).toBe(false);
		expect(release.android.version).toMatch(/^\d+\.\d+/);
	});

	it('is kept out of the app build and out of the web app offline cache', () => {
		expect(JSON.parse(read('package.json').toString()).scripts['build:native']).toContain(
			'rm -rf build/downloads'
		);
		expect(read('src/service-worker/index.ts').toString()).toContain("'/downloads/'");
	});

	it('has a version the installed apps can compare, and it matches the app that was built', () => {
		const gradle = read('android/app/build.gradle').toString();
		const code = Number(/versionCode (\d+)/.exec(gradle)?.[1]);
		expect(Number.isInteger(release.android.versionCode)).toBe(true);
		expect(release.android.versionCode).toBeGreaterThanOrEqual(1);
		expect(release.android.versionCode).toBe(code);
		expect(/versionName "([^"]+)"/.exec(gradle)?.[1]).toBe(release.android.version);
		expect(release.android.version).toBe(versionNameFor(code));
	});

	it('is published where the app looks for it, readable from the app and never cached', () => {
		const vercel = JSON.parse(read('vercel.json').toString());
		const rule = vercel.headers.find((h: { source: string }) => h.source === '/release.json');
		const headers = Object.fromEntries(
			rule.headers.map((h: { key: string; value: string }) => [h.key, h.value])
		);
		expect(headers['Access-Control-Allow-Origin']).toBe('*');
		expect(headers['Cache-Control']).toContain('no-cache');
		const route = read('src/routes/release.json/+server.ts').toString();
		expect(route).toContain('export const prerender = true');
		expect(route).toContain('appRelease.json');
	});

	it('records which key signed it, and that key never changes (or nobody could update)', () => {
		// the SHA-256 of the release certificate; the same value is in the signing folder's README
		expect(release.android.signer).toMatch(/^[0-9a-f]{64}$/);
		expect(release.android.signer).toBe(
			'c856421a3aaf4f7795bc0457e8384b741765a56e681048983b36b55111122f45'
		);
	});

	it('keeps signing keys and passwords out of git, whatever happens', () => {
		const ignore = read('.gitignore').toString();
		for (const pattern of ['*.keystore', '*.jks', 'password.txt'])
			expect(ignore).toContain(pattern);
		const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n');
		const secrets = tracked.filter((f) => /\.(keystore|jks|p12|pfx)$|(^|\/)password\.txt$/.test(f));
		expect(secrets).toEqual([]);
	});

	it('is published with one command, only from a pushed commit and the exact file that was built', () => {
		expect(JSON.parse(read('package.json').toString()).scripts['apk:publish']).toBe(
			'node scripts/publish-apk.mjs'
		);
		const script = read('scripts/publish-apk.mjs').toString();
		expect(script).toContain("'release',\n\t\t'create'");
		expect(script).toContain('sha256'); // the file must be the one appRelease.json describes
		expect(script).toContain('--is-ancestor'); // the commit being tagged must be on GitHub
		expect(read('scripts/build-apk.mjs').toString()).not.toContain('static/downloads');
	});

	it('has a debug build for testing that is kept apart from the published one', () => {
		const scripts = JSON.parse(read('package.json').toString()).scripts;
		expect(scripts.apk).toBe('node scripts/build-apk.mjs');
		expect(scripts['apk:debug']).toBe('node scripts/build-apk.mjs --debug');
		const script = read('scripts/build-apk.mjs').toString();
		expect(script).toContain('assembleRelease');
		expect(script).toContain('--v3-signing-enabled');
		expect(script).toContain('application-debuggable');
	});

	it('has a privacy page that Google Play and the apps can link to', () => {
		const page = read('src/lib/legal/PrivacyText.svelte').toString();
		expect(page).toContain('no accounts');
		// the page must tell the truth about the website's visit counter, and about what the apps send
		expect(page).toContain('Vercel Web Analytics');
		expect(page).toContain('Errors and counts (the Android and iPhone apps only)');
		expect(page).toContain('Settings → Your data');
		expect(page).toContain('Sentry');
		expect(page).toContain('TelemetryDeck');
		expect(page).toContain('github.com/simonekittenz/dilation-timer/issues');
		// reachable from inside the app and from the start page
		expect(read('src/routes/app/settings/+page.svelte').toString()).toContain(
			'href="/app/settings/privacy"'
		);
		expect(read('src/lib/site/SiteFooter.svelte').toString()).toContain('href="/privacy"');
	});

	it('can build the Google Play bundle, without the self-update notice and never for the website', () => {
		const scripts = JSON.parse(read('package.json').toString()).scripts;
		expect(scripts.aab).toBe('node scripts/build-apk.mjs --aab');
		const script = read('scripts/build-apk.mjs').toString();
		expect(script).toContain('bundleRelease');
		expect(script).toContain('jarsigner'); // bundles are signed with the upload key
		expect(script).toContain("VITE_PLAY: aabBuild ? '1' : '0'");
		// the bundle goes to the build folder only, never published as the Android download
		expect(
			script.slice(script.indexOf('if (aabBuild) {'), script.indexOf('process.exit(0);'))
		).not.toContain('writeFileSync(releaseFile');
		expect(read('src/lib/updates.svelte.ts').toString()).toContain("VITE_PLAY === '1'");
	});

	it('documents the Play steps and uses the real privacy page address', () => {
		const doc = read('docs/play-store.md').toString();
		expect(doc).toContain('https://dilation.site/privacy');
		expect(doc).toContain('com.simonekittenz.dilationtimer');
		expect(doc).toContain('12 testers');
		expect(doc).toContain('Not affiliated with or endorsed by WIH International Hospital');
	});

	it('keeps the session screen focused: no menu, a one-line dilator strip, round controls', () => {
		const layout = read('src/routes/app/+layout.svelte').toString();
		expect(layout).toContain('path === TODAY && !!store.active');
		expect(layout).toContain('{#if !focus}');
		const timer = read('src/lib/Timer.svelte').toString();
		expect(timer).toContain("class={['steps'");
		expect(timer).toContain('class="round main"');
		// the finish estimate is a pill on the same row as the dilator chips, and no diameter on the ring
		expect(timer).toContain('data-testid="eta"');
		expect(timer).not.toContain('current.diameterMm');
		// the strip's own rule must not wrap onto a second line
		const strip = /\t\.steps \{[^}]*\}/.exec(timer)?.[0] ?? '';
		expect(strip).toContain('display: flex');
		expect(strip).not.toContain('flex-wrap');
	});

	it('has a sideways layout for a phone held in landscape, so a session never needs scrolling', () => {
		const timer = read('src/lib/Timer.svelte').toString();
		expect(timer).toContain('@media (orientation: landscape) and (max-height: 540px)');
		expect(timer).toContain("grid-template-areas: 'hint hint' 'top top' 'stage pad'");
		expect(read('src/routes/app/+layout.svelte').toString()).toContain(
			'@media (orientation: landscape) and (max-height: 540px)'
		);
		// Today puts the routine and the schedule side by side
		const today = read('src/routes/app/+page.svelte').toString();
		expect(today).toContain('class="today"');
		expect(today).toContain('class="side"');
		// both phones turn: the iPhone app lists the sideways orientations and Android never locks it
		expect(read('ios/App/App/Info.plist').toString()).toContain(
			'UIInterfaceOrientationLandscapeLeft'
		);
		expect(read('android/app/src/main/AndroidManifest.xml').toString()).not.toContain(
			'screenOrientation'
		);
	});

	it('has Settings split into pages: a menu, and one page per kind of setting', () => {
		for (const page of ['about', 'alerts', 'encouragement', 'schedule', 'data'])
			expect(existsSync(new URL(`src/routes/app/settings/${page}/+page.svelte`, root))).toBe(true);
		const menu = read('src/routes/app/settings/+page.svelte').toString();
		for (const page of ['about', 'alerts', 'encouragement', 'schedule', 'data'])
			expect(menu).toContain(`/settings/${page}`);
		// the little friend sits with the encouragement, the dilators with the facts about you
		expect(read('src/routes/app/settings/encouragement/+page.svelte').toString()).toContain(
			'Your little friend'
		);
		expect(read('src/routes/app/settings/about/+page.svelte').toString()).toContain(
			'Your dilators'
		);
		// a phase can be pushed back from the schedule, like from the new-dilator message
		const schedule = read('src/routes/app/settings/schedule/+page.svelte').toString();
		expect(schedule).toContain('pushBackPhase');
		expect(schedule).toContain('pushBack(phase, 7)');
		// and the total time of a session is shown
		expect(schedule).toContain('Total per session');
	});

	it('opens a session overview when the dilator chips at the top are tapped', () => {
		const timer = read('src/lib/Timer.svelte').toString();
		expect(timer).toContain("class={['top'");
		expect(timer).toContain('overviewOpen = true');
		expect(timer).toContain('<SessionOverview');
		// it gets out of the way when it is time to switch or the session is done
		expect(timer).toContain("phase !== 'running') overviewOpen = false");
		// the clock lights up with the +1 min sparkle on -1, +1, Continue and "I switched"
		expect(timer.match(/clockLit\+\+/g)?.length).toBeGreaterThanOrEqual(4);
		const sheet = read('src/lib/SessionOverview.svelte').toString();
		expect(sheet).toContain('role="dialog"');
		expect(sheet).toContain("e.key === 'Escape'");
	});

	it('asks "are you sure?" with our own pop up, never the browser\'s plain confirm()', () => {
		for (const file of [
			'src/lib/Timer.svelte',
			'src/routes/app/history/+page.svelte',
			'src/routes/app/settings/schedule/+page.svelte',
			'src/routes/app/settings/data/+page.svelte'
		]) {
			const text = read(file).toString();
			expect(text).not.toMatch(/confirm\(\s*['"`]/);
			expect(text).toContain('ask({');
		}
		expect(read('src/routes/app/+layout.svelte').toString()).toContain('<ConfirmDialog />');
	});

	it('has no donation link on the start page or in the apps', () => {
		for (const file of [
			'src/routes/(site)/+page.svelte',
			'src/routes/(site)/get/+page.svelte',
			'src/routes/(site)/support/+page.svelte',
			'src/lib/site/SiteFooter.svelte',
			'src/routes/app/+layout.svelte',
			'src/routes/app/+page.svelte',
			'src/lib/Timer.svelte'
		])
			expect(read(file).toString().toLowerCase()).not.toContain('ko-fi');
	});
});
