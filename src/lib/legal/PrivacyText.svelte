<script lang="ts">
	import './legal.css';

	/** The title is left out where the page already has one (inside the app). */
	let { heading = true }: { heading?: boolean } = $props();
</script>

<div class="legal">
	{#if heading}
		<h1>Privacy ✿</h1>
	{/if}
	<p class="muted updated">Dilation timer · last updated 28 December 2026</p>

	<section class="card">
		<h2>The short version</h2>
		<p>
			Your information stays on your phone or computer unless you choose to sync, save or share it.
			There's no Dilation timer account and no ads. Nothing you enter (your surgery date, schedule,
			sessions or history) is sent to me. The Android and iPhone apps send me error messages, a few
			counts and details like your phone model so I can fix bugs. You can turn that off any time.
			The website counts visits anonymously. Both are explained below.
		</p>
	</section>

	<section class="card">
		<h2>What the app keeps</h2>
		<p>
			Your settings, your schedule, your session history and any session that is running are saved
			on your own device, in the app's storage (in a web browser: the browser's local storage). It
			is kept so the app can show your schedule and carry on after you close it. Deleting the app,
			or clearing the browser's data for this website, removes it.
		</p>
		<p>
			If you turn on the optional <strong>Settings → Check-in</strong>, what you say about how a
			session felt (such as discomfort, bleeding or your own notes) is kept with that session in the
			same place, and goes into your backup and your own sync like the rest of your history.
		</p>
		<p>
			<strong>History → Statistics → Export sessions</strong> makes a CSV file with one row per session
			in the time you choose. It includes any check-in answers and notes. You choose where to save it
			or who to share it with.
		</p>
		<p>
			If you choose to move to dilation.site, your browser copies your data between two tabs.
			Nothing is uploaded, and the original stays in your browser.
		</p>
		<p>
			<strong>Settings → Your data → Save backup</strong> writes a file with that information to a place
			you choose. The app does not upload it anywhere; where it goes is up to you.
		</p>
		<p>
			Like any app, Android may include an app's data in your phone's own backup to your Google
			account, if you have that turned on. That is a setting of your phone, not something this app
			sends.
		</p>
	</section>

	<section class="card">
		<h2>What goes over the internet</h2>
		<ul>
			<li>
				<strong>The website</strong> sends you its pages and files, like any website. The company that
				hosts it (Vercel) can see the technical details every web server sees, such as your IP address
				and browser. I don't use them.
			</li>
			<li>
				<strong>Visit counts (the website only):</strong> the website uses Vercel Web Analytics to see
				how many people visit which pages. It uses no cookies and no accounts, and does not follow you
				between websites. For each page view it records the page address (never anything you typed), where
				you came from, your country or region, your device type and your browser and system. It cannot
				tell who you are, and it is not used for anything but counting. It is switched off for browsers
				that send "Do Not Track" or "Global Privacy Control", and it is not part of the Android or iPhone
				app, including the Google Play version.
			</li>
			<li>
				<strong>Errors and counts (the Android and iPhone apps only):</strong> when something goes
				wrong in the app, such as the App Store not answering, the error's message, the part of the
				app it came from, the app version, your operating system version and the version of the
				built-in browser (WebView) are sent to me through Sentry. On Android, that also includes
				your phone model. For a problem with a purchase that also includes whether your phone may
				make purchases, the App Store's country and whether the app came from the App Store or
				TestFlight.
				<p>
					The app uses TelemetryDeck to count things like app opens, session starts and finishes,
					and successful purchases. Each count includes the event name, your phone's manufacturer
					and model, operating system (Android or iOS) and version, screen resolution (logical size
					and scale), app version and build, and the version of the code I use to send counts. Each
					count also includes two random numbers: one per install and one per app launch.
				</p>
				<p>
					When the app opens, that count also says which optional features are on or off, such as
					check-ins, daily reminders, syncing, the streak or the swap countdown. It only says on or
					off. It never includes what you chose or entered, so I can see how many people use a
					feature without seeing anyone's routine.
				</p>
				<p>
					Counts never include the name you gave your phone, its serial number, your location,
					language, region or time zone. Neither errors nor counts include your health details,
					schedule, dates, history, check-in answers, notes, dilators or anything you typed. I don't
					use them for tracking or ads. Sharing is on by default. Turn it off in
					<strong>Settings → Your data</strong> to stop sharing and forget the install number.
				</p>
			</li>
			<li>
				<strong>Announcements:</strong> on the website, Android and iPhone, the timer checks a public
				file at dilation.site and saves a copy on your device. The host can see your IP address, but the
				timer sends no history, settings or record of which notes you've seen.
			</li>
			<li>
				<strong>The Android app</strong>, when downloaded from the website, asks GitHub (or, if that
				fails, the website) whether a newer version exists. This is an ordinary request that sends
				none of your information. The version from Google Play makes no such request, because Google
				Play does the updating.
			</li>
			<li>
				<strong>Syncing with iCloud (only if you turn it on):</strong> on iPhone and on the website when
				iCloud is available there, Apple keeps your history and schedule as private CloudKit records in
				your own iCloud account. The website only loads Apple's sign-in script when you choose iCloud.
				On iPhone, any existing sync files stay in your iCloud Drive too. I never see your data. You can
				turn sync off any time without deleting your copies in iCloud.
			</li>
			<li>
				<strong>Syncing with Google Drive (only if you turn it on):</strong> you can choose Google Drive
				on Android, on the website and on iPhone when it's available there. Your history and schedule
				are kept in a hidden folder in your own Google Drive. You sign in with Google, which lets the
				app reach that one folder and nothing else of your Drive. The files go straight between your phone
				or browser and Google. I never see them, and nothing is sent anywhere else. On the website, Google's
				sign-in script is only loaded when you press the button to turn syncing on. You can turn it off
				any time and take the permission away in your Google Account.
			</li>
			<li>
				<strong>Sound packs (the iPhone app):</strong> the packs are bought through Apple, as an in-app
				purchase. Apple handles the payment and keeps the record. The app only asks your phone which packs
				you own, and I never see who bought what, or anything Your recovery.
			</li>
		</ul>
	</section>

	<section class="card">
		<h2>Permissions on Android</h2>
		<ul>
			<li>
				<strong>Notifications:</strong> to alert you when a timer ends, and to remind you of your sessions
				at the times you choose, even when the phone is locked.
			</li>
			<li>
				<strong>Alarms and reminders, and starting after a restart:</strong> so those alerts arrive on
				time, and are not lost if the phone restarts.
			</li>
			<li>
				<strong>Keeping the screen awake:</strong> so the timer stays visible during a session.
			</li>
			<li>
				<strong>Internet:</strong> for announcements, update checks, optional Google Drive sync, and the
				error messages and counts above.
			</li>
		</ul>
		<p>The app does not ask for your location, contacts, camera, microphone, photos or files.</p>
	</section>

	<section class="card">
		<h2>Other apps' audio</h2>
		<p>
			When an alarm sounds, the app briefly lowers the volume of music or podcasts that are playing,
			and restores it afterwards. It does not listen to or record anything.
		</p>
	</section>

	<section class="card">
		<h2>Who it's for</h2>
		<p>
			This is a personal timer for adults, not medical advice, and it does not diagnose anything.
			Always follow the instructions of your own clinic. It is not meant for children.
		</p>
	</section>

	<section class="card">
		<h2>Questions</h2>
		<p>
			If you have a question about privacy, email me at
			<a href="mailto:support@dilation.site">support@dilation.site</a>. If this page ever changes in
			a way that matters, the date at the top changes too.
		</p>
	</section>
</div>
