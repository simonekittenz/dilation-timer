// Opens the app in every scenario (src/lib/scenarios.ts) and checks that the page loads without errors and
// shows what the scenario says it shows.
//   npm run scenarios:check              checks them all
//   npm run scenarios:check -- --shots   also writes a picture of each to ~/Desktop/scenarios
//   npm run scenarios:check -- timer-    only the scenarios whose id starts with "timer-"
//   npm run scenarios:check -- --taps    only the things a person does (src/lib/tapChecks.ts)
//   npm run scenarios:focus -- history-calendar today-due   just these screens, no flow map
//   npm run scenarios:focus -- history-calendar --with-taps also run interactions starting there
// Needs Chrome (CHROME_PATH, default the Mac one). It starts its own development server, because the
// scenarios only exist in development.
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';

const CHROME =
	process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 5299;
const args = process.argv.slice(2);
const shots = args.includes('--shots');
const focus = args.includes('--focus');
const names = args.filter((a) => !a.startsWith('--'));
const only = names[0];
const onlyTaps = args.includes('--taps');
const withTaps = args.includes('--with-taps');
if (
	focus &&
	(!names.length ||
		onlyTaps ||
		args.some((a) => a.startsWith('-') && !['--focus', '--shots', '--with-taps'].includes(a)))
) {
	console.error(
		'Usage: npm run scenarios:focus -- <scenario-id> [more ids] [--with-taps] [--shots]'
	);
	process.exit(1);
}
if (withTaps && !focus) {
	console.error('Use --with-taps with npm run scenarios:focus.');
	process.exit(1);
}
const outDir = join(homedir(), 'Desktop', 'scenarios');
if (shots) mkdirSync(outDir, { recursive: true });

const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' });
await server.listen();
const { SCENARIOS } = await server.ssrLoadModule('/src/lib/scenarios.ts');
if (focus) {
	const unknown = names.filter((name) => !SCENARIOS.some((s) => s.id === name));
	if (unknown.length) {
		console.error(`Unknown scenario: ${unknown.join(', ')}. See src/lib/scenarios.ts.`);
		await server.close();
		process.exit(1);
	}
}
const includesScreen = (id) => (focus ? names.includes(id) : !only || id.startsWith(only));
const includesTap = (check) =>
	focus ? withTaps && names.includes(check.scenario) : !only || check.name.startsWith(only);
const browser = await puppeteer.launch({
	executablePath: CHROME,
	headless: true,
	// the sandbox does not start on the GitHub runners
	args: process.env.CI ? ['--no-sandbox'] : []
});

const failures = [];
// Exercise the same content at phone sizes without rebuilding a separate set of fixtures.
const compact = new Set([
	'first-run',
	'setup-sound',
	'today-due',
	'today-nicknames',
	'timer-start',
	'timer-running',
	'timer-switch',
	'timer-finished-checkin',
	'custom',
	'history-checkin',
	'history-calendar',
	'stats-checkin',
	'year',
	'settings',
	'settings-session',
	'settings-announcements',
	'settings-about',
	'settings-schedule',
	'settings-alerts',
	'settings-checkin',
	'site-get',
	'site-support',
	'site-testers',
	'compatibility'
]);

// The overview can be taller than the phone. Scroll to the last line without losing Close
// or moving the timer behind it, even when the check-in makes that page scrollable too.
async function checkOverview(page, problems) {
	await page.click('.timer .top');
	const result = await page.evaluate(async () => {
		const sheet = document.querySelector('dialog:modal[aria-label="Session overview"]');
		if (!sheet?.innerText.includes('About this step')) return 'missing step guidance';
		await Promise.all(sheet.getAnimations().map((a) => a.finished));
		const last = sheet.querySelector('.note');
		const close = sheet.querySelector('[aria-label="Close"]');
		const before = window.scrollY;
		last.scrollIntoView({ block: 'nearest', behavior: 'instant' });
		if (window.scrollY !== before) return 'the timer scrolled behind the overview';
		const closeTop = Math.round(close.getBoundingClientRect().top);
		const lastBottom = Math.round(last.getBoundingClientRect().bottom);
		if (closeTop < 0 || lastBottom > innerHeight)
			return `the overview cuts off Close or its last line (Close top ${closeTop}, last line bottom ${lastBottom}, window ${innerWidth}×${innerHeight})`;
	});
	if (result) problems.push(result);
	await page.keyboard.press('Escape');
	await page.waitForSelector('[data-testid="overview"]', { hidden: true, timeout: 2000 });
}

async function checkPhoneLayout(page, problems) {
	const inline = await page.evaluate(() => {
		const chips = [...document.querySelectorAll('.timer .steps .chip')];
		return chips.every((chip) => chip.offsetTop === chips[0].offsetTop);
	});
	if (!inline) problems.push('the dilator strip wraps at normal phone width');
	for (const [width, height] of [
		[320, 568],
		[568, 320]
	]) {
		await page.setViewport({ width, height });
		for (const scale of [100, 150]) {
			const overflow = await page.evaluate(async (scale) => {
				const root = document.documentElement;
				root.style.fontSize = `${scale}%`;
				await document.fonts.ready;
				await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
				const strip = document.querySelector('.timer .steps')?.getBoundingClientRect();
				const eta = document.querySelector('[data-testid="eta"]')?.getBoundingClientRect();
				if (strip && eta && strip.right > eta.left + 1 && strip.bottom > eta.top + 1)
					return 'timer header overlap';
				const stage = document.querySelector('.timer .stage:has(.ring, .trade)');
				if (stage && innerWidth > innerHeight && scale === 100) {
					const friends = [...stage.querySelectorAll('.mascot')];
					if (!friends.some((el) => el.getBoundingClientRect().width > 0)) return 'missing mascot';
				}
				function checkinFits() {
					const box = (id) =>
						document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
					const form = box('checkin-card');
					if (!form) return true;
					const summary = box('session-summary');
					if (box('yay').top < form.bottom) return false;
					return innerWidth > innerHeight ? form.left >= summary.right : form.top >= summary.bottom;
				}
				if (!checkinFits()) return 'check-in placement';
				const clipped = [...document.querySelectorAll('.app-frame nav a, .pad button')].find(
					(el) => {
						const rect = el.getBoundingClientRect();
						return rect.left < -1 || rect.right > root.clientWidth + 1;
					}
				);
				return (
					clipped?.textContent.trim() || (root.scrollWidth > root.clientWidth + 1 ? 'page' : '')
				);
			}, scale);
			if (overflow) problems.push(`${width}×${height} at ${scale}%: ${overflow} layout problem`);
		}
	}
}
for (const scenario of SCENARIOS.filter((s) => !onlyTaps && includesScreen(s.id))) {
	const page = await browser.newPage();
	await page.setViewport({ width: 440, height: 880, deviceScaleFactor: 2 });
	const problems = [];
	page.on('pageerror', (e) => problems.push(`error on the page: ${e.message}`));
	page.on('console', (m) => {
		if (m.type() === 'error') problems.push(`console error: ${m.text()}`);
	});
	await page.goto(`http://localhost:${PORT}${scenario.path}?scenario=${scenario.id}`, {
		waitUntil: 'networkidle0'
	});
	// a tap, like a real person's, so the web page doesn't show its "tap to turn the sound on" note
	await page.mouse.click(5, 5);
	await new Promise((r) => setTimeout(r, 700));
	const text = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
	if (!scenario.shows)
		problems.push(`it says nothing about what it shows. The page says: ${text.slice(0, 330)}`);
	else if (!text.includes(scenario.shows))
		problems.push(`the page does not show "${scenario.shows}"`);
	// pointing at an element (the flow viewer's notes) must be able to find that same element again
	const lost = await page.evaluate(async () => {
		const { selectorFor } = await import('/src/lib/dev/annotate.ts');
		const missed = [];
		for (const el of document.body.querySelectorAll('*')) {
			const selector = selectorFor(el);
			const found = document.querySelectorAll(selector);
			if (found.length !== 1 || found[0] !== el) missed.push(selector);
		}
		return missed;
	});
	if (lost.length)
		problems.push(
			`${lost.length} elements cannot be found again by their selector, such as ${lost[0]}`
		);
	if (shots) await page.screenshot({ path: join(outDir, `${scenario.id}.png`) });
	if (compact.has(scenario.id)) await checkPhoneLayout(page, problems);
	if (scenario.id.startsWith('timer-')) await checkOverview(page, problems);
	await page.close();
	console.log(`${problems.length ? '✗' : '✓'} ${scenario.id}`);
	for (const p of problems) console.log(`    ${p}`);
	if (problems.length) failures.push(scenario.id);
}

// A timer that can't start must still give the person a way forward without needing the app bundle.
if (!onlyTaps && includesScreen('compatibility')) {
	const page = await browser.newPage();
	await page.evaluateOnNewDocument(() => {
		window.structuredClone = undefined;
	});
	for (const path of ['/app', '/get']) {
		await page.goto(`http://localhost:${PORT}${path}`, { waitUntil: 'networkidle0' });
		if (path === '/get') {
			await page.click('#web button');
			await page.waitForSelector('a[href="/app"]', { timeout: 5000 }).catch(() => {});
		}
		if (!page.url().endsWith('/compatibility.html') || !(await page.$('a[href="/app"]'))) {
			failures.push(`unsupported browser fallback from ${path}`);
		}
	}
	await page.close();
}

// the things a person does (src/lib/tapChecks.ts): tap these in order, and the page should say this afterwards
if (!focus || withTaps) {
	const { TAP_CHECKS } = await server.ssrLoadModule('/src/lib/tapChecks.ts');
	const { getScenario } = await server.ssrLoadModule('/src/lib/scenarios.ts');
	const tap = (page, what) =>
		page.evaluate((what) => {
			const visible = (el) => el.offsetParent !== null;
			const label = (el) => `${el.getAttribute('aria-label') ?? ''} ${el.textContent}`;
			const found =
				typeof what === 'string'
					? [...document.querySelectorAll('button, a')].find(
							(el) => visible(el) && label(el).includes(what)
						)
					: what.text
						? [...document.querySelectorAll(what.css)].find((el) => label(el).includes(what.text))
						: document.querySelector(what.css);
			if (found && typeof what !== 'string' && what.value !== undefined) {
				found.value = what.value;
				found.dispatchEvent(new Event('input', { bubbles: true }));
				found.dispatchEvent(new Event('change', { bubbles: true }));
			} else found?.click();
			return Boolean(found);
		}, what);
	for (const check of TAP_CHECKS.filter(includesTap)) {
		const scenario = getScenario(check.scenario);
		const page = await browser.newPage();
		await page.setViewport({ width: 440, height: 880, deviceScaleFactor: 1 });
		const problems = [];
		page.on('pageerror', (e) => problems.push(`error on the page: ${e.message}`));
		await page.goto(`http://localhost:${PORT}${scenario.path}?scenario=${scenario.id}`, {
			waitUntil: 'networkidle0'
		});
		await new Promise((r) => setTimeout(r, 500));
		for (const what of check.taps) {
			if (!(await tap(page, what))) problems.push(`nothing to tap for ${JSON.stringify(what)}`);
			await new Promise((r) => setTimeout(r, 450));
		}
		// screens fade into each other, and the old one is still there for a moment
		await new Promise((r) => setTimeout(r, 900));
		const text = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
		if (!text.includes(check.shows))
			problems.push(`it does not show "${check.shows}": ${text.slice(0, 200)}`);
		if (check.gone && text.includes(check.gone)) problems.push(`"${check.gone}" is still there`);
		await page.close();
		console.log(`${problems.length ? '✗' : '✓'} taps: ${check.name}`);
		for (const p of problems) console.log(`    ${p}`);
		if (problems.length) failures.push(`taps: ${check.name}`);
	}
}

// the flow viewer (/dev/flows) draws the map of these scenarios: it should load and open a screen
if (!onlyTaps && !focus) {
	const { NODES } = await server.ssrLoadModule('/src/lib/flows.ts');
	const page = await browser.newPage();
	await page.setViewport({ width: 1900, height: 1000 });
	const problems = [];
	page.on('pageerror', (e) => problems.push(`error on the page: ${e.message}`));
	page.on('console', (m) => {
		if (m.type() === 'error') problems.push(`console error: ${m.text()}`);
	});
	await page.goto(`http://localhost:${PORT}/dev/flows`, { waitUntil: 'networkidle0' });
	await page.waitForSelector('.svelte-flow__node-screen', { timeout: 10_000 }).catch(() => {
		problems.push('no screens were drawn');
	});
	const drawn = await page.$$eval('.svelte-flow__node-screen', (nodes) => nodes.length);
	if (drawn === 0 || drawn > NODES.length)
		problems.push(`${drawn} screens drawn, ${NODES.length} on the map`);
	await page
		.click('.svelte-flow__node-screen')
		.catch(() => problems.push('a screen could not be clicked'));
	await page.waitForSelector('aside iframe', { timeout: 5000 }).catch(() => {
		problems.push('clicking a screen did not open it');
	});
	if (shots) await page.screenshot({ path: join(outDir, '_flow-map.png') });
	await page.close();
	console.log(
		`${problems.length ? '✗' : '✓'} the flow map (${drawn} of ${NODES.length} screens drawn)`
	);
	for (const p of problems) console.log(`    ${p}`);
	if (problems.length) failures.push('the flow map');
}

await browser.close();
await server.close();
if (failures.length) {
	console.error(`\n${failures.length} scenario(s) failed: ${failures.join(', ')}`);
	process.exit(1);
}
console.log(focus ? '\nFocused checks passed.' : '\nEvery scenario loads and shows what it says.');
