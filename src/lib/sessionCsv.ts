import { checkinOf, type CheckinField, type Range } from './checkin';
import { addDays, toDateString, toTimeString } from './dates';
import type { LogEntry, Settings } from './types';

type Cell = string | number | undefined;

function cell(value: Cell): string {
	if (value === undefined) return '';
	if (typeof value === 'number') return String(value);
	// Quoting protects delimiters, but spreadsheets still interpret leading formula characters.
	const text = /^\s*[=+@-]/.test(value) ? `'${value}` : value;
	return `"${text.replaceAll('"', '""')}"`;
}

function timestamp(ms: number) {
	const date = new Date(ms);
	return `${toDateString(date)} ${toTimeString(date)}:${String(date.getSeconds()).padStart(2, '0')}`;
}

function heading(field: CheckinField) {
	if (field.kind === 'measure') return `${field.label} (${field.unit ?? 'in'})`;
	if (field.kind === 'scale') return `${field.label} (0–${field.max ?? 10})`;
	return field.label;
}

// Include older answers even if a question has since been turned off or deleted.
function answerColumns(settings: Settings, sessions: LogEntry[]) {
	const ids = new Set(sessions.flatMap((e) => Object.keys(e.checkin?.answers ?? {})));
	const columns = new Map<string, string>();
	for (const field of checkinOf(settings).fields) {
		if (ids.delete(field.id)) columns.set(field.id, heading(field));
	}
	for (const id of ids) columns.set(id, `Former question: ${id}`);
	return columns;
}

/** One row per completed session, including sessions with no check-in. */
export function sessionCsv(
	settings: Settings,
	log: readonly LogEntry[],
	today: string,
	range: Range
): string | null {
	const from = range === null ? '' : addDays(today, 1 - range);
	const sessions = log
		.filter((e) => !e.skipped && e.date >= from && e.date <= today)
		.sort((a, b) => a.startedAt - b.startedAt);
	if (!sessions.length) return null;

	const columns = answerColumns(settings, sessions);
	const header = [
		'Session date',
		'Session',
		'Started',
		'Finished',
		'Added manually',
		'Total hold (s)',
		'Ready after (s)'
	];
	const count = sessions.reduce((n, e) => Math.max(n, e.steps.length), 0);
	for (let i = 1; i <= count; i++) {
		header.push(`Dilator ${i}`, `Planned ${i} (min)`, `Held ${i} (s)`);
		if (i > 1) header.push(`Swap to ${i} (s)`);
	}
	const rows = [[...header, ...columns.values()].map(cell).join(',')];
	for (const e of sessions) {
		const row: Cell[] = [
			e.date,
			e.custom ? 'custom' : (e.slot ?? 'extra'),
			timestamp(e.startedAt),
			timestamp(e.finishedAt),
			e.added ? 'Yes' : 'No',
			e.steps.reduce((sum, step) => sum + step.actualSeconds, 0),
			e.steps[0]?.readySeconds
		];
		for (const [i, step] of e.steps.entries()) {
			row.push(step.label, step.plannedMinutes, step.actualSeconds);
			if (i > 0) row.push(step.switchSeconds);
		}
		while (row.length < header.length) row.push(undefined);
		for (const id of columns.keys()) row.push(e.checkin?.answers[id]);
		rows.push(row.map(cell).join(','));
	}
	// UTF-8 marker keeps accents and emoji readable when opened directly in Excel.
	return `\uFEFF${rows.join('\r\n')}\r\n`;
}
