<script lang="ts">
	import '../app.css';
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { page, updated } from '$app/state';
	import ConfirmDialog from '#lib/ConfirmDialog.svelte';
	import { lockPageZoom } from '#lib/noZoom.ts';
	import { isNative } from '#lib/platform.ts';
	import { routePath } from '#lib/route.ts';
	import { runningBanner } from '#lib/runningBanner.ts';
	import { store } from '#lib/store.svelte.ts';
	import { updates } from '#lib/updates.svelte.ts';
	import { startAnalytics } from '#lib/analytics.ts';
	import { hasSeenWelcome, isStandalonePwa, shouldShowWelcome } from '#lib/welcome.ts';

	let { children } = $props();

	// On the iPhone the app starts at an address whose path is empty, which is the same page as "/".
	const path = $derived(routePath(page.url.pathname));

	// Load saved data before any page script runs (pages copy settings into local drafts).
	if (browser) {
		store.boot();
		updates.start(); // the Android app only: is there a newer version to download?
		void startAnalytics(); // the website only: anonymous page-view counts
	}

	// In the apps and the installed web app the page never zooms (a browser tab keeps its zoom, for anyone who needs it)
	$effect(() => {
		if (!browser || !(isNative() || isStandalonePwa())) return;
		return lockPageZoom();
	});

	// Brand-new visitors on the website see the start page once (the app, the installed web app,
	// and anyone who already has data or has chosen never do).
	const showWelcome = $derived(
		browser &&
			path === '/' &&
			shouldShowWelcome({
				native: isNative(),
				standalone: isStandalonePwa(),
				hasData: store.hasSavedData,
				seen: hasSeenWelcome()
			})
	);
	$effect(() => {
		if (showWelcome) void goto('/welcome', { replace: true });
	});

	// A reminder asked for Today (for instance "Start session"): go there from wherever we were.
	let seenReminderOpens = store.reminderOpened;
	$effect(() => {
		const opens = store.reminderOpened;
		if (opens === seenReminderOpens) return;
		seenReminderOpens = opens;
		if (path !== '/') void goto('/');
	});

	// An installed app can sit open in the background for days. When a new version has been
	// deployed, reload into it, but never in the middle of a session.
	$effect(() => {
		if (updated.current && !store.active && !isNative()) location.reload();
	});

	$effect(() => {
		if (isNative()) return;
		const check = () => document.visibilityState === 'visible' && void updated.check();
		document.addEventListener('visibilitychange', check);
		return () => document.removeEventListener('visibilitychange', check);
	});

	// While a session is on screen there is nothing else to look at: no menu, just the timer.
	const focus = $derived(path === '/' && !!store.active);

	const tabs = [
		{ href: '/', label: 'Today', icon: '🌸' },
		{ href: '/history', label: 'History', icon: '📖' },
		{ href: '/settings', label: 'Settings', icon: '🎀' }
	];
</script>

<ConfirmDialog />

{#if path.startsWith('/dev/')}
	<!-- the development tools (the flow map) use the whole window, outside the phone-sized page -->
	{@render children()}
{:else}
	<div class="shell" class:alerting={store.escalated}>
		{#if store.active && path !== '/' && path !== '/welcome'}
			{@const b = runningBanner(store.active, store.now)}
			<a class="running" class:urgent={b.urgent} href="/" data-testid="session-banner">
				<span class="what"><strong>{b.title}</strong> {b.detail}</span>
				<span class="back">Back to session ›</span>
			</a>
		{/if}
		<main class:focus class:wide={path === '/'}>
			{#if !showWelcome}{@render children()}{/if}
		</main>
		{#if path !== '/welcome' && !focus}
			<nav>
				{#each tabs as t (t.href)}
					<a
						href={t.href}
						aria-current={path === t.href || (t.href !== '/' && path.startsWith(`${t.href}/`))
							? 'page'
							: undefined}
					>
						<span aria-hidden="true">{t.icon}</span>
						{t.label}
					</a>
				{/each}
			</nav>
		{/if}
	</div>
{/if}

<style>
	.shell {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
		padding-top: env(safe-area-inset-top);
	}
	/* a session is on while you look at something else: where it is, and the way back */
	.running {
		position: sticky;
		top: 0.4rem;
		z-index: 5;
		align-self: center;
		width: min(528px, calc(100% - 2rem));
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem;
		margin-top: 0.4rem;
		padding: 0.5rem 0.9rem;
		border: 2px solid var(--accent);
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--accent-strong);
		font-size: 0.9rem;
		text-decoration: none;
		box-shadow: 0 3px 0 var(--line);
	}
	.running.urgent {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.running .back {
		flex: none;
		font-weight: 800;
	}
	main {
		flex: 1;
		width: min(560px, 100%);
		margin: 0 auto;
		padding: 1.2rem 1rem 7rem;
	}
	main.focus {
		padding-top: 0.6rem;
		padding-bottom: calc(1rem + env(safe-area-inset-bottom));
	}
	/* a phone held sideways: the session gets the whole width, clear of the notch; Today gets two columns,
	   and the other pages keep a comfortable reading width */
	@media (orientation: landscape) and (max-height: 540px) {
		main {
			width: min(660px, 100%);
			padding: 0.8rem max(1rem, env(safe-area-inset-right)) 4.6rem
				max(1rem, env(safe-area-inset-left));
		}
		main.wide {
			width: min(900px, 100%);
		}
		main.focus {
			width: min(980px, 100%);
			padding: 0.3rem max(1rem, env(safe-area-inset-right))
				calc(0.5rem + env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left));
		}
		nav {
			bottom: calc(0.4rem + env(safe-area-inset-bottom));
			padding: 0.25rem;
		}
		nav a {
			padding: 0.35rem 0.8rem;
			font-size: 0.9rem;
		}
	}
	nav {
		position: fixed;
		left: 50%;
		bottom: calc(0.8rem + env(safe-area-inset-bottom));
		transform: translateX(-50%);
		display: flex;
		gap: 0.2rem;
		padding: 0.35rem;
		background: var(--surface);
		border: 2px solid var(--line);
		border-radius: 999px;
		box-shadow:
			0 4px 0 var(--line),
			var(--shadow);
	}
	nav a {
		padding: 0.5rem 0.9rem;
		border-radius: 999px;
		color: var(--muted);
		text-decoration: none;
		font-weight: 800;
		font-size: 0.95rem;
		white-space: nowrap;
	}
	nav a[aria-current='page'] {
		background: linear-gradient(180deg, var(--accent), var(--accent-strong));
		color: var(--accent-ink);
	}
	/* While the alarm is on, the page flashes. Only the opacity of an overlay changes, which the phone can do
	   without repainting the page every frame (repainting three big animations at once made old iPhones slow). */
	.shell {
		position: relative;
		isolation: isolate;
	}
	.alerting::before {
		content: '';
		position: fixed;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		background: color-mix(in srgb, var(--warn) 22%, transparent);
		opacity: 0;
		animation: flash 1s ease-in-out infinite;
	}
	@keyframes flash {
		50% {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.alerting::before {
			animation: none;
			opacity: 0.8;
		}
	}
</style>
