import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NO_ZOOM_VIEWPORT, lockPageZoom } from './noZoom';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

function fakeDocument() {
	const listeners = new Map<string, Set<(e: Event) => void>>();
	let content = 'width=device-width, initial-scale=1, viewport-fit=cover';
	const meta = {
		getAttribute: () => content,
		setAttribute: (_: string, value: string) => (content = value)
	};
	const doc = {
		querySelector: () => meta,
		addEventListener: (type: string, fn: (e: Event) => void) => {
			if (!listeners.has(type)) listeners.set(type, new Set());
			listeners.get(type)!.add(fn);
		},
		removeEventListener: (type: string, fn: (e: Event) => void) => listeners.get(type)?.delete(fn)
	} as unknown as Document;
	const fire = (type: string) => {
		let prevented = false;
		const event = { preventDefault: () => (prevented = true) } as unknown as Event;
		listeners.get(type)?.forEach((fn) => fn(event));
		return prevented;
	};
	return { doc, fire, content: () => content };
}

describe('the page never zooms in the apps', () => {
	it('says in the viewport that it cannot be scaled, and puts it back afterwards', () => {
		const d = fakeDocument();
		const original = d.content();
		const undo = lockPageZoom(d.doc);
		expect(d.content()).toBe(NO_ZOOM_VIEWPORT);
		expect(NO_ZOOM_VIEWPORT).toContain('maximum-scale=1');
		expect(NO_ZOOM_VIEWPORT).toContain('user-scalable=no');
		expect(NO_ZOOM_VIEWPORT).toContain('viewport-fit=cover'); // the notch handling must survive
		undo();
		expect(d.content()).toBe(original);
	});

	it("cancels the iPhone's pinch gesture, and stops once undone", () => {
		const d = fakeDocument();
		const undo = lockPageZoom(d.doc);
		for (const type of ['gesturestart', 'gesturechange', 'gestureend'])
			expect(d.fire(type)).toBe(true);
		undo();
		expect(d.fire('gesturestart')).toBe(false);
	});
});

describe('the page styles that keep a phone from zooming or selecting text', () => {
	const css = read('src/routes/app/app.css');
	const shared = read('src/app.css');

	it('never lets a text box be smaller than 16px on a touch screen (what makes an iPhone zoom in)', () => {
		expect(css).toMatch(/@media \(pointer: coarse\) \{[^}]*font-size: 16px !important/s);
	});

	it('does not select text or show the callout when a finger is held on the page, but lets text boxes and code be selected', () => {
		expect(css).toMatch(
			/\.app-frame \{[^}]*-webkit-user-select: none;[^}]*user-select: none;[^}]*-webkit-touch-callout: none/s
		);
		expect(css).toMatch(
			/\.app-frame input,\s*\.app-frame textarea,\s*\.app-frame select,\s*\.app-frame code,[^{]*\{[^}]*user-select: text/s
		);
	});

	it('keeps the double tap fix, and does not let a turned phone make the text bigger', () => {
		expect(css).toContain('touch-action: manipulation');
		expect(shared).toContain('-webkit-text-size-adjust: 100%');
	});

	it('locks the zoom in the apps and the installed web app, not in a browser tab', () => {
		const layout = read('src/routes/app/+layout.svelte');
		expect(layout).toContain('lockPageZoom');
		expect(layout).toContain('isNative() || isStandalonePwa()');
	});
});
