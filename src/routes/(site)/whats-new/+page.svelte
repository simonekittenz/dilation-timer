<script lang="ts">
	import releases from '../../../../static/site/releases.json';

	type Release = { version: string; date: string; items: { title?: string; text: string }[] };

	const list: Release[] = releases;

	const dateFormat = new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});

	function show(iso: string): string {
		return dateFormat.format(new Date(iso));
	}

	const sentence = (title: string) => (/[.!?♡]$/.test(title) ? title : `${title}.`);

	function anchor(version: string): string {
		return `v${version.replaceAll('.', '-')}`;
	}
</script>

<svelte:head>
	<title>What's new · Dilation Timer</title>
	<meta
		name="description"
		content="Everything that's new in Dilation Timer, version by version, newest first."
	/>
</svelte:head>

<section class="intro">
	<h1>What's new ✿</h1>
	<p>
		Every version in the apps and on the web, newest first. These are the same notes you see in
		Settings → About the App → What's new.
	</p>
</section>

<div class="releases">
	{#each list as release (release.version)}
		<section class="card release" aria-labelledby={anchor(release.version)}>
			<h2 id={anchor(release.version)}>Version {release.version}</h2>
			<time datetime={release.date}>{show(release.date)}</time>
			<ul>
				{#each release.items as item (item.text)}
					<li>
						{#if item.title}<strong>{sentence(item.title)}</strong>
						{/if}
						{item.text}
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

<style>
	.intro {
		display: grid;
		gap: 0.7rem;
		max-width: 38rem;
		padding-block: 1rem 1.6rem;
	}
	h1 {
		font-size: clamp(2rem, 7vw, 3rem);
		font-weight: 900;
		line-height: 1.05;
		color: var(--accent-strong);
	}
	.intro p {
		font-size: 1.1rem;
		line-height: 1.5;
	}
	.releases {
		display: grid;
		gap: 1rem;
		max-width: 44rem;
	}
	.release {
		display: grid;
		gap: 0.3rem;
		padding: 1.1rem 1.2rem;
	}
	h2 {
		font-size: 1.4rem;
		font-weight: 900;
		color: var(--accent-strong);
		scroll-margin-top: 5rem;
	}
	time {
		color: var(--muted);
		font-size: 0.9rem;
	}
	ul {
		display: grid;
		gap: 0.6rem;
		margin-top: 0.6rem;
		padding-left: 1.2rem;
		line-height: 1.55;
	}
	strong {
		font-weight: 800;
	}
</style>
