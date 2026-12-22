<script lang="ts">
	let { src, alt }: { src: string; alt: string } = $props();
</script>

<div class="phone">
	<img {src} {alt} width="880" height="1912" />
</div>

<style>
	.phone {
		background: #1c1b20;
		border-radius: 2.4rem;
		padding: 0.4rem;
		box-shadow:
			0 28px 44px -22px rgba(107, 42, 80, 0.5),
			0 0 0 2px rgba(0, 0, 0, 0.1);
	}
	img {
		display: block;
		width: 100%;
		height: auto;
		border-radius: 2rem;
	}
</style>
