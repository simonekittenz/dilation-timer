// Makes promo pictures, for a LinkedIn post and the like:
//   npm run dev                      (in one terminal: the screenshots are taken of the running app)
//   npm run promo:assets             (in another; writes to ~/Desktop/Promo-assets)
// Options (environment variables): STORE_URL (default http://localhost:5273), OUT_DIR, CHROME_PATH.
//
//   linkedin-post-1080x1350.png      one picture for a post (4:5, the biggest a phone feed shows)
//   linkedin-square-1080x1080.png    the same idea, square
//   linkedin-link-1200x627.png       for a post with a link, and a banner
//   carousel/slide-1.png ... 6.png   a swipeable post, one idea per picture (1080 x 1350)
//   linkedin-carousel.pdf            the same slides as one PDF: LinkedIn turns a PDF into a swipeable document post
//   screens/*.png                    the app screenshots they are made from (taken of the real app, with made-up data)
//
// The pictures are made from real screenshots of the current app, so they stay true when the app changes:
// run this again after a design change.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const CHROME =
	process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL_BASE = (process.env.STORE_URL ?? 'http://localhost:5273').replace(/\/$/, '');
const OUT = process.env.OUT_DIR ?? join(homedir(), 'Desktop', 'Promo-assets');
const root = new URL('..', import.meta.url).pathname;
mkdirSync(join(OUT, 'screens'), { recursive: true });
mkdirSync(join(OUT, 'carousel'), { recursive: true });

// ---------- made-up but plausible data, like the store pictures ----------
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n) => {
	const d = new Date();
	d.setDate(d.getDate() - n);
	return d;
};
const MIN = 60_000;
const now = Date.now();

const SETTINGS = {
	startDate: ymd(daysAgo(35)),
	setup: 'done',
	mascot: 'bunny',
	switchWindowMinutes: 1,
	messages: { running: ["You're doing so well ♡"], done: ['You did it! So proud of you 🎀'] }
};
const WEEK5 = [
	{ label: 'Dilator 0', color: '#d6c9f5', diameterMm: 20, minutes: 10 },
	{ label: 'Dilator 1', color: '#5a4b9c', diameterMm: 23, minutes: 10 },
	{ label: 'Dilator 2', nickname: 'big boi', color: '#f2c94c', diameterMm: 26, minutes: 30 },
	{ label: 'Dilator 3', color: '#ef7f8a', diameterMm: 29, minutes: 25 }
];

function session(phase, stepIndex, sinceStepStart, alertAgo = null) {
	const stepStartedAt = now - sinceStepStart;
	return {
		id: 'promo-demo',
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

// a month of sessions, a few skipped days, swap and ready times that vary a little (the same every run)
let seed = 7;
const rand = () => {
	seed = (seed * 1664525 + 1013904223) % 4294967296;
	return seed / 4294967296;
};
function pastSession(daysBack, slot, hour) {
	const day = daysAgo(daysBack);
	day.setHours(hour, 5 + Math.floor(rand() * 20), 0, 0);
	const startedAt = day.getTime();
	const steps = WEEK5.map((s, i) => ({
		label: s.label,
		nickname: s.nickname,
		color: s.color,
		plannedMinutes: s.minutes,
		actualSeconds: s.minutes * 60 + 40 + Math.floor(rand() * 60),
		...(i === 0 ? { readySeconds: 25 + Math.floor(rand() * 50) } : {}),
		...(i > 0 ? { switchSeconds: 40 + Math.floor(rand() * 70) } : {})
	}));
	const total = steps.reduce((sum, s) => sum + s.actualSeconds, 0);
	return {
		id: `promo-${daysBack}-${slot}`,
		date: ymd(day),
		slot,
		startedAt,
		finishedAt: startedAt + total * 1000,
		steps
	};
}
// the Statistics screen is shown for someone about three months in, so its calendar has something in it
const STATS_SETTINGS = { ...SETTINGS, startDate: ymd(daysAgo(100)) };
const MISSED = new Set([9, 17, 31, 44, 58, 63]);
const HISTORY = [];
for (let back = 1; back <= 84; back++) {
	if (MISSED.has(back)) continue; // a missed day or two is real life
	HISTORY.push(pastSession(back, 'evening', 20));
	if (back % 11 !== 5) HISTORY.push(pastSession(back, 'morning', 8));
}

// ---------- the app screenshots ----------
const browser = await puppeteer.launch({
	executablePath: CHROME,
	headless: true,
	args: ['--autoplay-policy=no-user-gesture-required']
});

async function shot(name, { state, path = '/app', steps = async () => {} }) {
	const page = await browser.newPage();
	await page.setViewport({ width: 440, height: 956, deviceScaleFactor: 3 });
	await page.evaluateOnNewDocument((blob) => {
		localStorage.setItem('dilation-timer:welcome', 'web');
		localStorage.setItem('dilation-timer:v1', blob);
	}, JSON.stringify(state));
	await page.goto(URL_BASE + path, { waitUntil: 'networkidle0' });
	// a real iPhone leaves room at the top for the camera pill and the clock (the web page has no such room)
	await page.addStyleTag({ content: '.shell { padding-top: 48px !important; }' });
	await page.mouse.click(5, 5); // like a real tap, so the web page's "tap to turn the sound on" note goes away
	await new Promise((r) => setTimeout(r, 900));
	await steps(page);
	await new Promise((r) => setTimeout(r, 600));
	const file = join(OUT, 'screens', name);
	await page.screenshot({ path: file, type: 'png' });
	await page.close();
	return `data:image/png;base64,${readFileSync(file).toString('base64')}`;
}

const screens = {
	today: await shot('today.png', {
		state: { settings: SETTINGS, log: HISTORY, active: null },
		steps: async (page) => {
			// answer the "new dilator appears" card, so the screen shows the plain day
			await page.evaluate(() => {
				[...document.querySelectorAll('button')]
					.find((b) => b.textContent?.includes('here we go'))
					?.click();
			});
			await new Promise((r) => setTimeout(r, 900));
		}
	}),
	timer: await shot('timer.png', {
		state: { settings: SETTINGS, log: HISTORY, active: session('running', 1, 3 * MIN) }
	}),
	switch: await shot('switch.png', {
		state: {
			settings: SETTINGS,
			log: HISTORY,
			active: session('switch', 1, 10 * MIN + 20_000, 20_000)
		}
	}),
	stats: await shot('stats.png', {
		state: { settings: STATS_SETTINGS, log: HISTORY, active: null },
		path: '/app/history/stats',
		steps: async (page) => {
			await page.evaluate(() => window.scrollTo(0, 0));
		}
	})
};
await browser.close();

// ---------- the pictures ----------
const bunny = readFileSync(join(root, 'static/icon.svg'), 'utf8')
	.replace(/<\?xml[^>]*>/, '')
	.replace(/<svg[^>]*>|<\/svg>/g, '')
	.replace(/<defs>[\s\S]*?<\/defs>/, '')
	.replace(/<rect[^>]*\/>/, '');
const badge = readFileSync(join(root, 'static/app-store-badge.svg'), 'utf8').replace(
	/<\?xml[^>]*>/,
	''
);
const icon = `<svg viewBox="0 0 512 500" xmlns="http://www.w3.org/2000/svg">${bunny}</svg>`;

const FONT = `-apple-system, 'SF Pro Rounded', 'Helvetica Neue', Arial, sans-serif`;
const STYLE = `
* { box-sizing: border-box; margin: 0; }
body { font-family: ${FONT}; -webkit-font-smoothing: antialiased; }
.slide { position: relative; overflow: hidden; color: #6b2a50;
	background: radial-gradient(circle at 15% 12%, #fff6fa 0%, #ffd9ea 48%, #ffb3d6 100%); }
.blob { position: absolute; border-radius: 50%; }
.title { font-weight: 900; line-height: 1.02; letter-spacing: -0.02em; color: #ff3d8d; }
.sub { font-weight: 600; line-height: 1.3; color: #6b2a50; }
.phone { position: absolute; background: #1c1b20; box-shadow: 0 40px 70px rgba(107, 42, 80, 0.30), 0 0 0 2px rgba(0,0,0,0.12), inset 0 0 0 2px #3a3940; }
.phone img { display: block; width: 100%; }
.phone .island { position: absolute; left: 50%; transform: translateX(-50%); background: #000; border-radius: 99px; }
.pill { display: inline-flex; align-items: center; gap: 0.4em; border-radius: 99px; background: rgba(255,255,255,0.75);
	color: #ff3d8d; font-weight: 800; box-shadow: 0 6px 0 rgba(255, 79, 154, 0.16); }
`;

/** A phone with a screenshot in it. `w` is the whole phone's width; position it with the style. */
function phone(src, w, style) {
	const bezel = w * 0.034;
	const innerW = w - bezel * 2;
	return `<div class="phone" style="width:${w}px;border-radius:${w * 0.15}px;padding:${bezel}px;${style}">
	<div style="border-radius:${w * 0.118}px;overflow:hidden;width:${innerW}px;position:relative"><img src="${src}" /></div>
	<div class="island" style="top:${bezel + w * 0.022}px;width:${w * 0.27}px;height:${w * 0.072}px"></div></div>`;
}
const blobs = (u) => `
	<div class="blob" style="right:${-140 * u}px;top:${-160 * u}px;width:${520 * u}px;height:${520 * u}px;background:rgba(255,255,255,0.45)"></div>
	<div class="blob" style="left:${-180 * u}px;bottom:${220 * u}px;width:${420 * u}px;height:${420 * u}px;background:rgba(255,79,154,0.10)"></div>`;

// one slide of the carousel (and the pictures made from the same pieces), drawn for 1080 x 1350
function slide(inner) {
	return `<div class="slide" style="width:1080px;height:1350px">${blobs(1)}${inner}</div>`;
}
const head = (title, sub) => `
	<div style="position:absolute;left:84px;right:84px;top:96px">
		<div class="title" style="font-size:104px">${title}</div>
		<div class="sub" style="font-size:42px;margin-top:30px;max-width:860px">${sub}</div>
	</div>`;
const SLIDES = [
	slide(`
		<div style="position:absolute;left:84px;top:96px;display:flex;align-items:center;gap:34px">
			<div style="width:150px;height:150px">${icon}</div>
			<div class="title" style="font-size:112px">Dilation<br />timer</div>
		</div>
		<div class="sub" style="position:absolute;left:84px;top:372px;font-size:50px;max-width:820px">
			A cute, calm timer for dilation sessions.
		</div>
		${phone(screens.timer, 640, 'left:220px;top:560px')}`),
	slide(`${head('Your schedule, worked out for you', 'Enter your surgery date once. It knows which week you’re in and what’s on today.')}
		${phone(screens.today, 640, 'left:220px;top:640px')}`),
	slide(`${head('Every dilator, counted down', 'Pause, add a minute, or hold + for five. The time stays right even when your phone sleeps.')}
		${phone(screens.timer, 640, 'left:220px;top:640px')}`),
	slide(`${head('A gentle nudge to switch', 'A quiet moment to swap, then a soft reminder. Need longer? One tap.')}
		${phone(screens.switch, 640, 'left:220px;top:600px')}`),
	slide(`${head('See how it’s going', 'Time with each dilator, your streak, and how long your swaps usually take.')}
		${phone(screens.stats, 640, 'left:220px;top:600px')}`),
	slide(`
		<div style="position:absolute;left:0;right:0;top:130px;text-align:center">
			<div style="width:240px;height:240px;margin:0 auto">${icon}</div>
			<div class="title" style="font-size:112px;margin-top:40px">Dilation timer</div>
			<div class="sub" style="font-size:46px;margin:26px auto 0;max-width:800px">Free for iPhone and Android.<br />No accounts, no ads, no tracking.</div>
		</div>
		<div style="position:absolute;left:0;right:0;top:760px;display:grid;justify-items:center;gap:36px">
			<div style="width:360px;height:120px">${badge.replace('<svg', '<svg style="width:100%;height:100%"')}</div>
			<div class="pill" style="font-size:44px;padding:26px 48px">Android: download from the website</div>
			<div class="pill" style="font-size:50px;padding:22px 52px;background:#ff3d8d;color:#fff">dilation.site</div>
		</div>
		<div class="sub" style="position:absolute;left:84px;right:84px;bottom:70px;text-align:center;font-size:28px;opacity:0.75;font-weight:500">
			A personal tool, not medical advice. Always follow your own clinic’s instructions.
		</div>`)
];

// the single pictures
const post = `<div class="slide" style="width:1080px;height:1350px">${blobs(1)}
	<div style="position:absolute;left:84px;top:96px;display:flex;align-items:center;gap:30px">
		<div style="width:120px;height:120px">${icon}</div>
		<div class="title" style="font-size:96px">Dilation Timer</div>
	</div>
	<div class="sub" style="position:absolute;left:84px;top:290px;font-size:56px;max-width:880px">Stay on top of your dilation routine.<br />Less juggling timers, more Netflix and chill.</div>
	${phone(screens.timer, 500, 'left:60px;top:600px;transform:rotate(-4deg)')}
	${phone(screens.switch, 500, 'left:520px;top:720px;transform:rotate(3deg)')}
	<div class="pill" style="position:absolute;left:84px;top:468px;font-size:34px;padding:16px 34px">Free · iPhone &amp; Android</div>
</div>`;
const square = `<div class="slide" style="width:1080px;height:1080px">${blobs(0.9)}
	<div style="position:absolute;left:80px;top:64px;display:flex;align-items:center;gap:26px">
		<div style="width:104px;height:104px">${icon}</div>
		<div class="title" style="font-size:84px">Dilation Timer</div>
	</div>
	<div class="sub" style="position:absolute;left:80px;top:200px;font-size:44px;max-width:900px">Stay on top of your dilation routine.<br />Less juggling timers, more Netflix and chill.</div>
	<div class="pill" style="position:absolute;left:80px;top:352px;font-size:30px;padding:14px 30px">Free · iPhone &amp; Android</div>
	${phone(screens.timer, 430, 'left:90px;top:470px;transform:rotate(-3deg)')}
	${phone(screens.switch, 430, 'left:560px;top:520px;transform:rotate(3deg)')}
</div>`;
const link = `<div class="slide" style="width:1200px;height:627px">${blobs(0.55)}
	<div style="position:absolute;left:70px;top:64px;display:flex;align-items:center;gap:22px">
		<div style="width:88px;height:88px">${icon}</div>
		<div class="title" style="font-size:62px">Dilation Timer</div>
	</div>
	<div class="sub" style="position:absolute;left:70px;top:206px;font-size:38px;max-width:500px">Stay on top of your dilation routine.<br />Less juggling timers, more Netflix and chill.</div>
	<div class="pill" style="position:absolute;left:70px;bottom:62px;font-size:28px;padding:14px 28px">Free · iPhone &amp; Android</div>
	${phone(screens.timer, 300, 'left:650px;top:70px;transform:rotate(-3deg)')}
	${phone(screens.switch, 300, 'left:890px;top:130px;transform:rotate(3deg)')}
</div>`;

const browser2 = await puppeteer.launch({ executablePath: CHROME, headless: true });
async function render(file, html, w, h) {
	const page = await browser2.newPage();
	await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
	await page.setContent(
		`<!doctype html><html><head><meta charset="utf-8"><style>${STYLE}</style></head><body>${html}</body></html>`
	);
	await page.screenshot({ path: join(OUT, file), type: 'png' });
	await page.close();
}
await render('linkedin-post-1080x1350.png', post, 1080, 1350);
await render('linkedin-square-1080x1080.png', square, 1080, 1080);
await render('linkedin-link-1200x627.png', link, 1200, 627);
for (const [i, html] of SLIDES.entries())
	await render(`carousel/slide-${i + 1}.png`, html, 1080, 1350);

// the same slides as one PDF
const pdf = await browser2.newPage();
await pdf.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${STYLE}
@page { size: 1080px 1350px; margin: 0 }
.slide { break-after: page; page-break-after: always; }
</style></head><body>${SLIDES.join('')}</body></html>`);
await pdf.pdf({
	path: join(OUT, 'linkedin-carousel.pdf'),
	width: '1080px',
	height: '1350px',
	printBackground: true
});
await browser2.close();

writeFileSync(
	join(OUT, 'README.txt'),
	`Promo pictures for Dilation timer. Made by "npm run promo:assets" from screenshots of the real app.

linkedin-post-1080x1350.png    one picture for a post (4:5)
linkedin-square-1080x1080.png  the same, square
linkedin-link-1200x627.png     for a post with a link, or as a banner
carousel/slide-1..6.png        a swipeable post: upload the PDF below as a "document" on LinkedIn
linkedin-carousel.pdf          the six slides as one PDF
screens/                       the app screenshots (made-up data)
`
);
console.log(`Wrote the promo pictures to ${OUT}`);
