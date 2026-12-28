<script lang="ts">
	import { GITHUB_URL, IDEA_URL, ISSUES_URL, PROBLEM_URL } from '#lib/site/links.ts';

	const questions = [
		{
			q: 'Will it work on my phone?',
			a: 'You’ll need iOS 16 or newer, or Android 8 or newer with Android System WebView (Chrome 111+ engine). On Android, update Chrome and Android System WebView in the Play Store. You can follow the timer on your lock screen with Live Activities on iOS 16.2+ or Live Updates on supported phones running Android 16+. Older phones still get regular notifications.'
		},
		{
			q: "The alarm didn't ring when my phone was locked",
			a: "The web version can't ring while a phone is locked, because phones pause web pages when the screen goes off. The iPhone and Android apps can. If you're already using the app, check that notifications are allowed for it, and on Android that battery saving isn't switching it off."
		},
		{
			q: 'How do I move to a new phone?',
			a: 'Open Settings → Your data. Save a backup and restore it on the new phone, or turn on "Sync between your phones". Choose the same service and account on both devices. You can sync with one service at a time. Turn sync off to switch.'
		},
		{
			q: 'Which devices can sync?',
			a: 'Sync is off until you choose it. Use iCloud on iPhone and on the website when offered, or Google Drive on Android, on the website and on iPhone when offered. The website only loads Apple’s sign-in when you choose iCloud. Apple keeps your history and schedule in private CloudKit records. Existing sync files in iCloud Drive stay there too.'
		},
		{
			q: 'Where is my history kept?',
			a: 'On your own device unless you choose to sync, save or share it. You don’t need a Dilation timer account. The privacy page says exactly what is kept and why.'
		},
		{
			q: 'I bought a sound pack and it has gone',
			a: 'Open Settings → Sound & alerts and tap "Restore purchases". Sound packs are an iPhone feature, and a purchase belongs to your Apple ID, so it comes back on any iPhone you sign in to.'
		},
		{
			q: 'Can I change the schedule or the times?',
			a: 'Yes. Settings → Your schedule lets you edit phases, days, dilators and minutes, and Custom session in the app starts a one-off timer.'
		}
	];
</script>

<svelte:head>
	<title>Support · Dilation Timer</title>
	<meta
		name="description"
		content="Help with Dilation Timer: quick answers, and how to report a problem or suggest a feature."
	/>
</svelte:head>

<section class="intro">
	<h1>Support</h1>
	<p>
		Email me anytime. You don’t need a GitHub account. It’s just me here, so replies can take a day
		or two.
	</p>
</section>

<div class="ways">
	<div class="card way">
		<strong>Get help</strong>
		<span>Stuck somewhere? Tell me what you’re trying to do.</span>
		<a href="mailto:support@dilation.site">support@dilation.site</a>
	</div>
	<div class="card way">
		<strong>Report a problem</strong>
		<span>Tell me what happened and which phone you’re using.</span>
		<a href="mailto:bugs@dilation.site">bugs@dilation.site</a>
	</div>
	<div class="card way">
		<strong>Suggest a feature</strong>
		<span>What would make your sessions a little easier?</span>
		<a href="mailto:features@dilation.site">features@dilation.site</a>
	</div>
</div>

<p class="more">
	Prefer GitHub? You can <a href={PROBLEM_URL} rel="noopener noreferrer">report a problem</a>,
	<a href={IDEA_URL} rel="noopener noreferrer">suggest a feature</a> or
	<a href={ISSUES_URL} rel="noopener noreferrer">browse issues</a>. Posts are public, so please
	leave out personal details.
</p>

<section class="answers" aria-labelledby="answers">
	<h2 id="answers">Quick answers</h2>
	{#each questions as item (item.q)}
		<details class="card">
			<summary>{item.q}</summary>
			<p>{item.a}</p>
		</details>
	{/each}
</section>

<p class="more">
	More about how your information is handled is on the <a href="/privacy">privacy page</a>, and the
	code is open on <a href={GITHUB_URL} rel="noopener noreferrer">GitHub</a>.
</p>

<style>
	.intro {
		display: grid;
		gap: 0.7rem;
		max-width: 38rem;
		padding-block: 1rem 1.6rem;
	}
	h1 {
		font-size: clamp(2rem, 7vw, 3rem);
		font-weight: 900;
		line-height: 1.05;
		color: var(--accent-strong);
	}
	.intro p {
		font-size: 1.1rem;
		line-height: 1.5;
	}
	.ways {
		display: grid;
		gap: 1rem;
	}
	@media (min-width: 48rem) {
		.ways {
			grid-template-columns: repeat(3, 1fr);
		}
	}
	.way {
		display: grid;
		gap: 0.3rem;
		grid-template-rows: auto 1fr auto;
		padding: 1.1rem 1.2rem;
		overflow-wrap: anywhere;
	}
	.way strong {
		color: var(--accent-strong);
		font-size: 1.1rem;
		font-weight: 900;
	}
	.answers {
		display: grid;
		gap: 0.8rem;
		max-width: 44rem;
		margin-top: 2.4rem;
	}
	h2 {
		font-size: 1.4rem;
		font-weight: 900;
	}
	summary {
		cursor: pointer;
		font-weight: 800;
	}
	details p {
		margin-top: 0.6rem;
		line-height: 1.55;
		color: var(--muted);
	}
	.more {
		margin-top: 2rem;
		color: var(--muted);
	}
</style>
