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
	<a class="brand" href="/">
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
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem;
		padding-block: 1rem;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 0.55rem;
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
	}
	nav {
		display: flex;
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
	nav a:hover,
	nav a[aria-current='page'] {
		background: var(--accent-soft);
	}
	@media (max-width: 26rem) {
		.brand {
			font-size: 1rem;
		}
		nav a {
			padding-inline: 0.55rem;
		}
	}
</style>
