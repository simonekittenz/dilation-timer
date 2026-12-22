<script lang="ts">
	import '../app.css';
	import { browser } from '$app/env';
	import { startAnalytics } from '#lib/analytics.ts';

	let { children } = $props();

	// the website only: anonymous page-view counts (the apps never load it)
	if (browser) void startAnalytics();
</script>

{@render children()}
