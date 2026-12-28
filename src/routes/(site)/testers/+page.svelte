<script lang="ts">
	import { PLAY_STORE_URL } from '#lib/welcome.ts';
</script>

<svelte:head>
	<title>Test Dilation Timer on Android</title>
	<meta
		name="description"
		content="Help me test Dilation Timer on Android by joining the closed Google Play test for 14 days."
	/>
</svelte:head>

<article>
	<h1>Test Dilation Timer on Android</h1>
	<p>
		Can you help me get Dilation Timer onto Google Play? I need <strong>12 testers</strong> to stay
		opted in for <strong>14 days in a row</strong>. Just use the timer as you normally would ♡
	</p>
	<p>
		You'll need Android 8 or newer with an up-to-date Android System WebView. Use your phone's Play
		Store account for all three steps.
	</p>
	<div class="card">
		<a
			class="btn"
			href="https://groups.google.com/g/dilation-timer-testers"
			target="_blank"
			rel="noopener noreferrer"
		>
			1. Join the Google Group
		</a>
		<p>Already a member? Skip to step 2.</p>
		<a
			class="btn"
			href="https://play.google.com/apps/testing/com.simonekittenz.dilationtimer"
			target="_blank"
			rel="noopener noreferrer"
		>
			2. Opt in to the test
		</a>
		<p>
			Joining the group alone doesn't make you a tester. You'll need to opt in on Google Play too.
		</p>
		<p>
			Already using the timer? First go to <strong>Settings → Your data → Save backup</strong>. If
			you installed the APK from this site, choose <strong>Update</strong> rather than uninstalling.
			If you use the browser version, choose <strong>Restore backup</strong> in the app after installing.
		</p>
		<a class="btn" href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer">
			3. Install or update
		</a>
		<p class="muted">
			App unavailable? Check that the Play Store is using the account you joined the group and opted
			in with.
		</p>
	</div>
	<p>
		Spotted a bug? Email me at <a href="mailto:bugs@dilation.site">bugs@dilation.site</a>. Need help
		installing the app? Write to <a href="mailto:support@dilation.site">support@dilation.site</a>.
	</p>
	<p>Thank you for helping me out ♡ Simone</p>
</article>

<style>
	article,
	.card {
		display: grid;
		gap: 0.8rem;
	}
	article {
		max-width: 38rem;
		margin: 1rem auto;
	}
	h1 {
		font-size: clamp(2rem, 7vw, 3rem);
		font-weight: 900;
		line-height: 1.05;
		color: var(--accent-strong);
	}
	.card {
		padding: 1rem;
	}
</style>
