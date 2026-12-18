<script lang="ts">
	import { onMount } from 'svelte';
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

	onMount(() => store.markHintSeen(yearHint(year)));
</script>

<svelte:head><title>{title} · Dilation timer</title></svelte:head>

<div class="head sticky-head" use:stickyHead>
	<a class="back-btn" href="/history" aria-label="Back to History">‹</a>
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
	<section class="card hero" data-testid="year-hero">
		<Mascot size={72} mood="done" />
		<p class="big">{review.sessions} session{review.sessions === 1 ? '' : 's'}</p>
		<p>
			{describeSeconds(review.seconds)} with your dilators in {year}. That's a lot of looking after
			yourself ♡
		</p>
	</section>

	<section class="card" data-testid="year-days">
		<p class="big">{review.activeDays} day{review.activeDays === 1 ? '' : 's'}</p>
		<p>you showed up.</p>
		{#if review.plannedDays > 0}
			<p class="muted">
				On {review.perfectDays} of {review.plannedDays} days you did every session you had planned.
			</p>
		{/if}
	</section>

	{#if store.settings.streak !== false && review.bestStreak >= 2}
		<section class="card" data-testid="year-streak">
			<p class="big">🏆 {review.bestStreak} days in a row</p>
			<p>was your longest run of days with every session done.</p>
		</section>
	{/if}

	{#if review.busiestMonth}
		<section class="card" data-testid="year-month">
			<p class="big">{month(review.busiestMonth.month)}</p>
			<p>was your busiest month, with {review.busiestMonth.sessions} sessions.</p>
		</section>
	{/if}

	{#if review.favouritePart}
		<section class="card" data-testid="year-part">
			<p class="big">{review.favouritePart.label}</p>
			<p>was your favourite time of day ({review.favouritePart.sessions} sessions).</p>
		</section>
	{/if}

	{#each review.steppedUp as d (d.label)}
		<section class="card" data-testid="year-stepped-up">
			<p class="big"><DilatorName label={d.label} nickname={d.nickname} /></p>
			<p>You first met it on {formatShortDate(d.date)}. Look at you go!</p>
		</section>
	{/each}

	{#if review.mostTime}
		<section class="card" data-testid="year-most-time">
			<p class="big">
				<DilatorName label={review.mostTime.label} nickname={review.mostTime.nickname} />
			</p>
			<p>got the most of your time: {describeSeconds(review.mostTime.seconds)}.</p>
		</section>
	{/if}

	{#if review.swaps}
		<section class="card" data-testid="year-swaps">
			<p class="big">
				{describeSeconds(review.swaps.first)} → {describeSeconds(review.swaps.last)}
			</p>
			<p>is how much quicker you got at swapping dilators. Practice makes soft ✿</p>
		</section>
	{/if}

	<p class="closing muted">
		Thank you for being so kind to yourself this year. See you in {year + 1} ♡
	</p>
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
	.card {
		display: grid;
		gap: 0.3rem;
		margin-bottom: 0.9rem;
		text-align: center;
	}
	.hero {
		justify-items: center;
	}
	.big {
		font-size: 1.8rem;
		font-weight: 900;
		line-height: 1.15;
		color: var(--accent-strong);
	}
	.closing {
		margin: 1.2rem 0;
		text-align: center;
	}
</style>
