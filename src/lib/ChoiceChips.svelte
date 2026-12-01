<script lang="ts" generics="T extends string">
	/**
	 * A few choices shown side by side as tappable chips, for when a dropdown hides the options: one is picked
	 * at a time. `value` that is none of the options (for instance "mixed") leaves every chip unpicked.
	 */
	let {
		value,
		options,
		label,
		onchange
	}: {
		value: string;
		options: { value: T; label: string; icon?: string }[];
		label: string;
		onchange: (value: T) => void;
	} = $props();
</script>

<div class="chips" role="radiogroup" aria-label={label}>
	{#each options as option (option.value)}
		<button
			type="button"
			class="chip"
			role="radio"
			aria-checked={value === option.value}
			onclick={() => onchange(option.value)}
		>
			{#if option.icon}<span class="icon" aria-hidden="true">{option.icon}</span>{/if}
			{option.label}
		</button>
	{/each}
</div>

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
	}
	.chip {
		appearance: none;
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.5rem 0.85rem;
		border: 2px solid var(--line);
		border-radius: 999px;
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		font-size: 0.9rem;
		font-weight: 700;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}
	.chip:active {
		transform: scale(0.97);
	}
	.chip[aria-checked='true'] {
		border-color: var(--accent);
		background: var(--accent-soft);
		color: var(--accent-strong);
		font-weight: 900;
	}
	.chip:focus-visible {
		outline: 3px solid color-mix(in srgb, var(--accent) 55%, transparent);
		outline-offset: 2px;
	}
	.icon {
		font-size: 1rem;
		line-height: 1;
	}
</style>
