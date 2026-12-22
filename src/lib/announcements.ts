import { toDateString } from './dates';
import { nativePlatform } from './platform';
import { STORAGE_KEYS } from './storageKeys';
import { getJson } from './update';

type Platform = ReturnType<typeof nativePlatform>;
export interface Announcement {
	id: string;
	kind: 'announcement' | 'release';
	title: string;
	body: string;
	date: string;
	until?: string;
	platform?: Platform;
	urgent: boolean;
	prompt: boolean;
	url?: string;
}

const validDate = (s: unknown): s is string =>
	typeof s === 'string' &&
	/^\d{4}-\d\d-\d\d$/.test(s) &&
	Number.isFinite(Date.parse(s)) &&
	new Date(s).toISOString().startsWith(s);

function validLink(url: unknown) {
	if (typeof url !== 'string' || !url.startsWith('https://')) return false;
	try {
		const link = new URL(url);
		return !link.username && !link.password;
	} catch {
		return false;
	}
}

function text(value: unknown, limit: number) {
	return typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
}

function validOptions({ date, until, platform, url, urgent, prompt }: Announcement) {
	return (
		validDate(date) &&
		(until === undefined || (validDate(until) && until >= date)) &&
		(platform === undefined || ['web', 'android', 'ios'].includes(platform)) &&
		typeof urgent === 'boolean' &&
		typeof prompt === 'boolean' &&
		(url === undefined || validLink(url))
	);
}

/** Reject a broken publish as a whole. Only an explicit empty list clears the offline copy. */
export function parseNews(raw: unknown): Announcement[] | null {
	if (!Array.isArray(raw) || raw.length > 100) return null;
	const ids = new Set<string>();
	const items: Announcement[] = [];
	for (const item of raw) {
		if (!item || typeof item !== 'object') return null;
		const {
			id,
			kind,
			title,
			body,
			date,
			until,
			platform,
			url,
			urgent = false,
			prompt = false
		} = item;
		const post = { id, kind, title, body, date, until, platform, url, urgent, prompt };
		if (
			typeof id !== 'string' ||
			!/^[a-z0-9-]{1,80}$/.test(id) ||
			ids.has(id) ||
			!['announcement', 'release'].includes(kind) ||
			!text(title, 100) ||
			!text(body, 3000) ||
			!validOptions(post)
		)
			return null;
		ids.add(id);
		items.push(post);
	}
	return items;
}

/** Publication dates are local calendar days. Today's notices are prioritised separately from the archive. */
export function visibleNews(items: Announcement[], now: number, platform = nativePlatform()) {
	const day = toDateString(new Date(now));
	return items
		.filter(
			(a) =>
				(!a.platform || a.platform === platform) && a.date <= day && (!a.until || day <= a.until)
		)
		.sort((a, b) => b.date.localeCompare(a.date));
}

function read(key: string): unknown {
	try {
		return JSON.parse(localStorage.getItem(key) ?? 'null');
	} catch {
		return null;
	}
}
function save(key: string, data: unknown) {
	try {
		localStorage.setItem(key, JSON.stringify(data));
	} catch {
		/* Still usable in memory. */
	}
}
export const cachedNews = () => parseNews(read(STORAGE_KEYS.news)) ?? [];
export function readSeen(): string[] {
	const ids = read(STORAGE_KEYS.seenNews);
	return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
}
export function markSeen(seen: string[], ids: string[]) {
	const next = [...new Set([...seen, ...ids])];
	save(STORAGE_KEYS.seenNews, next);
	return next;
}

// The flow map uses local samples, independent of what has been published.
let preview: Announcement[] | undefined;
export function previewNews(items?: Announcement[]) {
	preview = items;
}

const path = '/site/announcements.json';
export async function loadNews(request = fetch): Promise<Announcement[] | null> {
	if (import.meta.env.DEV && preview) return preview;
	const url = import.meta.env.DEV ? path : `https://dilation.site${path}`;
	const items = parseNews(await getJson(url, request, 8000));
	if (items) save(STORAGE_KEYS.news, items);
	return items;
}
