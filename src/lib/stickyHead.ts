/**
 * For a page header that stays at the top while the page scrolls (class `sticky-head` in app.css): adds the class
 * `stuck` once the page has scrolled a little, so the header only gets its soft background when there is
 * something scrolling under it.
 */
/** Used as an attachment: `{@attach stickyHead}`. Returns what takes it away again. */
export function stickyHead(node: HTMLElement) {
	const update = () => node.classList.toggle('stuck', window.scrollY > 6);
	update();
	window.addEventListener('scroll', update, { passive: true });
	return () => window.removeEventListener('scroll', update);
}
