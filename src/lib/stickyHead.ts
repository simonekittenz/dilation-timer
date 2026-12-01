/**
 * For a page header that stays at the top while the page scrolls (class `sticky-head` in app.css): adds the class
 * `stuck` once the page has scrolled a little, so the header only gets its soft background when there is
 * something scrolling under it.
 */
export function stickyHead(node: HTMLElement) {
	const update = () => node.classList.toggle('stuck', window.scrollY > 6);
	update();
	window.addEventListener('scroll', update, { passive: true });
	return { destroy: () => window.removeEventListener('scroll', update) };
}
