import { readFileSync, readdirSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { wantsCalm } from './motion';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.resetModules();
});

/** A fresh copy of the module, which remembers (once) that it is watching the phone. */
const fresh = async () => (await import('./motion')).applyMotion;

describe('wantsCalm', () => {
	it('follows the phone unless Settings says otherwise', () => {
		expect(wantsCalm(undefined, true)).toBe(true);
		expect(wantsCalm(undefined, false)).toBe(false);
	});

	it('does what Settings says, whatever the phone says', () => {
		expect(wantsCalm('reduced', false)).toBe(true);
		expect(wantsCalm('full', true)).toBe(false);
	});
});

describe('applyMotion', () => {
	function page(phoneAsksForLess: boolean) {
		const classes = new Set<string>();
		let onChange: (() => void) | undefined;
		const query = {
			matches: phoneAsksForLess,
			addEventListener: (_: string, fn: () => void) => (onChange = fn)
		};
		vi.stubGlobal('document', {
			documentElement: {
				classList: {
					toggle: (name: string, on: boolean) =>
						void (on ? classes.add(name) : classes.delete(name))
				}
			}
		});
		vi.stubGlobal('window', { matchMedia: () => query });
		return { classes, phone: (v: boolean) => ((query.matches = v), onChange?.()) };
	}

	it('puts calm on the page, and takes it off again', async () => {
		const p = page(false);
		const applyMotion = await fresh();
		applyMotion('reduced');
		expect(p.classes.has('calm')).toBe(true);
		applyMotion('full');
		expect(p.classes.has('calm')).toBe(false);
	});

	it('follows the phone while it is left alone, also when the phone changes its mind', async () => {
		const p = page(true);
		const applyMotion = await fresh();
		applyMotion(undefined);
		expect(p.classes.has('calm')).toBe(true);
		p.phone(false);
		expect(p.classes.has('calm')).toBe(false);
	});

	it('does nothing where there is no page', async () => {
		vi.stubGlobal('document', undefined);
		const applyMotion = await fresh();
		expect(() => applyMotion('reduced')).not.toThrow();
	});
});

describe('the styles that calm things down', () => {
	function svelteFiles(dir: URL): URL[] {
		return readdirSync(dir).flatMap((name) => {
			const url = new URL(name + (statSync(new URL(name, dir)).isDirectory() ? '/' : ''), dir);
			return name.endsWith('.svelte') ? [url] : url.pathname.endsWith('/') ? svelteFiles(url) : [];
		});
	}

	it('are written under html.calm, so the switch in Settings reaches them, not under the phone’s own media query', () => {
		for (const file of svelteFiles(new URL('../', import.meta.url))) {
			expect(readFileSync(file, 'utf8'), file.pathname).not.toContain('prefers-reduced-motion');
		}
	});

	it('are set before the first paint, from the saved setting or the phone', () => {
		const html = readFileSync(new URL('../app.html', import.meta.url), 'utf8');
		expect(html).toContain("classList.add('calm')");
		expect(html).toContain('prefers-reduced-motion: reduce');
		expect(html).toContain("m === 'reduced'");
		expect(html).toContain("m !== 'full'");
	});
});
