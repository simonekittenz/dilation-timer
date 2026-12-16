import type { NoteElement, NoteSource } from './notes';

/**
 * Pointing at things inside the app (which runs in an iframe on the same address, so the viewer can reach
 * into it): which element is under the mouse, a selector that finds it again, and where it is written.
 */

/** Classes Svelte makes up from the file, which change whenever the file does. */
const MADE_UP_CLASS = /^svelte-/;
const HIGHLIGHT_ID = 'flow-notes-highlight';

function describePart(el: Element): string {
	const classes = [...el.classList]
		.filter((name) => !MADE_UP_CLASS.test(name))
		.slice(0, 2)
		.map((name) => `.${CSS.escape(name)}`);
	return el.tagName.toLowerCase() + classes.join('');
}

/** The part with `:nth-of-type`, for when its parent has several of the same kind. */
function withPosition(el: Element, part: string): string {
	const sameKind = [...(el.parentElement?.children ?? [])].filter((c) => c.tagName === el.tagName);
	return sameKind.length > 1 ? `${part}:nth-of-type(${sameKind.indexOf(el) + 1})` : part;
}

const findsOnly = (doc: Document, selector: string, el: Element) => {
	const all = doc.querySelectorAll(selector);
	return all.length === 1 && all[0] === el;
};

/** The exact path by position from the top: long, but it always finds just this element. */
function pathByPosition(el: Element): string {
	const parts: string[] = [];
	for (let node: Element | null = el; node && node.tagName !== 'BODY'; node = node.parentElement) {
		const index = [...(node.parentElement?.children ?? [])].indexOf(node) + 1;
		parts.unshift(`${node.tagName.toLowerCase()}:nth-child(${index})`);
	}
	return `body > ${parts.join(' > ')}`;
}

/** The shortest selector, going up only as far as it takes, that finds this element and no other. */
export function selectorFor(el: Element): string {
	const doc = el.ownerDocument;
	if (el.id && findsOnly(doc, `#${CSS.escape(el.id)}`, el)) return `#${CSS.escape(el.id)}`;
	const path: string[] = [];
	for (let node: Element | null = el; node && node.tagName !== 'BODY'; node = node.parentElement) {
		const part = describePart(node);
		path.unshift(part);
		if (findsOnly(doc, path.join(' > '), el)) return path.join(' > ');
		path[0] = withPosition(node, part);
		if (findsOnly(doc, path.join(' > '), el)) return path.join(' > ');
	}
	return pathByPosition(el);
}

const squash = (text: string | null | undefined, max: number) =>
	(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function describeElement(el: Element): NoteElement {
	const text = squash(el.textContent, 80);
	const label = squash(
		el.getAttribute('aria-label') ?? el.getAttribute('title') ?? el.getAttribute('alt'),
		80
	);
	return {
		selector: selectorFor(el),
		tag: el.tagName.toLowerCase(),
		text,
		label: label === text ? '' : label
	};
}

interface WithMeta {
	__svelte_meta?: { loc?: { file?: string; line?: number } };
}

/** The Svelte file and line the element (or the nearest thing around it) is written at, in development. */
export function sourceOf(el: Element): NoteSource | null {
	for (let node: Element | null = el; node; node = node.parentElement) {
		const loc = (node as Element & WithMeta).__svelte_meta?.loc;
		if (loc?.file && loc.line) return { file: loc.file, line: loc.line };
	}
	return null;
}

function outline(doc: Document, colour: string): HTMLElement {
	let box = doc.getElementById(HIGHLIGHT_ID);
	if (!box) {
		box = doc.createElement('div');
		box.id = HIGHLIGHT_ID;
		box.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;border-radius:6px;display:none;`;
		doc.body.append(box);
	}
	box.style.outline = `3px solid ${colour}`;
	box.style.background = `${colour}22`;
	return box;
}

/** Draws a box round an element, or takes the box away (with `null`). */
export function highlight(doc: Document, el: Element | null, colour = '#ff4f9a') {
	const box = outline(doc, colour);
	if (!el) {
		box.style.display = 'none';
		return;
	}
	const r = el.getBoundingClientRect();
	Object.assign(box.style, {
		display: 'block',
		left: `${r.left}px`,
		top: `${r.top}px`,
		width: `${r.width}px`,
		height: `${r.height}px`
	});
}

/** What a pointer does is stopped from reaching the app while pointing, so nothing gets tapped by accident. */
const SWALLOWED = [
	'pointerdown',
	'pointerup',
	'mousedown',
	'mouseup',
	'touchstart',
	'touchend',
	'click'
];

/**
 * Pointing mode: the element under the mouse is outlined, and a click picks it instead of pressing it.
 * Returns the way out.
 */
export function startPointing(doc: Document, onPick: (el: Element) => void): () => void {
	let under: Element | null = null;
	const move = (e: MouseEvent) => {
		const el = doc.elementFromPoint(e.clientX, e.clientY);
		under = el && el !== doc.body && el !== doc.documentElement ? el : null;
		highlight(doc, under);
	};
	const stop = (e: Event) => {
		e.preventDefault();
		e.stopPropagation();
		if (e.type === 'click' && under) onPick(under);
	};
	doc.addEventListener('mousemove', move, true);
	for (const type of SWALLOWED) doc.addEventListener(type, stop, { capture: true, passive: false });
	return () => {
		doc.removeEventListener('mousemove', move, true);
		for (const type of SWALLOWED) doc.removeEventListener(type, stop, true);
		highlight(doc, null);
	};
}
