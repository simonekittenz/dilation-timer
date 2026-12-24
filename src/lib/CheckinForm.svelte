<script lang="ts">
	import { MAX_MEASURE, MAX_NOTE, type Answers, type CheckinField } from './checkin.ts';

	/** The questions of a check-in. Only what was answered ends up in `answers`; tap an answer again to take it back. */
	let { fields, answers = $bindable({}) }: { fields: CheckinField[]; answers?: Answers } = $props();

	function set(id: string, value: number | string | undefined) {
		const { [id]: _old, ...rest } = answers;
		answers = value === undefined || value === '' ? rest : { ...rest, [id]: value };
	}
	const toggle = (id: string, value: number | string) =>
		set(id, answers[id] === value ? undefined : value);
	/** What was typed in a measure, kept as typed so "5." stays "5." while the answer is the number. */
	let typed = $state<Record<string, string>>({});

	/** "5.5" or "5,5" as a number from 0 to 999 with two decimals; anything else is no answer. */
	function parseMeasure(text: string): number | undefined {
		const clean = text.trim().replace(',', '.');
		if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return undefined;
		const n = Number(clean);
		return n <= MAX_MEASURE ? Math.round(n * 100) / 100 : undefined;
	}
	function type(id: string, text: string) {
		typed[id] = text;
		set(id, parseMeasure(text));
	}
	const shown = (id: string) => {
		const text = typed[id];
		if (text !== undefined && parseMeasure(text) === answers[id]) return text;
		return answers[id] === undefined ? '' : String(answers[id]);
	};
	const stepOf = (unit: string) => (unit === 'in' ? 0.25 : unit === 'cm' ? 0.5 : 1);
	function nudge(field: CheckinField, direction: 1 | -1) {
		const now = answers[field.id];
		const from = typeof now === 'number' ? now : 0;
		const next = Math.round(from * 100 + direction * stepOf(field.unit ?? 'in') * 100) / 100;
		const value = Math.min(MAX_MEASURE, Math.max(0, next));
		typed[field.id] = String(value);
		set(field.id, value);
	}
	const range = (max: number) => Array.from({ length: max + 1 }, (_, n) => n);
</script>

<div class="form">
	{#each fields as field (field.id)}
		<div class="q" role="group" aria-label={field.label}>
			<label
				class="name"
				for={field.kind === 'note' || field.kind === 'measure' ? `ck-${field.id}` : undefined}
			>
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
			{:else if field.kind === 'measure'}
				<div class="measure">
					<button
						type="button"
						class="chip step"
						aria-label={`Less ${field.label}`}
						onclick={() => nudge(field, -1)}
					>
						−
					</button>
					<input
						id={`ck-${field.id}`}
						type="text"
						inputmode="decimal"
						maxlength="6"
						placeholder="0"
						aria-label={`${field.label}, ${field.unit ?? 'in'}`}
						value={shown(field.id)}
						oninput={(e) => type(field.id, e.currentTarget.value)}
					/>
					<button
						type="button"
						class="chip step"
						aria-label={`More ${field.label}`}
						onclick={() => nudge(field, 1)}
					>
						+
					</button>
					<span class="unit">{field.unit ?? 'in'}</span>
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
		container-type: inline-size;
		display: grid;
		gap: 0.9rem;
		width: 100%;
		text-align: left;
	}
	.q {
		grid-template-columns: minmax(0, 1fr);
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
	input:focus-visible,
	textarea:focus-visible {
		outline: 3px solid color-mix(in srgb, var(--accent) 55%, transparent);
		outline-offset: 2px;
	}
	.measure {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}
	.chip.step {
		min-width: 44px;
		padding: 0;
		font-size: 1.2rem;
	}
	.unit {
		font-weight: 800;
		color: var(--muted);
	}
	input {
		width: clamp(60px, 34cqw, 5.5rem);
		min-height: 44px;
		box-sizing: border-box;
		padding: 0 4px;
		border: 2px solid var(--line);
		border-radius: 14px;
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		font-size: 16px;
		text-align: center;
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
