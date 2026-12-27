<script lang="ts">
	let {
		label,
		hint,
		checked,
		nested = false,
		compact = false,
		testId,
		onchange
	}: {
		label: string;
		hint?: string;
		checked: boolean;
		nested?: boolean;
		compact?: boolean;
		testId?: string;
		onchange: (value: boolean) => void;
	} = $props();

	const description = $props.id();
</script>

<label class={{ indented: nested, compact }}>
	{#if !compact}<span>{label}</span>{/if}
	<input
		data-testid={testId}
		type="checkbox"
		role="switch"
		aria-label={label}
		aria-describedby={hint ? description : undefined}
		{checked}
		onchange={(e) => onchange(e.currentTarget.checked)}
	/>
	{#if hint}<small id={description}>{hint}</small>{/if}
</label>

<style>
	label {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.25rem 0.6rem;
		min-height: 44px;
		padding: 0.4rem var(--inset, 0px);
		font-weight: 800;
		overflow-wrap: anywhere;
		cursor: pointer;
	}
	:global(.panel) > label {
		--inset: 1.1rem;
		padding-block: 0.9rem;
		font-weight: 700;
	}
	.indented {
		padding-inline-start: calc(var(--inset, 0px) + 1rem);
	}
	.compact {
		grid-template-columns: auto;
		flex: none;
	}
	small {
		grid-column: 1 / -1;
		font-size: 0.82rem;
		font-weight: 500;
		color: var(--muted);
	}
	input {
		appearance: none;
		width: 46px;
		height: 26px;
		margin: 0;
		padding: 3px;
		border: 0;
		border-radius: 99px;
		background: var(--muted);
		cursor: pointer;
	}
	input::before {
		content: '';
		display: block;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--accent-ink);
	}
	input:checked {
		background: var(--accent-strong);
	}
	input:checked::before {
		transform: translateX(20px);
	}
	input:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 3px;
	}
	@media (forced-colors: active) {
		input {
			appearance: auto;
		}
		input::before {
			display: none;
		}
	}
</style>
