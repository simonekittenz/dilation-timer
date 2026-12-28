import { readDeviceMetrics, type DeviceMetrics } from './deviceMetrics';
import { featuresInUse, isSyncing, type FeatureSettings } from './featureUse';
import { nativePlatform } from './platform';
import { STORAGE_KEYS } from './storageKeys';
import { SENTRY_DSN, TELEMETRYDECK } from './telemetryConfig';
import { APP_VERSION } from './version';

/**
 * Error reports and basic counts from the iPhone and Android apps (never the website, which has its own visit counter, and
 * never the web version), so a bug someone hits can be found and fixed. It is on unless the person turns it off in
 * Settings → Your data.
 *
 * What may leave the phone is small and fixed: for an error, its message, the names of the code files and line numbers where
 * it happened, which part of the app it came from, the app version and the system (iOS 18.2, Android 15 and the phone model
 * Android reports). For a purchase problem also what the phone says about its App Store (may it buy, which country's store, production or TestFlight).
 * Counts carry their name, app, system, model and screen details, and random install and launch numbers. The count of an app
 * opening also says which optional features are on or off (see featureUse.ts), so the number of people using each can be seen.
 * Never a schedule, a date, the history, a check-in
 * answer, a note, a dilator or anything typed. Keep it that way: nothing here takes the app's data as input.
 *
 * Errors go to Sentry and counts to TelemetryDeck, both by plain web requests, so no code from either runs in the app.
 */
export interface TelemetryContext {
	enabled: boolean;
	platform: 'ios' | 'android';
	version: string;
	/** `navigator.userAgent`, for the system version. */
	userAgent: string;
	/** Developing or testing: reported, but marked so it is kept apart. */
	test: boolean;
	/** The random number for this install, made when sharing starts. */
	installId: string;
	/** Shared by all counts while sharing stays on, including the first App.opened. */
	metrics?: Promise<DeviceMetrics>;
}

type Send = (url: string, init: RequestInit) => Promise<unknown>;

const MAX_ERRORS = 10;
const MESSAGE = 300;
const IGNORED = /ResizeObserver loop|^Script error\.?$|Load failed$|Failed to fetch|NetworkError/i;

let context: TelemetryContext | null = null;
let send: Send = (url, init) => fetch(url, init);
const sent = new Set<string>();
let launch = '';

/** For tests: where requests go instead of the network. */
export function setTransportForTests(next?: Send) {
	send = next ?? ((url, init) => fetch(url, init));
	sent.clear();
	launch = '';
}

/** Turns sharing on or off, and says what this phone is. Called when the app starts and whenever the setting changes. */
export function configureTelemetry(next: TelemetryContext | null) {
	context = next?.enabled ? next : null;
	if (!context) {
		sent.clear();
		launch = '';
	}
}

export const telemetryConfigured = () => !!(parseDsn(SENTRY_DSN) || telemetryDeckReady());
const telemetryDeckReady = () => !!(TELEMETRYDECK.namespace && TELEMETRYDECK.appID);

/** "https://key@host/42" → where to send and how to sign it. */
export function parseDsn(dsn: string): { url: string; key: string; dsn: string } | null {
	try {
		const u = new URL(dsn);
		const project = u.pathname.replace(/^\/+|\/+$/g, '');
		if (u.protocol !== 'https:' || !u.username || !/^\d+$/.test(project)) return null;
		return {
			url: `https://${u.host}/api/${project}/envelope/?sentry_key=${encodeURIComponent(u.username)}&sentry_version=7`,
			key: u.username,
			dsn: `https://${u.username}@${u.host}/${project}`
		};
	} catch {
		return null;
	}
}

/** An error's words, without addresses with queries, e-mail addresses or long numbers, and short. */
export function scrub(text: string): string {
	return text
		.replace(/(https?:\/\/[^\s?#"')]+)[^\s"')]*/g, '$1')
		.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '<email>')
		.replace(/\d{6,}/g, '<number>')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, MESSAGE);
}

export interface Frame {
	filename: string;
	function?: string;
	lineno?: number;
	colno?: number;
}

/** Stack frames as Safari/Chrome print them, with only the file's path inside the app, the oldest call first. */
export function parseStack(stack: unknown): Frame[] {
	if (typeof stack !== 'string') return [];
	const frames: Frame[] = [];
	for (const line of stack.split('\n').slice(0, 30)) {
		const m =
			/^\s*(?:at\s+)?(?:(.*?)\s*[@(])?(?:https?|capacitor|file):\/\/[^/\s)]*\/?([^\s):]*?):(\d+):(\d+)\)?\s*$/.exec(
				line
			);
		if (!m) continue;
		frames.push({
			filename: m[2] ?? '',
			...(m[1] ? { function: m[1].replace(/^async\s+/, '') } : {}),
			lineno: Number(m[3]),
			colno: Number(m[4])
		});
	}
	return frames.slice(0, 15).reverse();
}

export function systemOf(userAgent: string): { os: string; model?: string } {
	const ios = /OS (\d+)[_.](\d+)/.exec(userAgent);
	if (ios && /iPhone|iPad/.test(userAgent)) return { os: `iOS ${ios[1]}.${ios[2]}` };
	const android = /Android ([\d.]+)(?:; ([^;)]+?))?(?: Build|[;)])/.exec(userAgent);
	if (android) return { os: `Android ${android[1]}`, ...(android[2] ? { model: android[2] } : {}) };
	return { os: 'unknown' };
}

const hex = (bytes: number) =>
	Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
		b.toString(16).padStart(2, '0')
	).join('');

interface Info {
	type: string;
	message: string;
	code?: string;
	frames: Frame[];
}

/** What an error is: the real one, or a plugin's rejection (`{ code, message }`), or whatever was thrown. */
export function describe(error: unknown): Info {
	if (error instanceof Error || (typeof error === 'object' && error !== null)) {
		const e = error as { name?: unknown; message?: unknown; code?: unknown; stack?: unknown };
		const message = typeof e.message === 'string' ? e.message : String(error);
		return {
			type: typeof e.name === 'string' && e.name ? e.name : 'Error',
			message: scrub(message),
			...(typeof e.code === 'string' || typeof e.code === 'number' ? { code: String(e.code) } : {}),
			frames: parseStack(e.stack)
		};
	}
	return { type: 'Error', message: scrub(String(error)), frames: [] };
}

export function sentryEnvelope(
	c: TelemetryContext,
	dsn: { dsn: string },
	info: Info,
	where: string,
	extra: Record<string, string | number> = {},
	now = new Date()
): string {
	const id = hex(16);
	const system = systemOf(c.userAgent);
	// Only the engine major, never the raw user agent. WKWebView ships with iOS.
	const webView =
		c.platform === 'android' ? /\bChrome\/(\d{2,3})\./.exec(c.userAgent)?.[1] : undefined;
	const event = {
		event_id: id,
		timestamp: now.getTime() / 1000,
		platform: 'javascript',
		level: 'error',
		release: `dilation-timer@${c.version}`,
		environment: c.test ? 'development' : 'production',
		exception: {
			values: [
				{
					type: info.type,
					value: info.message,
					...(info.frames.length ? { stacktrace: { frames: info.frames } } : {})
				}
			]
		},
		tags: {
			where,
			platform: c.platform,
			...(info.code ? { code: info.code } : {}),
			...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, scrub(String(v))]))
		},
		contexts: {
			os: { name: system.os },
			...(webView ? { browser: { name: 'Android WebView', version: webView } } : {}),
			...(system.model ? { device: { model: system.model } } : {})
		}
	};
	const head = JSON.stringify({ event_id: id, sent_at: now.toISOString(), dsn: dsn.dsn });
	return `${head}\n${JSON.stringify({ type: 'event' })}\n${JSON.stringify(event)}\n`;
}

/** Tells the developer about an error. `where` names the part of the app ("purchases.buy"); extras are short facts, never the person's data. */
export function reportError(
	error: unknown,
	where: string,
	extra: Record<string, string | number> = {}
): void {
	const c = context;
	const dsn = parseDsn(SENTRY_DSN);
	if (!c || !dsn || sent.size >= MAX_ERRORS) return;
	const info = describe(error);
	if (!info.message || IGNORED.test(info.message)) return;
	const key = `${where}|${info.type}|${info.message}`;
	if (sent.has(key)) return;
	sent.add(key);
	try {
		void Promise.resolve(
			send(dsn.url, {
				method: 'POST',
				body: sentryEnvelope(c, dsn, info, where, extra),
				headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
				keepalive: true,
				credentials: 'omit',
				referrerPolicy: 'no-referrer'
			})
		).catch(() => undefined);
	} catch {
		// reporting is never worth breaking the app for
	}
}

/** TelemetryDeck expects logical points and a separate pixel scale, not the web view's viewport. */
function screenParameters() {
	if (typeof window === 'undefined' || !window.screen) return {};
	return {
		'TelemetryDeck.Device.screenResolutionWidth': window.screen.width,
		'TelemetryDeck.Device.screenResolutionHeight': window.screen.height,
		'TelemetryDeck.Device.screenScaleFactor': window.devicePixelRatio
	};
}

/** Standard TelemetryDeck v3 keys. List each one explicitly rather than forwarding a plugin result. */
function countParameters(c: TelemetryContext, device: DeviceMetrics) {
	const platform = c.platform === 'ios' ? 'iOS' : 'Android';
	const fallback = systemOf(c.userAgent);
	const release = device.systemVersion || fallback.os.split(' ')[1];
	const os = release ? `${platform} ${release}` : fallback.os;
	const [major, minor = '0'] = release?.split('.') ?? [];
	const version = device.version || c.version;
	return {
		// Keep existing custom charts working alongside the built-in ones.
		'App.platform': c.platform,
		'App.version': version,
		'App.os': os,
		'TelemetryDeck.AppInfo.version': version,
		'TelemetryDeck.AppInfo.buildNumber': device.build,
		'TelemetryDeck.AppInfo.versionAndBuildNumber': device.build
			? `${version} (build ${device.build})`
			: undefined,
		'TelemetryDeck.Device.platform': platform,
		'TelemetryDeck.Device.operatingSystem': platform,
		'TelemetryDeck.Device.systemVersion': os,
		'TelemetryDeck.Device.systemMajorVersion': major ? `${platform} ${major}` : undefined,
		'TelemetryDeck.Device.systemMajorMinorVersion': major
			? `${platform} ${major}.${minor}`
			: undefined,
		'TelemetryDeck.Device.brand': device.brand || device.manufacturer,
		'Device.manufacturer': device.manufacturer,
		'TelemetryDeck.Device.modelName': device.model || fallback.model,
		...screenParameters(),
		// This is our direct HTTP sender, not the Swift or Kotlin SDK.
		'TelemetryDeck.SDK.name': 'DilationTimerHTTP',
		'TelemetryDeck.SDK.version': '1.0',
		'TelemetryDeck.SDK.nameAndVersion': 'DilationTimerHTTP 1.0'
	};
}

/** Counts something happening. `extra` is short fixed words about the app, never anything the person entered. */
export function signal(type: string, now = new Date(), extra: Record<string, string> = {}): void {
	const c = context;
	if (!c || !telemetryDeckReady()) return;
	if (!c.metrics) return sendCount(c, type, now, {}, extra);
	void c.metrics.then((device) => {
		// Turning sharing off (even off and back on) invalidates pending counts.
		if (context?.metrics === c.metrics) sendCount(c, type, now, device, extra);
	});
}

function sendCount(
	c: TelemetryContext,
	type: string,
	now: Date,
	device: DeviceMetrics,
	extra: Record<string, string>
) {
	launch ||= hex(8);
	const event = {
		appID: TELEMETRYDECK.appID,
		clientUser: c.installId,
		sessionID: launch,
		receivedAt: now.toISOString(),
		type,
		isTestMode: c.test ? 'true' : 'false',
		...extra,
		...countParameters(c, device)
	};
	try {
		void Promise.resolve(
			send(`https://nom.telemetrydeck.com/v3/${encodeURIComponent(TELEMETRYDECK.namespace)}/`, {
				method: 'POST',
				body: JSON.stringify([event]),
				headers: { 'Content-Type': 'application/json; charset=utf-8' },
				keepalive: true,
				credentials: 'omit',
				referrerPolicy: 'no-referrer'
			})
		).catch(() => undefined);
	} catch {
		// never worth breaking the app for
	}
}

/** Reports what nobody caught: a script error, or a promise that failed with nobody listening. */
export function watchForErrors(target: Pick<Window, 'addEventListener' | 'removeEventListener'>) {
	const onError = (e: Event) => {
		const { error, message } = e as ErrorEvent;
		reportError(error ?? message, 'uncaught');
	};
	const onRejection = (e: Event) => reportError((e as PromiseRejectionEvent).reason, 'rejected');
	target.addEventListener('error', onError);
	target.addEventListener('unhandledrejection', onRejection);
	return () => {
		target.removeEventListener('error', onError);
		target.removeEventListener('unhandledrejection', onRejection);
	};
}

type Keeper = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The random number for this install, made the first time it is needed. */
export function installId(storage: Keeper): string {
	try {
		const kept = storage.getItem(STORAGE_KEYS.telemetryId);
		if (kept) return kept;
		const made = hex(16);
		storage.setItem(STORAGE_KEYS.telemetryId, made);
		return made;
	} catch {
		return hex(16);
	}
}

function readKept(storage: Keeper, key: string): string | null {
	try {
		return storage.getItem(key);
	} catch {
		return null;
	}
}

/** Turning sharing off also forgets the number, so turning it on again starts as someone new. */
export function forgetInstall(storage: Keeper) {
	try {
		storage.removeItem(STORAGE_KEYS.telemetryId);
	} catch {
		// nothing was kept
	}
}

/**
 * Follows the settings: on in the iPhone and Android apps unless the person turned it off (and the services are set up).
 * `opened` counts the app being started, once per start.
 */
export function applyTelemetry(
	settings: FeatureSettings & { diagnostics?: boolean },
	storage: Keeper,
	opened = false
) {
	const platform = nativePlatform();
	const on = platform !== 'web' && settings.diagnostics !== false && telemetryConfigured();
	if (!on) {
		configureTelemetry(null);
		forgetInstall(storage);
		return;
	}
	configureTelemetry({
		enabled: true,
		platform,
		version: APP_VERSION,
		userAgent: typeof navigator === 'undefined' ? '' : navigator.userAgent,
		test: import.meta.env.DEV,
		installId: installId(storage),
		metrics: telemetryDeckReady() ? (context?.metrics ?? readDeviceMetrics()) : undefined
	});
	if (opened) {
		const syncing = isSyncing(readKept(storage, STORAGE_KEYS.sync));
		signal('App.opened', new Date(), featuresInUse(settings, { platform, syncing }));
	}
}

/** The one-time hint that says sharing exists (see DiagnosticsNotice.svelte). */
export const NOTICE_HINT = 'diagnostics-notice';

/** Whether this copy of the app can share at all, so Settings shows the switch: the apps, and development for looking at it. */
export const canShareReports = () => nativePlatform() !== 'web' || import.meta.env.DEV;
