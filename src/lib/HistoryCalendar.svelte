<script lang="ts">
	import Mascot from './Mascot.svelte';
	import { formatLongDate } from './dates';
	import type { HistoryMonth } from './historyCalendar';
	import { dayFill, dayLabel, describeSeconds } from './stats';

	let {
		month,
		selected,
		today,
		onselect,
		disabled
	}: {
		month: HistoryMonth;
		selected: string;
		today: string;
		onselect: (date: string) => void;
		disabled: boolean;
	} = $props();

	let start: Touch | null;
	function swipe(event: TouchEvent) {
		const origin = start;
		start = null;
		if (disabled || !origin || event.touches.length || event.changedTouches.length !== 1) return;
		const end = event.changedTouches.item(0);
		if (!end || end.identifier !== origin.identifier) return;
		const dx = end.clientX - origin.clientX;
		const dy = end.clientY - origin.clientY;
		if (Math.abs(dx) < Math.max(48, Math.abs(dy) * 1.5)) return;
		if (event.cancelable) event.preventDefault();
		onselect(dx < 0 ? month.next : month.previous);
	}
</script>

<section
	class="calendar card"
	aria-label="History calendar"
	ontouchstart={({ touches }) => (start = touches.length === 1 ? touches.item(0) : null)}
	ontouchcancel={() => (start = null)}
	ontouchend={swipe}
>
	<span class="peek" aria-hidden="true"><Mascot size={44} presenting /></span>
	<header>
		<button aria-label="Previous month" {disabled} onclick={() => onselect(month.previous)}>
			‹
		</button>
		<h2 aria-live="polite">{month.title}</h2>
		<button aria-label="Next month" {disabled} onclick={() => onselect(month.next)}>›</button>
		<button class="jump" aria-label="Jump to today" {disabled} onclick={() => onselect(today)}>
			Today
		</button>
	</header>
	<div class="days">
		{#each ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as weekday (weekday)}
			<span aria-hidden="true">{weekday}</span>
		{/each}
		{#each month.days as cell, i (cell.date)}
			{const future = $derived(cell.date > today)}
			{const status = $derived(future && cell.planned ? `${cell.planned} planned` : dayLabel(cell))}
			<button
				class={future ? 'future' : cell.kind}
				style:grid-column-start={i === 0 ? month.offset + 1 : undefined}
				style:--fill="{dayFill(cell)}%"
				data-date={cell.date}
				aria-label="{formatLongDate(cell.date)}: {status || 'No sessions'}"
				aria-current={cell.date === today ? 'date' : undefined}
				aria-pressed={selected === cell.date}
				{disabled}
				onclick={() => onselect(cell.date)}
			>
				{Number(cell.date.slice(-2))}
			</button>
		{/each}
	</div>
	<div class="legend">
		<span><i class="done"></i>Done</span>
		<span><i class="partial"></i>Some</span>
		<span><i class="missed"></i>Missed or skipped</span>
		<span><i class="rest"></i>Rest</span>
	</div>
	<footer>
		<span><strong>{month.sessions}</strong> session{month.sessions === 1 ? '' : 's'}</span>
		<span><strong>{describeSeconds(month.seconds)}</strong> dilating</span>
		<span>
			<strong>{month.perfectDays}</strong> day{month.perfectDays === 1 ? '' : 's'} as planned
		</span>
	</footer>
</section>

<style>
	.calendar {
		--lavender: color-mix(in srgb, #b49ad5 65%, var(--surface));
		container-type: inline-size;
		position: relative;
		margin-top: 34px;
		padding: 10px;
		text-align: center;
		touch-action: pan-y pinch-zoom;
		font-size: 0.75rem;
		font-weight: 700;
	}
	@media (prefers-color-scheme: dark) {
		.calendar {
			--lavender: color-mix(in srgb, #b49ad5 40%, var(--surface));
		}
	}
	.peek {
		position: absolute;
		right: 23px;
		top: -38px;
		pointer-events: none;
	}
	header,
	.days,
	footer {
		display: grid;
		align-items: center;
		gap: 5px;
	}
	header {
		grid-template-columns: 36px 1fr 36px auto;
		margin-bottom: 6px;
	}
	h2 {
		font-size: min(1.05rem, 5.6cqw);
		line-height: 1.15;
	}
	button {
		cursor: pointer;
		border: 0;
		padding: 0;
		background: transparent;
		font-weight: 800;
	}
	header button {
		border-radius: 99px;
		border: 2px solid var(--accent-soft);
		font-size: 26px;
		line-height: 1;
		height: 36px;
		color: var(--accent-strong);
	}
	.jump {
		font-size: min(0.82rem, 5cqw);
		padding-inline: 8px;
		color: var(--ink);
		background: var(--bg);
	}
	.days {
		grid-template-columns: repeat(7, 1fr);
		color: var(--muted);
	}
	.days button {
		border-radius: 10px;
		min-height: clamp(32px, 9vw, 40px);
		font-size: min(0.91rem, 6cqw);
		color: var(--ink);
	}
	.days .future {
		color: var(--muted);
		font-weight: 500;
	}
	.done {
		background: var(--lavender);
	}
	.partial {
		background: linear-gradient(
			to top,
			var(--lavender) var(--fill, 50%),
			color-mix(in srgb, var(--lavender) 20%, var(--surface)) 0
		);
	}
	.missed,
	.skipped {
		background: color-mix(in srgb, #f4b27c 35%, var(--surface));
	}
	.rest {
		background: color-mix(in srgb, #92969f 23%, var(--surface));
	}
	[aria-current] {
		box-shadow: inset 0 0 0 2px var(--accent-strong);
	}
	[aria-pressed='true']:not([aria-current]) {
		box-shadow: inset 0 0 0 2px currentColor;
	}
	[aria-pressed='true'] {
		text-decoration: underline 3px;
		text-underline-offset: 2px;
	}
	button:focus-visible {
		outline: 2px dashed var(--ink);
		outline-offset: 2px;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 3px 10px;
		margin: 9px 0;
	}
	i {
		display: inline-block;
		width: 0.85em;
		aspect-ratio: 1;
		margin-right: 4px;
		border-radius: 3px;
	}
	footer {
		grid-template-columns: 1fr 1.2fr 1.3fr;
		align-items: start;
		border-top: 1px solid var(--line);
		padding-top: 7px;
	}
	strong {
		display: block;
		font-size: 0.96rem;
		color: var(--ink);
	}
</style>
