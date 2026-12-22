<script lang="ts">
	import { page } from '$app/state';
	import { routePath } from '#lib/route.ts';

	const path = $derived(routePath(page.url.pathname));
	const links = [
		{ href: '/get', label: 'Get the app' },
		{ href: '/support', label: 'Support' }
	];
</script>

<header>
	<a class="brand" href="/" title="Back to the front page">
		<img src="/icon.svg" alt="" width="36" height="36" />
		<span class="wordmark">dilation<span class="tld">.site</span></span>
	</a>
	<nav aria-label="Website">
		{#each links as link (link.href)}
			<a href={link.href} aria-current={path === link.href ? 'page' : undefined}>{link.label}</a>
		{/each}
	</nav>
</header>

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem;
		padding-block: 1rem;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		/* room around it, so the highlight under a mouse is a pill and the icon still lines up with the page */
		margin-left: -0.4rem;
		padding: 0.3rem 0.8rem 0.3rem 0.4rem;
		border-radius: 999px;
		transition: background-color 0.15s ease;
		color: var(--accent-strong);
		font-size: 1.15rem;
		font-weight: 900;
		text-decoration: none;
		white-space: nowrap;
	}
	.tld {
		color: var(--muted);
		font-weight: 800;
	}
	.brand img {
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 0.7rem;
		transition: transform 0.15s ease;
	}
	/* a mouse or a keyboard: the pill lights up and the bunny tilts, so it is plain this is the way home */
	@media (hover: hover) {
		.brand:hover,
		nav a:hover {
			background: var(--surface);
			box-shadow: 0 2px 0 var(--line);
		}
		.brand:hover img {
			transform: rotate(-8deg) scale(1.08);
		}
	}
	.brand:focus-visible,
	nav a:focus-visible {
		outline: 3px solid var(--accent-strong);
		outline-offset: 2px;
	}
	.brand:focus-visible {
		background: var(--surface);
	}
	:global(html.calm) .brand img {
		transition: none;
	}
	:global(html.calm) .brand:hover img {
		transform: none;
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.1rem;
	}
	nav a {
		padding: 0.45rem 0.8rem;
		border-radius: 999px;
		color: var(--ink);
		font-weight: 800;
		text-decoration: none;
		white-space: nowrap;
	}
	nav a[aria-current='page'] {
		background: var(--accent-soft);
	}
	@media (max-width: 28rem) {
		header {
			gap: 0.25rem;
		}
		.brand {
			gap: 0.3rem;
			padding-right: 0.4rem;
			font-size: 1rem;
		}
		nav a {
			padding-inline: 0.3rem;
			font-size: 0.875rem;
		}
	}
</style>
