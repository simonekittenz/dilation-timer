<script lang="ts">
	import './legal.css';

	/** The title is left out where the page already has one (inside the app). */
	let { heading = true, privacyHref = '/privacy' }: { heading?: boolean; privacyHref?: string } =
		$props();
</script>

<div class="legal">
	{#if heading}
		<h1>Terms of use ✿</h1>
	{/if}
	<p class="muted updated">Dilation timer · last updated 21 December 2026</p>

	<section class="card">
		<h2>The short version</h2>
		<p>
			Dilation timer is a free, simple timer made by one person for the trans community. Use it to
			keep track of your sessions. It is a helper, not a doctor, and it comes as it is.
		</p>
	</section>

	<section class="card">
		<h2>It is not medical advice</h2>
		<p>
			The app is a personal timer for adults. It does not diagnose anything and it does not tell you
			what to do. The schedules in it are lists of times you can change, and they are not medical
			advice. Always follow the instructions of your own clinic or doctor.
		</p>
		<p>
			The program names (like the standard WIH program) only say which schedule a list of times
			follows. The app is not affiliated with, or endorsed by, WIH International Hospital or any
			other clinic.
		</p>
	</section>

	<section class="card">
		<h2>Don't rely on it alone</h2>
		<p>
			Phones put apps to sleep, run out of battery, and mute sounds. The alarm can come late or not
			at all, especially in the web version and when the phone is locked. If a session matters, keep
			an eye on the time yourself too.
		</p>
	</section>

	<section class="card">
		<h2>Your information</h2>
		<ul>
			<li>
				Your history and settings are yours. They stay on your device, as explained in the
				<a href={privacyHref}>privacy page</a>. Keeping a backup is up to you (Settings → Your
				data).
			</li>
			<li>
				If you turn on syncing, a copy lives in your own iCloud or Google Drive account. Their rules
				apply to that account, not mine.
			</li>
			<li>
				Anything bought in the iPhone app is bought through Apple, under Apple's rules for refunds
				and purchases.
			</li>
		</ul>
	</section>

	<section class="card">
		<h2>As it is</h2>
		<p>
			The app is offered as it is, without promises that it will always work, always be available or
			be free of mistakes. To the extent the law allows, I am not responsible for anything that
			happens because you used it, or because it did not work. I may change the app, or stop
			offering it, and I will try to keep these terms up to date when that happens.
		</p>
		<p>
			The app is free to use. Please don't use the name or the pictures to pretend to be me, and
			don't try to break the app or the website.
		</p>
	</section>

	<section class="card">
		<h2>Questions</h2>
		<p>
			If you have a question about these terms, you can ask it at
			<a href="https://github.com/simonekittenz/dilation-timer/issues" rel="noopener noreferrer">
				github.com/simonekittenz/dilation-timer/issues
			</a>. If these terms ever change in a way that matters, the date at the top changes too.
		</p>
	</section>
</div>
