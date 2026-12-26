<script lang="ts">
	import { dialog } from './dialog.svelte';
	import Mascot from './Mascot.svelte';

	const open = $derived(dialog.current);
	const stale = $derived(open?.stillRelevant?.() === false);
	// Settle the pending question even if the session ended without a tap.
	$effect(() => {
		if (stale) dialog.answer(false);
	});
	let safeButton: HTMLButtonElement | undefined = $state();
	// the friendly answer has the focus, so Enter never confirms something destructive by accident
	$effect(() => {
		if (open) safeButton?.focus();
	});
</script>

<svelte:window onkeydown={(e) => open && e.key === 'Escape' && dialog.answer(false)} />

{#if open}
	<div class="backdrop" role="presentation" onclick={() => dialog.answer(false)}>
		<div
			class="card"
			role="alertdialog"
			aria-modal="true"
			aria-labelledby="dialog-title"
			aria-describedby={open.message ? 'dialog-message' : undefined}
			tabindex="-1"
			onclick={(e) => e.stopPropagation()}
			onkeydown={() => {}}
		>
			<div class="friend"><Mascot size={64} /></div>
			<h2 id="dialog-title">{open.title}</h2>
			{#if open.message}<p id="dialog-message">{open.message}</p>{/if}
			<div class={['buttons', { danger: open.danger }]}>
				<button class="btn yes" onclick={() => dialog.answer(true)}>
					{open.confirmLabel ?? 'Yes'}
				</button>
				<button class="btn no" bind:this={safeButton} onclick={() => dialog.answer(false)}>
					{open.cancelLabel ?? 'Cancel'}
				</button>
				{#if open.alternative}
					<button class="btn ghost" onclick={() => dialog.answer('alternative')}>
						{open.alternative.label}
					</button>
				{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: 80;
		display: grid;
		place-items: center;
		padding: 1rem;
		background: rgba(60, 30, 50, 0.4);
		animation: fade 0.15s ease-out;
	}
	@supports (color: color-mix(in srgb, red, blue)) {
		.backdrop {
			background: color-mix(in srgb, var(--ink) 40%, transparent);
		}
	}
	.card {
		width: min(380px, 100%);
		max-height: 92dvh;
		overflow-y: auto;
		display: grid;
		justify-items: center;
		gap: 0.6rem;
		padding: 1.3rem 1.2rem 1.2rem;
		border-radius: 28px;
		border: 2px solid var(--accent);
		background: var(--surface);
		box-shadow:
			0 6px 0 var(--line),
			var(--shadow);
		text-align: center;
		outline: none;
		animation: pop 0.22s ease-out;
	}
	h2 {
		font-size: 1.25rem;
		font-weight: 900;
		color: var(--accent-strong);
	}
	p {
		white-space: pre-line;
		font-size: 0.95rem;
		color: var(--muted);
	}
	.buttons {
		display: grid;
		gap: 0.5rem;
		width: 100%;
		margin-top: 0.4rem;
	}
	@media (max-height: 480px) {
		.friend {
			display: none;
		}
		.card {
			width: min(540px, 100%);
			padding: 0.75rem;
			gap: 0.3rem;
		}
		.buttons {
			grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
		}
		.buttons .btn {
			padding: 0.65rem 0.25rem;
		}
	}
	/* a question that is just a question: the answer you asked for is the big button */
	.buttons:not(.danger) .no {
		order: 2;
		background: var(--surface);
		color: var(--accent-strong);
		border: 2px solid var(--accent-soft);
		box-shadow: none;
	}
	/* something that cannot be undone: staying safe is the big button, doing it is the quiet one */
	.buttons.danger .yes {
		order: 2;
		background: var(--surface);
		color: var(--warn);
		border: 2px solid var(--accent-soft);
		box-shadow: none;
	}
	.buttons .btn:focus-visible {
		outline: 3px solid var(--accent-strong);
		outline-offset: 3px;
	}
	@keyframes pop {
		from {
			transform: scale(0.9);
			opacity: 0;
		}
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	:global(html.calm) .card,
	:global(html.calm) .backdrop {
		animation: none;
	}
</style>
