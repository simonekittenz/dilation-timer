<script lang="ts">
	import { GITHUB_URL, YOUTUBE_URL } from './links';
</script>

<footer>
	<nav aria-label="More">
		<a href="/privacy">Privacy</a>
		<a href="/terms">Terms</a>
		<a href="/whats-new">What's new</a>
		<a href="/support">Support</a>
		<a href={YOUTUBE_URL} rel="noopener noreferrer">YouTube</a>
		<a href={GITHUB_URL} rel="noopener noreferrer">GitHub</a>
	</nav>
	<p>
		A personal tool, not medical advice. Always follow your own clinic's instructions. Not
		affiliated with or endorsed by WIH International Hospital.
	</p>
</footer>

<style>
	footer {
		display: grid;
		gap: 0.6rem;
		padding-block: 1.6rem 2.4rem;
		border-top: 2px solid var(--line);
		color: var(--muted);
		font-size: 0.9rem;
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem 1.2rem;
	}
	a {
		font-weight: 800;
	}
	p {
		max-width: 40rem;
	}
</style>
