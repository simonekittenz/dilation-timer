import { STORAGE_KEYS } from './storageKeys';

export const OLD_SITE = 'https://dilation-timer.vercel.app';
export const NEW_SITE = 'https://dilation.site';
export const isLegacy = () => location.origin === OLD_SITE;

/** Decide before mounting the timer. A server redirect cannot tell whether this browser has a history. */
export function legacyTarget(): string | null {
	if (!isLegacy()) return null;
	const path = location.pathname.replace(/\/+$/, '') || '/';
	try {
		const raw = localStorage.getItem(STORAGE_KEYS.store);
		if (raw === null)
			return path === '/move'
				? NEW_SITE + '/app'
				: NEW_SITE + path + location.search + location.hash;
		if (Array.isArray(JSON.parse(raw)?.active?.steps)) return path === '/app' ? null : '/app';
	} catch {
		// A broken or inaccessible save deserves a recovery page, not a redirect away from it.
	}
	return path === '/move' ? null : '/move';
}
