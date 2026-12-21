<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { isNative } from './platform';
	import { belongsInApp, isStandalonePwa } from './welcome';

	// Inside the apps the menu at the bottom is there; on the website these pages are public pages, with a way back.
	const inside = belongsInApp({ native: isNative(), standalone: isStandalonePwa() });
	let fromApp = $state(false);
	afterNavigate(({ from }) => {
		fromApp = !!from?.url.pathname.startsWith('/app');
	});

	function back(event: MouseEvent) {
		if (!fromApp) return;
		event.preventDefault();
		history.back();
	}
</script>

{#if !inside}
	<p class="backlink">
		<a href="/" onclick={back} data-testid="legal-back">
			{fromApp ? '‹ Back to the app' : '‹ Dilation timer'}
		</a>
	</p>
{/if}
