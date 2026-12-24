<script lang="ts">
	import { goto } from '$app/navigation';
	import release from '#lib/appRelease.json';
	import {
		APP_STORE_ID,
		APP_STORE_URL,
		describeDownload,
		detectPlatform,
		hasUsedWebApp,
		markWelcomeSeen,
		playStoreUrl
	} from '#lib/welcome.ts';

	const android = release.android;
	const playUrl = playStoreUrl(android);

	// the website is only ever drawn in the browser (ssr is off), so the device can be asked right away
	const platform = detectPlatform(navigator.userAgent, navigator.maxTouchPoints);
	const returning = hasUsedWebApp();

	function useWeb() {
		markWelcomeSeen('web');
		void goto('/app');
	}
</script>

<svelte:head>
	<title>Get the app · Dilation Timer</title>
	<meta
		name="description"
		content="Dilation Timer is free for iPhone and Android, and works in modern browsers too. Pick what fits your phone."
	/>
	<meta name="apple-itunes-app" content="app-id={APP_STORE_ID}" />
</svelte:head>

<section class="intro">
	<h1>Get Dilation Timer</h1>
	<p>
		Download the app for the best experience on your phone, or use the web version without
		installing anything.
	</p>
</section>

<div class="choices">
	<section class={['card choice', { recommended: platform === 'ios' }]} id="ios">
		{#if platform === 'ios'}<span class="badge">Best for your phone ♡</span>{/if}
		<h2>🍎 iPhone</h2>
		<p class="muted small">iOS 16 or newer</p>
		<ul>
			<li>Free on the App Store, with its own bunny icon on your home screen</li>
			<li>Alerts that still reach you when your phone is locked</li>
			<li>Optional sound packs, if you fancy a different alarm</li>
		</ul>
		<a
			class="store-badge"
			href={APP_STORE_URL}
			data-testid="app-store-link"
			onclick={() => markWelcomeSeen('ios')}
		>
			<img src="/app-store-badge.svg" alt="Download on the App Store" width="150" height="50" />
		</a>
	</section>

	<section class={['card choice', { recommended: platform === 'android' }]} id="android">
		{#if platform === 'android'}<span class="badge">Best for your phone ♡</span>{/if}
		<h2>📱 Android</h2>
		<p class="muted small">
			Android 8 or newer with an up-to-date Android System WebView (Chrome 111+ engine)
		</p>
		{#if playUrl}
			<ul>
				<li>Turns your <strong>music down</strong> for the alarm instead of stopping it</li>
				<li>Sound just works, with no "tap to turn the sound on" step</li>
				<li>Its own bunny icon on your home screen</li>
			</ul>
			<a
				class="btn"
				href={playUrl}
				data-testid="play-link"
				onclick={() => markWelcomeSeen('android')}
			>
				Get it on Google Play
			</a>
		{:else}
			<p><strong>Help me get Dilation Timer on Google Play ♡</strong></p>
			<p>
				I need 12 testers to stay opted in for 14 days in a row. Just use the app as usual and tell
				me if anything feels off.
			</p>
			<a class="btn" href="/testers">Join the Google Play test</a>
		{/if}
		<div class="small">
			<a class="apk" href={android.file} download onclick={() => markWelcomeSeen('android')}>
				Download the APK directly
			</a>
			<p class="muted" data-testid="download-info">{describeDownload(android)}</p>
		</div>
		{#if platform === 'ios'}
			<p class="note">This one is for Android phones only.</p>
		{/if}
		<details>
			<summary>How to install the APK</summary>
			<ol>
				<li>
					Tap <strong>Download the APK directly</strong>. If your browser warns that this kind of
					file can be harmful, choose <strong>Download anyway</strong>.
				</li>
				<li>
					Open the downloaded file. If asked, allow your browser to
					<strong>install unknown apps</strong>.
				</li>
				<li>
					Tap <strong>Install</strong>. If Play Protect says it doesn't recognise the app, tap
					<strong>More details → Install anyway</strong>.
				</li>
				<li>
					To update later, download the newest file here and install it over the old one. Your data
					stays.
				</li>
			</ol>
			<p class="muted small">
				File check, if you like: SHA-256 <code>{android.sha256}</code>
			</p>
		</details>
	</section>

	<section class={['card choice', { recommended: platform === 'desktop' }]} id="web">
		{#if platform === 'desktop'}<span class="badge">Best for your device ♡</span>{/if}
		<h2>🌐 In your browser</h2>
		<p class="muted small">Use an up-to-date browser and keep your screen on for the alarm.</p>
		<ul>
			<li>Nothing to install on your phone or computer</li>
			<li>Add it to your home screen to use it like an app</li>
		</ul>
		<button class="btn" onclick={useWeb}>
			{returning ? 'Back to the web version' : 'Use the web version'}
		</button>
		<details>
			<summary>Put it on my home screen</summary>
			<ul>
				<li>
					<strong>iPhone:</strong> in Safari tap the Share button, then
					<strong>Add to Home Screen</strong>.
				</li>
				<li>
					<strong>Android:</strong> in Chrome tap ⋮, then <strong>Install app</strong> (or Add to Home
					screen).
				</li>
			</ul>
		</details>
		<details>
			<summary>What the web version can't do on a phone</summary>
			<ul class="limits">
				<li>
					<strong>The alarm needs the page open, with the screen on.</strong> If your phone locks or you
					switch to another app, the timer still keeps perfect time, but you won't hear the ping until
					you come back.
				</li>
				<li>
					<strong>It can't turn your music down.</strong> On an iPhone the alarm pauses Spotify and friends
					and doesn't restart them. The Android app asks your music to get quieter for a moment instead,
					then back to normal.
				</li>
				<li>
					<strong>iPhone: the alarm needs one tap first.</strong> That's a Safari rule. The silent switch
					can also mute the alarm unless your iPhone has iOS 17 or newer.
				</li>
				<li>
					<strong>Your history lives in your browser.</strong> If browser data is cleared, or Safari
					tidies up a website you haven't opened for a while, it's gone. Adding the website to your
					home screen helps, and <strong>Settings → Save backup</strong> keeps a safe copy.
				</li>
			</ul>
			<p class="small">
				Already using the web version and moving to an app? The app starts empty: use
				<strong>Settings → Save backup</strong> here, then <strong>Restore backup</strong> in the app.
			</p>
		</details>
	</section>
</div>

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
	.choices {
		display: grid;
		gap: 1rem;
		align-items: start;
	}
	@media (min-width: 56rem) {
		.choices {
			grid-template-columns: repeat(3, 1fr);
		}
	}
	.choice {
		display: grid;
		gap: 0.8rem;
		justify-items: start;
		padding: 1.2rem;
	}
	/* on a phone the one that suits it comes first */
	.choice.recommended {
		order: -1;
		border-color: var(--accent-strong);
		box-shadow:
			0 4px 0 var(--accent),
			var(--shadow);
	}
	@media (min-width: 56rem) {
		.choice.recommended {
			order: 0;
		}
	}
	.badge {
		padding: 0.15rem 0.7rem;
		border-radius: 999px;
		background: var(--accent-strong);
		color: var(--accent-ink);
		font-size: 0.78rem;
		font-weight: 800;
	}
	h2 {
		font-size: 1.25rem;
		font-weight: 900;
	}
	ul,
	ol {
		margin: 0;
		padding-left: 1.2rem;
		display: grid;
		gap: 0.4rem;
	}
	.store-badge {
		display: inline-block;
		line-height: 0;
	}
	.store-badge img {
		display: block;
		height: 50px;
		width: auto;
	}
	.small {
		font-size: 0.85rem;
	}
	.apk {
		display: inline-block;
		padding-block: 0.25rem;
		text-decoration: underline;
	}
	.note {
		padding: 0.5rem 0.8rem;
		border-radius: 14px;
		background: var(--accent-soft);
		font-size: 0.9rem;
	}
	details {
		width: 100%;
		color: var(--muted);
	}
	summary {
		cursor: pointer;
		color: var(--accent-strong);
		font-weight: 800;
	}
	details > :not(summary) {
		margin-top: 0.6rem;
	}
	.limits {
		gap: 0.7rem;
	}
	code {
		font-size: 0.72rem;
		word-break: break-all;
	}
</style>
