<script lang="ts">
	import { MAX_NOTE, type Answers, type CheckinField } from './checkin.ts';

	/** The questions of a check-in. Only what was answered ends up in `answers`; tap an answer again to take it back. */
	let { fields, answers = $bindable({}) }: { fields: CheckinField[]; answers?: Answers } = $props();

	function set(id: string, value: number | string | undefined) {
		const { [id]: _old, ...rest } = answers;
		answers = value === undefined || value === '' ? rest : { ...rest, [id]: value };
	}
	const toggle = (id: string, value: number | string) =>
		set(id, answers[id] === value ? undefined : value);
	const range = (max: number) => Array.from({ length: max + 1 }, (_, n) => n);
</script>

<div class="form">
	{#each fields as field (field.id)}
		<div class="q" role="group" aria-label={field.label}>
			<label class="name" for={field.kind === 'note' ? `ck-${field.id}` : undefined}>
				{field.label}
			</label>
			{#if field.kind === 'scale'}
				<div class="chips">
					{#each range(field.max ?? 10) as n (n)}
						<button
							type="button"
							class="chip num"
							aria-pressed={answers[field.id] === n}
							aria-label={`${field.label} ${n}`}
							onclick={() => toggle(field.id, n)}
						>
							{n}
						</button>
					{/each}
				</div>
			{:else if field.kind === 'choice'}
				<div class="chips">
					{#each field.choices ?? [] as choice (choice)}
						<button
							type="button"
							class="chip"
							aria-pressed={answers[field.id] === choice}
							aria-label={`${field.label} ${choice}`}
							onclick={() => toggle(field.id, choice)}
						>
							{choice}
						</button>
					{/each}
				</div>
			{:else}
				<textarea
					id={`ck-${field.id}`}
					rows="2"
					maxlength={MAX_NOTE}
					placeholder="Anything you noticed?"
					value={String(answers[field.id] ?? '')}
					oninput={(e) => set(field.id, e.currentTarget.value)}></textarea>
			{/if}
		</div>
	{/each}
</div>

<style>
	.form {
		display: grid;
		gap: 0.9rem;
		width: 100%;
		text-align: left;
	}
	.q {
		display: grid;
		gap: 0.35rem;
	}
	.name {
		font-size: 0.9rem;
		font-weight: 800;
		color: var(--ink);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.chip {
		appearance: none;
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding: 0 0.85rem;
		border: 2px solid var(--line);
		border-radius: 999px;
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		font-size: 0.95rem;
		font-weight: 700;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}
	/* a scale's numbers share the row: six on top, five below on the narrowest phones */
	.chip.num {
		padding: 0;
		flex: 1 0 2.75rem;
		max-width: 3.4rem;
	}
	.chip:active {
		transform: scale(0.96);
	}
	.chip[aria-pressed='true'] {
		border-color: var(--accent);
		background: var(--accent-soft);
		color: var(--accent-strong);
		font-weight: 900;
	}
	.chip:focus-visible,
	textarea:focus-visible {
		outline: 3px solid color-mix(in srgb, var(--accent) 55%, transparent);
		outline-offset: 2px;
	}
	textarea {
		width: 100%;
		box-sizing: border-box;
		padding: 0.6rem 0.8rem;
		border: 2px solid var(--line);
		border-radius: 14px;
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		font-size: 16px;
		resize: vertical;
	}
</style>
