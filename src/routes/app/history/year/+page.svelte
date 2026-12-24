<script lang="ts">
	import { onMount } from 'svelte';
	import Swatch from '#lib/Swatch.svelte';
	import DilatorName from '#lib/DilatorName.svelte';
	import { formatShortDate } from '#lib/dates.ts';
	import Mascot from '#lib/Mascot.svelte';
	import { stickyHead } from '#lib/stickyHead.ts';
	import { describeSeconds } from '#lib/stats.ts';
	import { store } from '#lib/store.svelte.ts';
	import { reviewYear, yearFlavour, yearHint, yearInReview, yearTitle } from '#lib/yearInReview.ts';

	const year = $derived(reviewYear(store.today) ?? Number(store.today.slice(0, 4)));
	const title = $derived(yearTitle(year, store.settings.mascot));
	const review = $derived(yearInReview(store.settings, store.log, year, store.today));
	const month = (m: number) =>
		new Date(year, m, 1).toLocaleDateString(undefined, { month: 'long' });

	const GREETINGS = [
		'You said hello on',
		'Welcome to the family on',
		'Your first time together was',
		'You met on'
	];
	const greeting = (i: number, date: string) => `${GREETINGS[i % GREETINGS.length]} ${date}`;

	onMount(() => store.markHintSeen(yearHint(year)));
</script>

<svelte:head><title>{title} · Dilation timer</title></svelte:head>

<div class="head sticky-head" {@attach stickyHead}>
	<a class="back-btn" href="/app/history" aria-label="Back to History">‹</a>
	<div class="titles">
		<h1>Your {year}</h1>
		<p class="flavour">{yearFlavour(store.settings.mascot)}</p>
	</div>
</div>

{#if !review}
	<p class="card muted" data-testid="no-year">
		Nothing to look back on yet. Once you've finished a session this year, it will show up here ✿
	</p>
{:else}
	<section class="slide" style:--h="#ff6fae" style:--h2="#ffb27a" data-testid="year-hero">
		<Mascot size={84} mood="done" />
		<p class="kicker">In {year} you did</p>
		<p class="giant">{review.sessions}</p>
		<p class="line">session{review.sessions === 1 ? '' : 's'}</p>
		<p class="small">
			{describeSeconds(review.seconds)} with your dilators. That's a lot of looking after yourself ♡
		</p>
	</section>

	<section
		class="slide wallpapered"
		style:--h="#b79cff"
		style:--h2="#ff6fae"
		data-testid="year-days"
	>
		<div class="wallpaper" aria-hidden="true">
			{#each { length: 30 } as _, i (i)}<Mascot
					size={44}
					mood={i % 3 === 0 ? 'done' : 'happy'}
				/>{/each}
		</div>
		<p class="kicker">You showed up on</p>
		<p class="giant">{review.activeDays}</p>
		<p class="line">day{review.activeDays === 1 ? '' : 's'}</p>
		{#if review.plannedDays > 0}
			<p class="small">
				On {review.perfectDays} of {review.plannedDays} days you did every session you had planned.
			</p>
		{/if}
	</section>

	{#if store.settings.streak !== false && review.bestStreak >= 2}
		<section class="slide" style:--h="#ffb27a" style:--h2="#ff6fae" data-testid="year-streak">
			<p class="kicker">Your longest run</p>
			<p class="giant">🏆 {review.bestStreak}</p>
			<p class="line">days in a row with every session done</p>
		</section>
	{/if}

	{#if review.busiestMonth}
		<section class="slide" style:--h="#78c4ff" style:--h2="#b79cff" data-testid="year-month">
			<p class="kicker">Your busiest month</p>
			<p class="giant word">{month(review.busiestMonth.month)}</p>
			<p class="line">{describeSeconds(review.busiestMonth.seconds)} with your dilators</p>
			<div class="bars" aria-hidden="true">
				{#each review.monthSeconds as seconds, m (m)}
					<span
						class={{ peak: m === review.busiestMonth.month }}
						style:height="{Math.max(3, (seconds / review.busiestMonth.seconds) * 100)}%"
					></span>
				{/each}
			</div>
			<div class="months" aria-hidden="true">
				{#each review.monthSeconds as _, m (m)}<span>{month(m).charAt(0)}</span>{/each}
			</div>
		</section>
	{/if}

	{#if review.earliest && review.latest}
		<section class="slide" style:--h="#6fd3b0" style:--h2="#78c4ff" data-testid="year-times">
			<p class="kicker">Your earliest and your latest</p>
			<div class="pair">
				<div>
					<p class="small">🌅 Earliest start</p>
					<p class="giant word">{review.earliest.time}</p>
					<p class="small">{formatShortDate(review.earliest.date)}</p>
				</div>
				<div>
					<p class="small">🌙 Latest finish</p>
					<p class="giant word">{review.latest.time}</p>
					<p class="small">{formatShortDate(review.latest.date)}</p>
				</div>
			</div>
		</section>
	{/if}

	{#each review.steppedUp as d, i (d.label)}
		<section
			class="slide"
			style:--h={i % 2 ? '#ffb27a' : '#ff6fae'}
			style:--h2="#b79cff"
			data-testid="year-stepped-up"
		>
			<p class="kicker">A new dilator</p>
			<p class="giant word"><DilatorName label={d.label} nickname={d.nickname} /></p>
			<p class="line">{greeting(i, formatShortDate(d.date))}</p>
		</section>
	{/each}

	{#if review.topDilators.length > 0}
		<section class="slide" style:--h="#b79cff" style:--h2="#78c4ff" data-testid="year-top">
			<p class="kicker">Your top dilators</p>
			<ol class="top">
				{#each review.topDilators as d, i (d.label)}
					<li>
						<span class="rank">{i + 1}</span>
						<span class="name">
							<Swatch color={d.color ?? '#ff9ccb'} size={14} />
							<DilatorName label={d.label} nickname={d.nickname} />
						</span>
						<span class="small">{describeSeconds(d.seconds)}</span>
					</li>
				{/each}
			</ol>
		</section>
	{/if}

	{#if review.swaps}
		<section class="slide" style:--h="#6fd3b0" style:--h2="#ffb27a" data-testid="year-swaps">
			<p class="kicker">Your swaps got quicker</p>
			<p class="giant word">
				{describeSeconds(review.swaps.first)} → {describeSeconds(review.swaps.last)}
			</p>
			<p class="line">Practice makes soft ✿</p>
		</section>
	{/if}

	<section
		class="slide goodbye"
		style:--h="#ff6fae"
		style:--h2="#b79cff"
		data-testid="year-goodbye"
	>
		<span class="twinkle t1" aria-hidden="true">✦</span>
		<span class="twinkle t2" aria-hidden="true">✿</span>
		<span class="twinkle t3" aria-hidden="true">✦</span>
		<Mascot size={150} mood="done" />
		<p class="kicker">Thank you for being so kind to yourself this year</p>
		<p class="giant word">See you in {year + 1} ♡</p>
	</section>
{/if}

<style>
	.head {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		margin-bottom: 1rem;
	}
	.titles {
		flex: 1;
		min-width: 0;
	}
	.flavour {
		font-size: 0.95rem;
		font-weight: 700;
		color: var(--muted);
	}
	h1 {
		margin: 0;
		font-size: 1.7rem;
		font-weight: 900;
		line-height: 1.15;
		color: var(--accent-strong);
	}
	.back-btn {
		flex: none;
		display: grid;
		place-items: center;
		width: 2.7rem;
		height: 2.7rem;
		padding-bottom: 0.2rem;
		border-radius: 50%;
		border: 2px solid var(--accent);
		background: var(--surface);
		color: var(--accent-strong);
		font-size: 2rem;
		font-weight: 800;
		line-height: 1;
		text-decoration: none;
	}
	.back-btn:active {
		transform: scale(0.94);
	}
	.slide {
		container-type: inline-size;
		display: grid;
		align-content: center;
		gap: 0.35rem;
		min-height: 24rem;
		margin-bottom: 1rem;
		padding: 1.6rem 1.4rem;
		border: 2px solid var(--line);
		border-radius: 28px;
		box-shadow: 0 4px 0 var(--line);
		background: linear-gradient(
			160deg,
			color-mix(in srgb, var(--h) 45%, var(--surface)),
			color-mix(in srgb, var(--h2) 22%, var(--surface))
		);
	}
	.wallpapered {
		position: relative;
		overflow: hidden;
	}
	.wallpapered > :not(.wallpaper) {
		position: relative;
	}
	.wallpaper {
		position: absolute;
		inset: -0.6rem;
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		place-items: center;
		opacity: 0.22;
		pointer-events: none;
	}
	.wallpaper > :global(:nth-child(odd)) {
		transform: rotate(-12deg);
	}
	.wallpaper > :global(:nth-child(even)) {
		transform: rotate(10deg) translateY(0.6rem);
	}
	.goodbye {
		position: relative;
		overflow: hidden;
		justify-items: center;
		text-align: center;
	}
	.goodbye .word {
		font-size: min(2.6rem, 16cqw);
	}
	.twinkle {
		position: absolute;
		color: var(--accent);
		opacity: 0.6;
		animation: twinkle 3.2s ease-in-out infinite;
	}
	.t1 {
		top: 1.2rem;
		left: 1.4rem;
	}
	.t2 {
		top: 3.6rem;
		right: 1.6rem;
		font-size: 1.4rem;
		animation-delay: 1s;
	}
	.t3 {
		bottom: 1.6rem;
		left: 22%;
		font-size: 0.9rem;
		animation-delay: 2s;
	}
	@keyframes twinkle {
		50% {
			opacity: 0.15;
		}
	}
	:global(html.calm) .twinkle {
		animation: none;
	}

	.kicker {
		font-size: 0.85rem;
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--muted);
	}
	.giant {
		font-size: min(5.5rem, 28cqw);
		font-weight: 900;
		line-height: 1;
		color: var(--accent-strong);
	}
	.word {
		font-size: min(2.6rem, 16cqw);
		line-height: 1.1;
	}
	.line {
		font-size: 1.2rem;
		font-weight: 800;
	}
	.small {
		font-size: 0.95rem;
		color: var(--muted);
	}
	.bars,
	.months {
		display: flex;
		gap: min(0.3rem, 1cqw);
	}
	.bars {
		align-items: flex-end;
		height: 6rem;
		margin-top: 0.8rem;
	}
	.bars span {
		flex: 1;
		border-radius: 8px 8px 3px 3px;
		background: color-mix(in srgb, var(--accent) 35%, var(--surface));
	}
	.bars .peak {
		background: var(--accent-strong);
	}
	.months span {
		flex: 1;
		font-size: 0.7rem;
		text-align: center;
		color: var(--muted);
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(10rem, 100%), 1fr));
		gap: 1rem;
	}
	.pair .word {
		font-size: min(2.1rem, 16cqw);
	}
	.top {
		display: grid;
		gap: 0.9rem;
		margin: 0.6rem 0 0;
		padding: 0;
		list-style: none;
	}
	.top li {
		display: grid;
		grid-template-columns: 2rem 1fr auto;
		align-items: center;
		gap: 0.5rem;
		font-weight: 800;
	}
	.rank {
		font-size: 1.8rem;
		font-weight: 900;
		color: var(--accent-strong);
	}
</style>
