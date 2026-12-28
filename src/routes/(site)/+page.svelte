<script lang="ts">
	import { YOUTUBE_URL } from '#lib/site/links.ts';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { isNative } from '#lib/platform.ts';
	import PhoneShot from '#lib/site/PhoneShot.svelte';
	import { APP_STORE_ID, belongsInApp, hasUsedWebApp, isStandalonePwa } from '#lib/welcome.ts';

	// someone who already uses the web version gets a way straight back into it
	const returning = hasUsedWebApp();

	// The installed web app and the phone apps start here (the address they were made with), and belong in the app.
	onMount(() => {
		if (belongsInApp({ native: isNative(), standalone: isStandalonePwa() })) {
			void goto('/app', { replace: true });
		}
	});

	const points = [
		{
			icon: '😌',
			title: 'Tap start and chill',
			text: "No more juggling timers or keeping track of what's next. Watch your favourite show, listen to music or get some work done while the app handles your timers."
		},
		{
			icon: '🗓️',
			title: 'Your schedule taken care of',
			text: "Enter your surgery date and always know which week you're in and what's scheduled for today. Use a built-in program or customize, import and export your own."
		},
		{
			icon: '🌷',
			title: 'Stay on track',
			text: 'Track your sessions, celebrate milestones and keep your streak going if you like. Look back at your progress and see how your routine evolves over time.'
		}
	];
</script>

<svelte:head>
	<title>Dilation Timer · Stay on top of your dilation routine</title>
	<meta
		name="description"
		content="Less juggling timers and wondering if you pressed start. A free dilation timer for iPhone, Android and the web, with your schedule, your dilator switches and your history."
	/>
	<!-- Safari on iPhone shows its own "Get / Open" bar at the top for the App Store app -->
	<meta name="apple-itunes-app" content="app-id={APP_STORE_ID}" />
</svelte:head>

<section class="hero">
	<div class="words">
		<p class="eyebrow">Dilation Timer</p>
		<h1>Stay on top of your dilation routine.</h1>
		<p class="lead">
			Less juggling timers and wondering if you pressed start. Keep track of your progress while you
			Netflix and chill. Bunny or kitty included for extra cuteness!
		</p>
		<div class="cta">
			{#if returning}
				<a class="btn big" href="/app" data-testid="open-app">Open the web version</a>
				<p class="fine"><a href="/get">Get it on your phone</a></p>
			{:else}
				<a class="btn big" href="/get" data-testid="get-app">Get the app</a>
				<p class="fine">Free for iPhone, Android and the web. No accounts, no ads.</p>
			{/if}
		</div>
	</div>
	<div class="phones">
		<div class="a">
			<PhoneShot
				src="/site/timer-bunny.webp"
				alt="The timer counting down a dilator, with a smiling bunny in the middle"
			/>
		</div>
		<div class="b">
			<PhoneShot
				src="/site/switch-kitty.webp"
				alt="The switch screen, with a kitty saying it is time to swap to the next dilator"
			/>
		</div>
	</div>
</section>

<section class="points" aria-label="What it does">
	{#each points as point (point.title)}
		<article class="card">
			<h2><span class="icon" aria-hidden="true">{point.icon}</span>{point.title}</h2>
			<p>{point.text}</p>
		</article>
	{/each}
</section>

<section class="community" data-testid="community">
	<h2>A project for the trans community.</h2>
	<div class="story">
		<p>
			Hi there! I'm Simone, a trans girl who had PPV surgery at WIH in September 2026. I originally
			built Dilation Timer for myself because juggling timers was the last thing I wanted to worry
			about during recovery. Seeing how much it helps other girls makes me incredibly happy. I want
			to keep it free, easy to use and, of course, cute and pink. We've got enough to deal with
			during recovery already. <a href="/support">I’d love to hear your feedback ♡</a>
		</p>
		<p>
			I'm also making little videos on
			<a href={YOUTUBE_URL} rel="noopener noreferrer">my YouTube channel</a>.
		</p>
		<p class="disclaimer">
			AI has been used to write the code for the app, but never in the app itself. Everything is
			carefully reviewed, tested and used by me and some other girls.
		</p>
	</div>
</section>

<style>
	.hero {
		display: grid;
		gap: 2rem;
		align-items: center;
		padding-block: 1rem 2.5rem;
	}
	.eyebrow {
		margin-bottom: 0.5rem;
		color: var(--muted);
		font-size: 1rem;
		font-weight: 900;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}
	h1 {
		font-size: clamp(2.1rem, 8vw, 3.5rem);
		font-weight: 900;
		line-height: 1.05;
		letter-spacing: -0.02em;
		color: var(--accent-strong);
		text-wrap: balance;
	}
	.lead {
		margin-top: 1rem;
		max-width: 34rem;
		font-size: clamp(1.05rem, 3.2vw, 1.3rem);
		line-height: 1.5;
	}
	.cta {
		margin-top: 1.6rem;
	}
	.btn.big {
		padding: 1rem 2.2rem;
		font-size: 1.2rem;
	}
	.fine {
		margin-top: 0.9rem;
		color: var(--muted);
		font-size: 0.95rem;
	}
	.phones {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1rem;
		width: min(24rem, 100%);
		margin-inline: auto;
		max-height: 27rem;
		overflow: hidden;
		padding: 0 0.7rem 1rem;
		-webkit-mask-image: linear-gradient(#000 75%, transparent);
		mask-image: linear-gradient(#000 75%, transparent);
	}
	.phones .a {
		transform: rotate(-3deg);
	}
	.phones .b {
		margin-top: 2.2rem;
		transform: rotate(3deg);
	}
	@media (min-width: 56rem) {
		.hero {
			grid-template-columns: 1.15fr 1fr;
			gap: 3.5rem;
			padding-block: 2.5rem 4rem;
		}
		.phones {
			width: min(27rem, 100%);
			max-height: 34rem;
		}
	}
	.points {
		display: grid;
		gap: 1rem;
		margin-top: 0.5rem;
	}
	.points article {
		display: grid;
		gap: 0.6rem;
		align-content: start;
		padding: 1.3rem 1.3rem 1.4rem;
		background: var(--surface);
	}
	.points h2 {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		font-size: 1.25rem;
		font-weight: 900;
		text-wrap: balance;
	}
	.icon {
		font-size: 1.7rem;
		line-height: 1;
	}
	.points p {
		line-height: 1.55;
	}
	@media (min-width: 48rem) {
		.points {
			grid-template-columns: repeat(3, 1fr);
			gap: 1.2rem;
		}
	}
	.community {
		display: grid;
		gap: 1rem 3rem;
		margin-top: 3rem;
		padding-top: 2rem;
		border-top: 2px solid var(--line);
	}
	.community h2 {
		font-size: 1.5rem;
		font-weight: 900;
		line-height: 1.2;
		color: var(--accent-strong);
		text-wrap: balance;
	}
	.story {
		display: grid;
		gap: 1rem;
		max-width: 40rem;
		font-size: 1.05rem;
		line-height: 1.65;
	}
	.disclaimer {
		color: var(--muted);
		font-size: 0.92rem;
		line-height: 1.55;
	}
	@media (min-width: 48rem) {
		.community {
			grid-template-columns: 1fr 1.7fr;
			margin-top: 4rem;
			padding-top: 2.5rem;
		}
	}
</style>
