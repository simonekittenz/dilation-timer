import {
	checkinOf,
	describeAnswer,
	notesFor,
	seriesFor,
	topLevel,
	type CheckinField,
	type Point,
	type Range
} from './checkin';
import { addDays, dayNumber, formatShortDate } from './dates';
import type { LogEntry, Settings } from './types';

const esc = (text: string) =>
	text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\n/g, '<br>');

const W = 560;
const H = 160;
const PAD = { left: 74, right: 14, top: 12, bottom: 24 };

/** A small chart as plain SVG, so the summary file needs nothing else to open. Scales run 0..max, choices sit on their own rows. */
export function chartSvg(field: CheckinField, points: Point[], from: string, to: string): string {
	const top = topLevel(
		field,
		points.map((p) => p.value)
	);
	const span = Math.max(1, dayNumber(from, to) - 1);
	const x = (date: string) =>
		PAD.left + ((dayNumber(from, date) - 1) / span) * (W - PAD.left - PAD.right);
	const y = (value: number) => PAD.top + (1 - value / top) * (H - PAD.top - PAD.bottom);
	const rows =
		field.kind === 'choice'
			? (field.choices ?? []).map((label, i) => ({ label, at: i }))
			: [0, Math.round(top / 2), top].map((n) => ({ label: String(n), at: n }));
	const grid = rows
		.map(
			(r) =>
				`<line x1="${PAD.left}" x2="${W - PAD.right}" y1="${y(r.at).toFixed(1)}" y2="${y(r.at).toFixed(1)}" stroke="#f3c6dc"/>` +
				`<text x="${PAD.left - 8}" y="${(y(r.at) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#7a4a63">${esc(r.label.slice(0, 11))}</text>`
		)
		.join('');
	const dots = points
		.map(
			(p) =>
				`<circle cx="${x(p.date).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="4" fill="#ff5fa2"/>`
		)
		.join('');
	const line =
		field.kind !== 'choice' && points.length > 1
			? `<polyline fill="none" stroke="#ff9ccb" stroke-width="2" points="${points.map((p) => `${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')}"/>`
			: '';
	const ends =
		`<text x="${PAD.left}" y="${H - 6}" font-size="11" fill="#7a4a63">${esc(formatShortDate(from))}</text>` +
		`<text x="${W - PAD.right}" y="${H - 6}" text-anchor="end" font-size="11" fill="#7a4a63">${esc(formatShortDate(to))}</text>`;
	return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(field.label)}" width="100%">${grid}${line}${dots}${ends}</svg>`;
}

const rangeLabel = (range: Range) =>
	range === null ? 'Everything so far' : `The last ${range} days`;

function firstDay(log: readonly LogEntry[], today: string, range: Range): string {
	if (range !== null) return addDays(today, -range + 1);
	return log.filter((e) => !e.skipped).reduce((a, e) => (e.date < a ? e.date : a), today);
}

function fieldBlock(
	field: CheckinField,
	log: readonly LogEntry[],
	today: string,
	range: Range,
	from: string
) {
	if (field.kind === 'note') {
		const notes = notesFor(log, field, today, range);
		const items = notes
			.map((n) => `<li><strong>${esc(formatShortDate(n.date, true))}</strong> ${esc(n.text)}</li>`)
			.join('');
		return `<section><h2>${esc(field.label)}</h2>${items ? `<ul class="notes">${items}</ul>` : '<p class="none">Nothing written in this time.</p>'}</section>`;
	}
	const points = seriesFor(log, field, today, range);
	if (!points.length) {
		return `<section><h2>${esc(field.label)}</h2><p class="none">Not filled in during this time.</p></section>`;
	}
	const values = points.map((p) => p.value);
	const days = `${points.length} day${points.length === 1 ? '' : 's'}`;
	const facts =
		field.kind === 'scale'
			? `Lowest ${Math.min(...values)}, highest ${Math.max(...values)} (out of ${field.max ?? 10}), across ${days}.`
			: field.kind === 'measure'
				? `Smallest ${esc(describeAnswer(field, Math.min(...values)))}, largest ${esc(describeAnswer(field, Math.max(...values)))}, across ${days}.`
				: `${days} noted. Most often: ${esc(mostOften(field, log, today, range))}.`;
	return `<section><h2>${esc(field.label)}</h2><p class="facts">${facts}</p>${chartSvg(field, points, from, today)}</section>`;
}

function mostOften(
	field: CheckinField,
	log: readonly LogEntry[],
	today: string,
	range: Range
): string {
	const from = range === null ? '' : addDays(today, -range + 1);
	const counts = new Map<string, number>();
	for (const e of log) {
		const v = e.checkin?.answers[field.id];
		if (!e.skipped && e.date >= from && e.date <= today && typeof v === 'string')
			counts.set(v, (counts.get(v) ?? 0) + 1);
	}
	return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

/** Every filled-in check-in in the range, one row each, oldest first. */
function table(fields: CheckinField[], log: readonly LogEntry[], from: string, today: string) {
	const rows = log
		.filter((e) => !e.skipped && e.checkin && e.date >= from && e.date <= today)
		.sort((a, b) => a.startedAt - b.startedAt);
	if (!rows.length) return '';
	const head = fields.map((f) => `<th>${esc(f.label)}</th>`).join('');
	const body = rows
		.map((e) => {
			const cells = fields.map((f) => {
				const value = e.checkin?.answers[f.id];
				return `<td>${value === undefined ? '' : esc(describeAnswer(f, value))}</td>`;
			});
			return `<tr><td>${esc(formatShortDate(e.date, true))}</td>${cells.join('')}</tr>`;
		})
		.join('');
	return `<section><h2>Every check-in</h2><table><thead><tr><th>Date</th>${head}</tr></thead><tbody>${body}</tbody></table></section>`;
}

/**
 * A page to save, print or send: the check-in answers over time as charts, the notes, and a table. It is made on the phone
 * and goes only where the person puts it. Self-monitoring, not a diagnosis, and it says so.
 */
export function buildSummaryHtml(
	settings: Settings,
	log: readonly LogEntry[],
	today: string,
	range: Range
): string {
	const fields = checkinOf(settings).fields.filter((f) => f.on);
	const from = firstDay(log, today, range);
	const sessions = log.filter((e) => !e.skipped && e.date >= from && e.date <= today).length;
	const checked = log.filter(
		(e) => !e.skipped && e.checkin && e.date >= from && e.date <= today
	).length;
	const blocks = fields.map((f) => fieldBlock(f, log, today, range, from)).join('');
	return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dilation check-in summary</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;color:#4a2539;max-width:46rem;margin:0 auto;padding:1.5rem}
h1{color:#d6317f;margin:0 0 .2rem}h2{color:#d6317f;font-size:1.15rem;margin:0 0 .3rem}
section{break-inside:avoid;margin:1.4rem 0}.sub,.none,.facts,.disclaimer{color:#7a4a63;margin:.2rem 0}
.notes{padding-left:1.1rem}.notes li{margin:.3rem 0}
table{border-collapse:collapse;width:100%;font-size:.9rem}th,td{border:1px solid #f3c6dc;padding:.3rem .5rem;text-align:left;vertical-align:top}
th{background:#fff0f6}.disclaimer{border-top:2px solid #f3c6dc;padding-top:.8rem;margin-top:2rem;font-size:.9rem}
</style></head><body>
<h1>Dilation check-in summary</h1>
<p class="sub">${esc(rangeLabel(range))}: ${esc(formatShortDate(from, true))} to ${esc(formatShortDate(today, true))}</p>
<p class="sub">${sessions} session${sessions === 1 ? '' : 's'} logged, ${checked} with a check-in.</p>
${blocks || '<p class="none">No check-in questions are switched on.</p>'}
${table(fields, log, from, today)}
<p class="disclaimer">Made with Dilation timer from the person's own notes, for looking back and for talking with their care team. It is for self-monitoring, not a medical diagnosis or advice.</p>
</body></html>
`;
}
