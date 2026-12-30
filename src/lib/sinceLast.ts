import type { LogEntry } from './types';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** When the last finished session ended, or null when there has not been one (skipped sessions do not count). */
export function lastSessionEnd(log: readonly LogEntry[]): number | null {
	let last: number | null = null;
	for (const entry of log) {
		if (entry.skipped || !(entry.finishedAt > 0)) continue;
		if (last === null || entry.finishedAt > last) last = entry.finishedAt;
	}
	return last;
}

export function backAfterBreak(log: readonly LogEntry[], startedAt: number): boolean {
	const last = lastSessionEnd(log);
	return last !== null && startedAt - last >= 7 * DAY;
}

/** "just now", "12 min ago", "3 h 20 min ago", "1 day 4 h ago", "9 days ago". */
export function describeAgo(ms: number): string {
	if (ms < MINUTE) return 'just now';
	if (ms < HOUR) return `${Math.floor(ms / MINUTE)} min ago`;
	if (ms < DAY) {
		const hours = Math.floor(ms / HOUR);
		const minutes = Math.floor((ms % HOUR) / MINUTE);
		return minutes === 0 ? `${hours} h ago` : `${hours} h ${minutes} min ago`;
	}
	const days = Math.floor(ms / DAY);
	const hours = Math.floor((ms % DAY) / HOUR);
	const dayWord = `${days} day${days === 1 ? '' : 's'}`;
	return days < 7 && hours > 0 ? `${dayWord} ${hours} h ago` : `${dayWord} ago`;
}

/** Keep the start button quiet for two hours after finishing a session. */
export const RECENT_MS = 2 * HOUR;

/** How long it has been since the last session, in words, and whether that was only a short while ago. Null before the first. */
export function sinceLastSession(
	log: readonly LogEntry[],
	now: number
): { ago: string; recent: boolean } | null {
	const last = lastSessionEnd(log);
	if (last === null) return null;
	const ms = Math.max(0, now - last);
	return { ago: describeAgo(ms), recent: ms < RECENT_MS };
}
