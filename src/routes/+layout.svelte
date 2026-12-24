<script lang="ts">
	import '../app.css';
	import { browser } from '$app/env';
	import { beforeNavigate } from '$app/navigation';
	import { startAnalytics } from '#lib/analytics.ts';
	import { legacyTarget } from '#lib/moveRoute.ts';
	import { routePath } from '#lib/route.ts';

	let { children } = $props();

	if (browser && document.documentElement.classList.contains('needs-update')) {
		beforeNavigate(({ to, cancel }) => {
			if (to?.url.origin === location.origin && /^\/app(?:\/|$)/.test(to.url.pathname)) {
				cancel();
				location.assign('/compatibility.html');
			}
		});
	}

	const target = browser ? legacyTarget() : null;
	if (target) location.replace(target);
	else if (browser && routePath(location.pathname) !== '/move') void startAnalytics();
</script>

{#if !target}
	{@render children()}
{/if}
