/**
 * In the apps (and the installed web app) the page must never zoom: it is laid out for the screen, and a zoomed page
 * (a pinch, or an accidental second finger while holding a button) is hard to get out of, with no browser bar to
 * reset it. In a normal browser tab zoom is left alone, because people who need it should have it.
 *
 * Three safety nets, because phones differ: the viewport says it cannot be scaled, iPhone's own pinch gesture is
 * cancelled, and (in app.css) text boxes are never smaller than 16px, which is what makes an iPhone zoom in when you
 * tap one. A double tap is already covered by `touch-action: manipulation`.
 */
export const NO_ZOOM_VIEWPORT =
	'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';

export function lockPageZoom(doc: Document = document): () => void {
	const meta = doc.querySelector('meta[name="viewport"]');
	const before = meta?.getAttribute('content') ?? null;
	meta?.setAttribute('content', NO_ZOOM_VIEWPORT);

	// iPhone sends these for a pinch, whatever the viewport says
	const stop = (e: Event) => e.preventDefault();
	const events = ['gesturestart', 'gesturechange', 'gestureend'];
	for (const type of events) doc.addEventListener(type, stop, { passive: false });

	return () => {
		for (const type of events) doc.removeEventListener(type, stop);
		if (before !== null) meta?.setAttribute('content', before);
	};
}
