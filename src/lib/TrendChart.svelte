<script lang="ts">
	import { topLevel, type CheckinField, type Point } from '#lib/checkin.ts';
	import { dayNumber, formatShortDate } from '#lib/dates.ts';

	/** How one check-in question went over time: dots joined by a line on a scale or a measure, or on a row of their own for each choice. */
	let {
		field,
		points,
		from,
		to
	}: { field: CheckinField; points: Point[]; from: string; to: string } = $props();

	const W = 320;
	const H = 150;
	const PAD = { left: 66, right: 12, top: 12, bottom: 24 };

	const measure = $derived(field.kind === 'measure');
	const unit = $derived(field.unit ?? 'in');
	const top = $derived(
		topLevel(
			field,
			points.map((p) => p.value)
		)
	);
	const span = $derived(Math.max(1, dayNumber(from, to) - 1));
	const x = (date: string) =>
		PAD.left + ((dayNumber(from, date) - 1) / span) * (W - PAD.left - PAD.right);
	const y = (value: number) => PAD.top + (1 - value / top) * (H - PAD.top - PAD.bottom);
	const short = (text: string) => (text.length > 10 ? `${text.slice(0, 9)}…` : text);

	const rows = $derived(
		field.kind === 'choice'
			? (field.choices ?? []).map((label, at) => ({ label: short(label), at }))
			: [0, measure ? top / 2 : Math.round(top / 2), top].map((n) => ({
					label: measure && n === top ? `${n} ${unit}` : String(n),
					at: n
				}))
	);
	const path = $derived(
		field.kind !== 'choice' && points.length > 1
			? points.map((p) => `${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
			: ''
	);
	const days = $derived(dayNumber(from, to));
	const summary = $derived(
		`${field.label}${measure ? ` (${unit})` : ''} over the last ${days} day${days === 1 ? '' : 's'}, ${points.length} day${points.length === 1 ? '' : 's'} noted`
	);
</script>

<svg class="trend-chart" viewBox="0 0 {W} {H}" role="img" aria-label={summary}>
	{#each rows as r (r.at)}
		<line class="grid" x1={PAD.left} x2={W - PAD.right} y1={y(r.at)} y2={y(r.at)} />
		<text class="tick" x={PAD.left - 8} y={y(r.at) + 4} text-anchor="end">{r.label}</text>
	{/each}
	{#if path}<polyline class="line" points={path} />{/if}
	{#each points as p (p.date)}
		<circle class="dot" cx={x(p.date)} cy={y(p.value)} r="4" />
	{/each}
	<text class="tick" x={PAD.left} y={H - 6}>{formatShortDate(from)}</text>
	<text class="tick" x={W - PAD.right} y={H - 6} text-anchor="end">{formatShortDate(to)}</text>
</svg>

<style>
	.trend-chart {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
	}
	.grid {
		stroke: var(--line);
		stroke-width: 1;
	}
	.line {
		fill: none;
		stroke: var(--accent);
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.dot {
		fill: var(--accent-strong);
	}
	.tick {
		fill: var(--muted);
		font-size: 11px;
	}
</style>
