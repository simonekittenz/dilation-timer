<script lang="ts">
	import '../app.css';
	import { browser } from '$app/env';
	import { startAnalytics } from '#lib/analytics.ts';
	import { legacyTarget } from '#lib/moveRoute.ts';
	import { routePath } from '#lib/route.ts';

	let { children } = $props();

	const target = browser ? legacyTarget() : null;
	if (target) location.replace(target);
	else if (browser && routePath(location.pathname) !== '/move') void startAnalytics();
</script>

{#if !target}
	{@render children()}
{/if}
