<script lang="ts">
	import {
		MAX_MEASURE,
		MAX_NOTE,
		measureStart,
		measureStep,
		tone,
		type Answers,
		type CheckinField
	} from './checkin.ts';

	/** The questions of a check-in. Only what was answered ends up in `answers`; tap an answer again to take it back. */
	let { fields, answers = $bindable({}) }: { fields: CheckinField[]; answers?: Answers } = $props();

	function set(id: string, value: number | string | undefined) {
		const { [id]: _old, ...rest } = answers;
		answers = value === undefined || value === '' ? rest : { ...rest, [id]: value };
	}
	const toggle = (id: string, value: number | string) =>
		set(id, answers[id] === value ? undefined : value);
	/** One step up or down, from the answer, or from where the measure starts when there is none yet. */
	function nudge(field: CheckinField, direction: 1 | -1) {
		const now = answers[field.id];
		const from = typeof now === 'number' ? now : measureStart(field);
		const next = Math.round((from + direction * measureStep(field)) * 100) / 100;
		set(field.id, Math.min(MAX_MEASURE, Math.max(0, next)));
	}
	const measured = (field: CheckinField) => {
		const now = answers[field.id];
		return typeof now === 'number' ? now : undefined;
	};
	const range = (max: number) => Array.from({ length: max + 1 }, (_, n) => n);
	/** The colour class of an answer's chip, from green at the good end to rose at the other. */
	const toneClass = (field: CheckinField, value: number | string) => {
		const t = tone(field, value);
		return t === null ? undefined : `t${t}`;
	};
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
				<div
					class="chips scale"
					style:--n={(field.max ?? 10) + 1}
					style:--cols={Math.min(6, (field.max ?? 10) + 1)}
				>
					{#each range(field.max ?? 10) as n (n)}
						<button
							type="button"
							class={['chip', 'num', toneClass(field, n)]}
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
							class={['chip', toneClass(field, choice)]}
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
					<button
						type="button"
						id={`ck-${field.id}`}
						class={['chip', 'value', measured(field) === undefined && 'unanswered']}
						aria-pressed={measured(field) !== undefined}
						aria-label={`${field.label}, ${field.unit ?? 'in'}`}
						onclick={() => {
							if (measured(field) === undefined) set(field.id, measureStart(field));
						}}
					>
						<span class="figure">{measured(field) ?? measureStart(field)}</span>
						<span class="unit">{field.unit ?? 'in'}</span>
					</button>
					<button
						type="button"
						class="chip step"
						aria-label={`More ${field.label}`}
						onclick={() => nudge(field, 1)}
					>
						+
					</button>
					{#if measured(field) !== undefined}
						<button
							type="button"
							class="clear"
							aria-label={`Clear ${field.label}`}
							onclick={() => set(field.id, undefined)}
						>
							✕
						</button>
					{/if}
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
	/* a scale's numbers sit in columns: six across, the rest on a second row under the first; one row when there is room */
	.chips.scale {
		display: grid;
		grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
	}
	@container (min-width: 34rem) {
		.chips.scale {
			grid-template-columns: repeat(var(--n), minmax(0, 1fr));
		}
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
	.chip.num {
		width: 100%;
		min-width: 0;
		padding: 0;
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
	/* the tone: green at the good end, rose at the other. The words and numbers still say everything */
	.chip.t0 {
		--tone: 111, 207, 161;
	}
	.chip.t1 {
		--tone: 190, 215, 110;
	}
	.chip.t2 {
		--tone: 255, 196, 100;
	}
	.chip.t3 {
		--tone: 255, 150, 100;
	}
	.chip.t4 {
		--tone: 255, 95, 140;
	}
	.chip.t0,
	.chip.t1,
	.chip.t2,
	.chip.t3,
	.chip.t4 {
		border-color: rgba(var(--tone), 0.7);
		background: linear-gradient(rgba(var(--tone), 0.16), rgba(var(--tone), 0.16)), var(--surface);
	}
	.chip.t0[aria-pressed='true'],
	.chip.t1[aria-pressed='true'],
	.chip.t2[aria-pressed='true'],
	.chip.t3[aria-pressed='true'],
	.chip.t4[aria-pressed='true'] {
		border-color: var(--accent);
		background: linear-gradient(rgba(var(--tone), 0.38), rgba(var(--tone), 0.38)), var(--surface);
		box-shadow: 0 0 0 2px rgba(var(--tone), 0.7);
		color: var(--ink);
		font-weight: 900;
	}
	.chip:focus-visible,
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
	.chip.value {
		min-width: 5.5rem;
		padding: 0 0.9rem;
		font-variant-numeric: tabular-nums;
	}
	.chip.value.unanswered {
		border-style: dashed;
		background: var(--surface);
		color: var(--muted);
		font-weight: 600;
	}
	.chip.value .unit {
		margin-left: 0.25em;
		font-weight: 700;
		color: var(--muted);
	}
	.chip.value[aria-pressed='true'] .figure {
		font-size: 1.1rem;
	}
	.clear {
		appearance: none;
		min-width: 44px;
		min-height: 44px;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--muted);
		font: inherit;
		font-size: 0.9rem;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}
	.clear:focus-visible {
		outline: 3px solid color-mix(in srgb, var(--accent) 55%, transparent);
		outline-offset: 2px;
		border-radius: 999px;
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
