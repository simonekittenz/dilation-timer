// Opens the app in every scenario (src/lib/scenarios.ts) and checks that the page loads without errors and
// shows what the scenario says it shows.
//   npm run scenarios:check              checks them all
//   npm run scenarios:check -- --shots   also writes a picture of each to ~/Desktop/scenarios
//   npm run scenarios:check -- timer-    only the scenarios whose id starts with "timer-"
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
const only = args.find((a) => !a.startsWith('--'));
const outDir = join(homedir(), 'Desktop', 'scenarios');
if (shots) mkdirSync(outDir, { recursive: true });

const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' });
await server.listen();
const { SCENARIOS } = await server.ssrLoadModule('/src/lib/scenarios.ts');
const browser = await puppeteer.launch({
	executablePath: CHROME,
	headless: true,
	// the sandbox does not start on the GitHub runners
	args: process.env.CI ? ['--no-sandbox'] : []
});

const failures = [];
for (const scenario of SCENARIOS.filter((s) => !only || s.id.startsWith(only))) {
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
	if (shots) await page.screenshot({ path: join(outDir, `${scenario.id}.png`) });
	await page.close();
	console.log(`${problems.length ? '✗' : '✓'} ${scenario.id}`);
	for (const p of problems) console.log(`    ${p}`);
	if (problems.length) failures.push(scenario.id);
}

await browser.close();
await server.close();
if (failures.length) {
	console.error(`\n${failures.length} scenario(s) failed: ${failures.join(', ')}`);
	process.exit(1);
}
console.log('\nEvery scenario loads and shows what it says.');
