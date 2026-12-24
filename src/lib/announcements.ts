import { toDateString } from './dates';
import { nativePlatform } from './platform';
import { STORAGE_KEYS } from './storageKeys';
import { getJson } from './update';
import { PLAY_TEST_URL } from './welcome';

type Platform = ReturnType<typeof nativePlatform>;
export interface Announcement {
	id: string;
	kind: 'announcement' | 'release';
	title: string;
	body: string;
	date: string;
	until?: string;
	platform?: Platform;
	channel?: 'apk' | 'play';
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

function validOptions({ date, until, platform, channel, url, urgent, prompt }: Announcement) {
	return (
		validDate(date) &&
		(until === undefined || (validDate(until) && until >= date)) &&
		(platform === undefined || ['web', 'android', 'ios'].includes(platform)) &&
		(channel === undefined ||
			(platform === 'android' && (channel === 'apk' || channel === 'play'))) &&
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
			channel,
			url,
			urgent = false,
			prompt = false
		} = item;
		const post = { id, kind, title, body, date, until, platform, channel, url, urgent, prompt };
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
	const channel = import.meta.env.VITE_PLAY === '1' ? 'play' : 'apk';
	return items
		.filter((item) => {
			if (platform !== 'android') return true;
			// Existing installs may still have the original invitation cached without a channel.
			if (channel === 'play' && item.url === PLAY_TEST_URL) return false;
			return !item.channel || item.channel === channel;
		})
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

const host = import.meta.env.DEV ? '' : 'https://dilation.site';
const clip = (line: string) => (line.length > 90 ? line.slice(0, 88).trimEnd() + '…' : line);

/** The release notes the website publishes, as short notices: what changed, with a link to the details. */
export function releaseNews(raw: unknown): Announcement[] | null {
	if (!Array.isArray(raw)) return null;
	const items: Announcement[] = [];
	for (const entry of raw.slice(0, 20)) {
		const { version, date, items: changes } = entry ?? {};
		if (!/^\d+\.\d+$/.test(version) || !validDate(date) || !Array.isArray(changes)) return null;
		const lines = changes.map((c) => (typeof c?.title === 'string' ? c.title : clip(`${c?.text}`)));
		items.push({
			id: `release-${version.replace('.', '-')}`,
			kind: 'release',
			title: `Version ${version}`,
			body: lines.map((line) => `• ${line}`).join('\n'),
			date,
			url: `https://dilation.site/whats-new#v${version.replace('.', '-')}`,
			urgent: false,
			prompt: false
		});
	}
	return parseNews(items);
}

export async function loadNews(request = fetch): Promise<Announcement[] | null> {
	if (import.meta.env.DEV && preview) return preview;
	const [feed, releases] = await Promise.all(
		['announcements', 'releases'].map((name) => getJson(`${host}/site/${name}.json`, request, 8000))
	);
	const notices = parseNews(feed);
	if (!notices) return null;
	// a failed check of the release notes keeps the ones from last time
	const notes = releaseNews(releases) ?? cachedNews().filter((item) => item.kind === 'release');
	const items = [...notices, ...notes];
	save(STORAGE_KEYS.news, items);
	return items;
}
