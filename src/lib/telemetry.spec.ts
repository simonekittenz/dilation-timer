import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	applyTelemetry,
	canShareReports,
	configureTelemetry,
	describe as describeError,
	installId,
	parseDsn,
	parseStack,
	reportError,
	scrub,
	sentryEnvelope,
	setTransportForTests,
	signal,
	systemOf,
	watchForErrors,
	type TelemetryContext
} from './telemetry';

const config = vi.hoisted(() => ({
	SENTRY_DSN: 'https://abc123@o1.ingest.sentry.io/42',
	TELEMETRYDECK: { namespace: 'com.example', appID: 'AAAA-BBBB' }
}));
vi.mock('./telemetryConfig', () => config);

const IPHONE =
	'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const PIXEL =
	'Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';
const context: TelemetryContext = {
	enabled: true,
	platform: 'ios',
	version: '2.1',
	userAgent: IPHONE,
	test: false,
	installId: 'install-1'
};

const requests: { url: string; init: RequestInit }[] = [];
beforeEach(() => {
	requests.length = 0;
	setTransportForTests(async (url, init) => void requests.push({ url, init }));
	configureTelemetry(context);
});
afterEach(() => {
	configureTelemetry(null);
	vi.unstubAllGlobals();
});

describe('what an error report says', () => {
	it('cleans a message: no query strings, e-mail addresses or long numbers, and short', () => {
		expect(
			scrub('Failed https://dilation.site/a/b?token=secret#x for me@example.com id 1234567890')
		).toBe('Failed https://dilation.site/a/b for <email> id <number>');
		expect(scrub('x'.repeat(1000))).toHaveLength(300);
	});

	it('reads stack lines from Safari and Chrome, keeping only the file inside the app', () => {
		const frames = parseStack(
			[
				'buy@capacitor://localhost/_app/immutable/chunks/abc.js:12:34',
				'at async go (https://localhost/_app/immutable/entry/app.js:5:6)',
				'nonsense'
			].join('\n')
		);
		expect(frames).toEqual([
			{ filename: '_app/immutable/entry/app.js', function: 'go', lineno: 5, colno: 6 },
			{ filename: '_app/immutable/chunks/abc.js', function: 'buy', lineno: 12, colno: 34 }
		]);
		expect(parseStack(undefined)).toEqual([]);
	});

	it('names the system without anything personal', () => {
		expect(systemOf(IPHONE)).toEqual({ os: 'iOS 18.2' });
		expect(systemOf(PIXEL)).toEqual({ os: 'Android 15', model: 'Pixel 8' });
		expect(systemOf('curl')).toEqual({ os: 'unknown' });
	});

	it('understands an error, a plugin rejection and a thrown string', () => {
		expect(describeError(new TypeError('bad'))).toMatchObject({
			type: 'TypeError',
			message: 'bad'
		});
		expect(describeError({ message: 'Store down', code: 'UNAVAILABLE' })).toMatchObject({
			message: 'Store down',
			code: 'UNAVAILABLE'
		});
		expect(describeError('just words')).toMatchObject({ type: 'Error', message: 'just words' });
	});

	it('makes an envelope Sentry can read', () => {
		const dsn = parseDsn(config.SENTRY_DSN);
		if (!dsn) throw new Error('no dsn');
		const lines = sentryEnvelope(
			context,
			dsn,
			describeError(new Error('boom')),
			'purchases.buy',
			{ missing: 'a,b' },
			new Date(Date.UTC(2026, 11, 24))
		)
			.trim()
			.split('\n')
			.map((l) => JSON.parse(l));
		expect(lines[0]).toMatchObject({ dsn: 'https://abc123@o1.ingest.sentry.io/42' });
		expect(lines[1]).toEqual({ type: 'event' });
		expect(lines[2]).toMatchObject({
			release: 'dilation-timer@2.1',
			environment: 'production',
			exception: { values: [{ type: 'Error', value: 'boom' }] },
			tags: { where: 'purchases.buy', platform: 'ios', missing: 'a,b' },
			contexts: { os: { name: 'iOS 18.2' } }
		});
	});

	it('includes the Android engine major in error reports without sending the full user agent', () => {
		configureTelemetry({
			...context,
			platform: 'android',
			userAgent: PIXEL.replace('Chrome/120', 'Chrome/120.0.12.34')
		});
		reportError(new Error('Test'), 'uncaught');
		const body = String(requests[0]?.init.body);
		expect(body).toContain('"browser":{"name":"Android WebView","version":"120"}');
		expect(body).not.toContain('120.0.12.34');
		expect(body).not.toContain('Mozilla');
	});

	it('only accepts a DSN that points somewhere secure', () => {
		expect(parseDsn('https://k@o1.ingest.sentry.io/42')?.url).toBe(
			'https://o1.ingest.sentry.io/api/42/envelope/?sentry_key=k&sentry_version=7'
		);
		for (const bad of ['', 'nope', 'http://k@host/1', 'https://host/1', 'https://k@host/x'])
			expect(parseDsn(bad)).toBeNull();
	});
});

describe('sending', () => {
	it('sends an error once, and no more than ten different ones a launch', () => {
		reportError(new Error('one'), 'a');
		reportError(new Error('one'), 'a');
		expect(requests).toHaveLength(1);
		expect(requests[0]?.url).toContain('/api/42/envelope/');
		for (let i = 0; i < 20; i++) reportError(new Error(`e${i}`), 'b');
		expect(requests).toHaveLength(10);
	});

	it('ignores browser noise, and says nothing when sharing is off', () => {
		reportError(new Error('ResizeObserver loop completed'), 'x');
		expect(requests).toHaveLength(0);
		configureTelemetry(null);
		reportError(new Error('real'), 'x');
		signal('App.opened');
		expect(requests).toHaveLength(0);
	});

	it('counts with only a name, the version, the system and the random number', () => {
		signal('Session.finished', new Date(Date.UTC(2026, 11, 24)));
		const [request] = requests;
		expect(request?.url).toBe('https://nom.telemetrydeck.com/v3/com.example/');
		const [event] = JSON.parse(String(request?.init.body)) as Record<string, string>[];
		expect(event).toMatchObject({
			appID: 'AAAA-BBBB',
			clientUser: 'install-1',
			type: 'Session.finished',
			isTestMode: 'false',
			'App.platform': 'ios',
			'App.version': '2.1',
			'App.os': 'iOS 18.2'
		});
		expect(Object.keys(event ?? {}).sort()).toEqual(
			[
				'App.os',
				'App.platform',
				'App.version',
				'appID',
				'clientUser',
				'isTestMode',
				'receivedAt',
				'sessionID',
				'type'
			].sort()
		);
	});

	it('survives a network that is down', async () => {
		setTransportForTests(() => Promise.reject(new Error('offline')));
		expect(() => reportError(new Error('x'), 'y')).not.toThrow();
		expect(() => signal('A')).not.toThrow();
		setTransportForTests(() => {
			throw new Error('sync');
		});
		expect(() => signal('B')).not.toThrow();
	});

	it('reports what nobody caught', () => {
		const target = new EventTarget();
		const stop = watchForErrors(target as unknown as Window);
		target.dispatchEvent(Object.assign(new Event('error'), { error: new Error('uncaught one') }));
		target.dispatchEvent(
			Object.assign(new Event('unhandledrejection'), { reason: new Error('rejected one') })
		);
		expect(requests).toHaveLength(2);
		stop();
		target.dispatchEvent(Object.assign(new Event('error'), { error: new Error('after') }));
		expect(requests).toHaveLength(2);
	});
});

describe('following the setting', () => {
	const data = new Map<string, string>();
	const storage = {
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => void data.set(k, v),
		removeItem: (k: string) => void data.delete(k)
	};
	beforeEach(() => data.clear());

	it('stays quiet in a browser', () => {
		vi.stubGlobal('window', {});
		applyTelemetry({}, storage, true);
		signal('x');
		expect(requests).toHaveLength(0);
	});

	it('starts in the app, counts the start, and forgets the install when switched off', () => {
		vi.stubGlobal('window', { Capacitor: { getPlatform: () => 'android' } });
		vi.stubGlobal('navigator', { userAgent: PIXEL });
		applyTelemetry({}, storage, true);
		expect(requests).toHaveLength(1);
		expect(JSON.parse(String(requests[0]?.init.body))[0]).toMatchObject({
			type: 'App.opened',
			'App.platform': 'android'
		});
		const id = installId(storage);
		expect(installId(storage)).toBe(id);
		applyTelemetry({ diagnostics: false }, storage);
		signal('after');
		expect(requests).toHaveLength(1);
		expect(data.size).toBe(0);
		applyTelemetry({ diagnostics: true }, storage);
		expect(installId(storage)).not.toBe(id);
	});

	it('copes with storage that cannot be used', () => {
		const broken = {
			getItem: () => {
				throw new Error('no');
			},
			setItem: () => undefined,
			removeItem: () => {
				throw new Error('no');
			}
		};
		expect(installId(broken)).toMatch(/^[0-9a-f]{32}$/);
	});
});

describe('the rest', () => {
	it('uses the real network when no test transport is set', () => {
		const fetchSpy = vi.fn(() => Promise.resolve(new Response('')));
		vi.stubGlobal('fetch', fetchSpy);
		setTransportForTests();
		configureTelemetry(context);
		signal('App.opened');
		expect(fetchSpy).toHaveBeenCalledTimes(1);
	});

	it('offers the switch in the apps and in development, not on the website', () => {
		vi.stubGlobal('window', {});
		expect(canShareReports()).toBe(import.meta.env.DEV);
		vi.stubGlobal('window', { Capacitor: { getPlatform: () => 'ios' } });
		expect(canShareReports()).toBe(true);
	});
});
