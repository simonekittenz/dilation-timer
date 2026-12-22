// Makes the two phone pictures on the website's front page (static/site/*.webp), from the real app with made-up data:
//   npm run dev                      (in one terminal: the screenshots are taken of the running app)
//   npm run site:images              (in another; writes to static/site)
// Options (environment variables): STORE_URL (default http://localhost:5273), CHROME_PATH.
// Run it again after a design change. The pictures are for the website only: `npm run build:native` leaves them out of the apps.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const CHROME =
	process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL_BASE = (process.env.STORE_URL ?? 'http://localhost:5273').replace(/\/$/, '');
const OUT = join(new URL('..', import.meta.url).pathname, 'static/site');
mkdirSync(OUT, { recursive: true });

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n) => {
	const d = new Date();
	d.setDate(d.getDate() - n);
	return d;
};
const MIN = 60_000;
const now = Date.now();

const WEEK5 = [
	{ label: 'Dilator 0', color: '#d6c9f5', diameterMm: 20, minutes: 10 },
	{ label: 'Dilator 1', color: '#5a4b9c', diameterMm: 23, minutes: 10 },
	{ label: 'Dilator 2', nickname: 'big boi', color: '#f2c94c', diameterMm: 26, minutes: 30 },
	{ label: 'Dilator 3', color: '#ef7f8a', diameterMm: 29, minutes: 25 }
];
const settings = (mascot) => ({
	startDate: ymd(daysAgo(35)),
	setup: 'done',
	mascot,
	switchWindowMinutes: 1,
	messages: { running: ["You're doing so well ♡"], done: ['You did it! So proud of you 🎀'] }
});
function session(phase, stepIndex, sinceStepStart, alertAgo = null) {
	const stepStartedAt = now - sinceStepStart;
	return {
		id: 'site-demo',
		date: ymd(new Date()),
		slot: 'morning',
		startedAt: stepStartedAt - stepIndex * 10 * MIN,
		steps: WEEK5,
		stepIndex,
		stepStartedAt,
		phase,
		warned: false,
		pausedAt: null,
		adjustMs: 0,
		alertSince: alertAgo === null ? null : now - alertAgo,
		records: WEEK5.slice(0, stepIndex + 1).map((s, i) => ({
			label: s.label,
			nickname: s.nickname,
			color: s.color,
			plannedMinutes: s.minutes,
			startedAt: stepStartedAt - (stepIndex - i) * 10 * MIN,
			endedAt: i < stepIndex ? stepStartedAt - (stepIndex - i - 1) * 10 * MIN : null
		}))
	};
}

// a few finished sessions, so the screens show an ordinary day and not a first time with every dilator
function pastSession(daysBack, slot, hour) {
	const day = daysAgo(daysBack);
	day.setHours(hour, 10, 0, 0);
	const startedAt = day.getTime();
	const steps = WEEK5.map((s, i) => ({
		label: s.label,
		nickname: s.nickname,
		color: s.color,
		plannedMinutes: s.minutes,
		actualSeconds: s.minutes * 60 + 50,
		...(i === 0 ? { readySeconds: 40 } : { switchSeconds: 55 })
	}));
	const total = steps.reduce((sum, s) => sum + s.actualSeconds, 0);
	return {
		id: `site-${daysBack}-${slot}`,
		date: ymd(day),
		slot,
		startedAt,
		finishedAt: startedAt + total * 1000,
		steps
	};
}
const HISTORY = [];
for (let back = 1; back <= 84; back++) {
	HISTORY.push(pastSession(back, 'evening', 20), pastSession(back, 'morning', 8));
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
async function shot(name, state) {
	const page = await browser.newPage();
	await page.setViewport({ width: 440, height: 956, deviceScaleFactor: 2 });
	await page.evaluateOnNewDocument((blob) => {
		localStorage.setItem('dilation-timer:welcome', 'web');
		localStorage.setItem('dilation-timer:hints-seen', JSON.stringify(['session-menu']));
		localStorage.setItem('dilation-timer:v1', blob);
	}, JSON.stringify(state));
	await page.goto(`${URL_BASE}/app`, { waitUntil: 'networkidle0' });
	// room at the top for a phone's camera pill and clock, like the pictures in the store
	await page.addStyleTag({ content: '.shell { padding-top: 48px !important; }' });
	await page.mouse.click(5, 5);
	await new Promise((r) => setTimeout(r, 1500));
	await page.screenshot({ path: join(OUT, name), type: 'webp', quality: 82 });
	await page.close();
}

await shot('timer-bunny.webp', {
	settings: settings('bunny'),
	log: HISTORY,
	active: session('running', 1, 3 * MIN)
});
await shot('switch-kitty.webp', {
	settings: settings('kitty'),
	log: HISTORY,
	active: session('switch', 1, 10 * MIN + 20_000, 20_000)
});
await browser.close();
console.log(`Wrote the website pictures to ${OUT}`);
