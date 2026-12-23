<script lang="ts">
	import ChoiceChips from '#lib/ChoiceChips.svelte';
	import {
		MAX_FIELDS,
		READY_MADE,
		checkinOf,
		isReadyMade,
		newField,
		type CheckinField,
		type CheckinKind
	} from '#lib/checkin.ts';
	import { ask } from '#lib/dialog.svelte.ts';
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';

	const form = useSettingsForm();
	const draft = form.draft;

	const checkin = $derived(checkinOf(draft));
	const full = $derived(checkin.fields.length >= MAX_FIELDS);
	const unnamed = $derived(checkin.fields.some((f) => !f.label.trim()));
	const clashing = $derived(
		checkin.fields.some((f) => {
			const words = (f.choices ?? []).map((c) => c.trim());
			return words.some((c) => !c) || new Set(words).size < words.length;
		})
	);

	function setOn(on: boolean) {
		draft.checkin = { ...checkin, on };
	}

	function change(id: string, next: (field: CheckinField) => CheckinField) {
		draft.checkin = {
			...checkin,
			fields: checkin.fields.map((f) => (f.id === id ? next(f) : f))
		};
	}

	function setKind(field: CheckinField, kind: 'scale' | 'choice' | 'measure') {
		if (field.kind === kind) return;
		change(field.id, ({ id, label, on }) => {
			if (kind === 'scale') return { id, label, on, kind, max: 10 };
			if (kind === 'measure') return { id, label, on, kind, unit: 'in' };
			return {
				id,
				label,
				on,
				kind,
				choices:
					field.id === 'insertion' || field.id === 'removal'
						? ['Easy', 'OK', 'Hard']
						: ['No', 'Yes']
			};
		});
	}

	function setChoice(field: CheckinField, at: number, text: string) {
		change(field.id, (f) => ({
			...f,
			choices: (f.choices ?? []).map((c, i) => (i === at ? text : c))
		}));
	}

	function addChoice(field: CheckinField) {
		const have = field.choices ?? [];
		let n = have.length + 1;
		while (have.includes(`Answer ${n}`)) n += 1;
		change(field.id, (f) => ({ ...f, choices: [...have, `Answer ${n}`] }));
	}

	function removeChoice(field: CheckinField, at: number) {
		change(field.id, (f) => ({ ...f, choices: (f.choices ?? []).filter((_, i) => i !== at) }));
	}

	function addField(kind: CheckinKind) {
		if (full) return;
		draft.checkin = { ...checkin, fields: [...checkin.fields, newField(kind)] };
	}

	async function remove(field: CheckinField) {
		const yes = await ask({
			title: `Remove "${field.label}"?`,
			message: 'Past answers stay in your history, but they no longer show in the charts.',
			confirmLabel: 'Yes, remove it',
			cancelLabel: 'Keep it',
			danger: true
		});
		if (!yes) return;
		draft.checkin = { ...checkin, fields: checkin.fields.filter((f) => f.id !== field.id) };
	}

	const original = (field: CheckinField) => READY_MADE.find((f) => f.id === field.id);
	function changed(field: CheckinField) {
		const was = original(field);
		if (!was) return false;
		return (
			field.label !== was.label ||
			field.kind !== was.kind ||
			field.max !== was.max ||
			field.unit !== was.unit ||
			JSON.stringify(field.choices) !== JSON.stringify(was.choices)
		);
	}
	function putBack(field: CheckinField) {
		const was = original(field);
		if (was) change(field.id, (f) => ({ ...structuredClone(was), on: f.on }));
	}

	const kinds = [
		{ value: 'scale', label: 'A rating' },
		{ value: 'choice', label: 'Pick one' },
		{ value: 'measure', label: 'A measurement' }
	] as const;
	const units = [
		{ value: 'in', label: 'inches' },
		{ value: 'cm', label: 'cm' },
		{ value: 'mm', label: 'mm' }
	];
	const tops = [
		{ value: '5', label: '0–5' },
		{ value: '10', label: '0–10' }
	];
</script>

<div class="panel">
	<label class="item">
		<span class="text">
			<span class="label">Ask after each session</span>
			<span class="hint">
				{#if checkin.on}
					A few quick questions when you finish. Skip any time. Stays on your phone.
				{:else}
					Off. Nothing is asked
				{/if}
			</span>
		</span>
		<input
			type="checkbox"
			class="toggle"
			checked={checkin.on}
			onchange={(e) => setOn(e.currentTarget.checked)}
			aria-label="Ask after each session"
		/>
	</label>
</div>
<p class="hint intro">
	For looking back on how you're healing, and for showing your care team. It's a personal record,
	not medical advice.
</p>

{#if checkin.on}
	<h2 class="group-title">Your questions</h2>
	<div class="panel q">
		{#each checkin.fields as field (field.id)}
			<div class={['block', { dim: !field.on }]} data-testid="checkin-field">
				<div class="item-head">
					<input
						class="grow"
						type="text"
						maxlength="40"
						value={field.label}
						oninput={(e) => change(field.id, (f) => ({ ...f, label: e.currentTarget.value }))}
						aria-label="Question name"
					/>
					<input
						type="checkbox"
						class="toggle"
						checked={field.on}
						onchange={(e) => change(field.id, (f) => ({ ...f, on: e.currentTarget.checked }))}
						aria-label={`Ask "${field.label}"`}
					/>
				</div>

				{#if field.kind !== 'note'}
					<ChoiceChips
						label="What kind of answer"
						value={field.kind}
						options={[...kinds]}
						onchange={(kind) => setKind(field, kind)}
					/>
				{/if}

				{#if field.kind === 'scale'}
					<div class="row">
						<span class="hint">Top number</span>
						<ChoiceChips
							label="Top number"
							value={String(field.max ?? 10)}
							options={tops}
							onchange={(max) => change(field.id, (f) => ({ ...f, max: Number(max) }))}
						/>
					</div>
				{:else if field.kind === 'measure'}
					<div class="row">
						<span class="hint">Unit</span>
						<ChoiceChips
							label="Unit"
							value={field.unit ?? 'in'}
							options={units}
							onchange={(unit) => change(field.id, (f) => ({ ...f, unit }))}
						/>
					</div>
					<div class="row">
						<span class="hint">Other unit</span>
						<input
							class="grow"
							type="text"
							maxlength="8"
							value={field.unit ?? 'in'}
							oninput={(e) => {
								const unit = e.currentTarget.value.trim();
								if (unit) change(field.id, (f) => ({ ...f, unit }));
							}}
							onblur={(e) => (e.currentTarget.value = field.unit ?? 'in')}
							aria-label="Unit"
						/>
					</div>
				{:else if field.kind === 'choice'}
					<div class="stack">
						<span class="hint">Answers, from lowest to highest</span>
						{#each field.choices ?? [] as choice, at (at)}
							<div class="row">
								<input
									class="grow"
									type="text"
									maxlength="24"
									value={choice}
									oninput={(e) => setChoice(field, at, e.currentTarget.value)}
									aria-label={`Answer ${at + 1}`}
								/>
								<button
									class="pill"
									onclick={() => removeChoice(field, at)}
									disabled={(field.choices?.length ?? 0) <= 2}
									aria-label={`Remove answer ${at + 1}`}
								>
									×
								</button>
							</div>
						{/each}
						<div class="row">
							<button
								class="pill"
								onclick={() => addChoice(field)}
								disabled={(field.choices?.length ?? 0) >= 6}
							>
								Add an answer
							</button>
						</div>
					</div>
				{/if}

				{#if changed(field) || !isReadyMade(field)}
					<div class="row">
						{#if changed(field)}
							<button class="pill" onclick={() => putBack(field)}>Put back to how it was</button>
						{/if}
						{#if !isReadyMade(field)}
							<button class="pill" onclick={() => remove(field)}>Remove</button>
						{/if}
					</div>
				{/if}
			</div>
		{/each}
	</div>
	{#if unnamed}
		<p class="hint bad intro">Give every question a name so I can save.</p>
	{:else if clashing}
		<p class="hint bad intro">Each answer needs its own words.</p>
	{/if}

	<h2 class="group-title add">Add your own question</h2>
	<div class="panel">
		<div class="block">
			<div class="row">
				<button class="pill" onclick={() => addField('scale')} disabled={full}>A rating</button>
				<button class="pill" onclick={() => addField('choice')} disabled={full}>Pick one</button>
				<button class="pill" onclick={() => addField('measure')} disabled={full}>
					A measurement
				</button>
				<button class="pill" onclick={() => addField('note')} disabled={full}>A note</button>
			</div>
			{#if full}
				<p class="hint">
					That's {MAX_FIELDS} questions, the most I can hold. Remove one to add another.
				</p>
			{/if}
		</div>
	</div>
{/if}

<style>
	.intro {
		margin: 0.7rem 0.4rem 0;
	}
	.add {
		margin-top: 1.6rem;
	}
	.q .dim {
		opacity: 0.6;
	}
	.block .pill {
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
	:global(.settings) .panel.q input[type='text'] {
		min-height: 2.75rem;
		padding: 0.4rem 0.8rem;
		border-radius: 14px;
		color: var(--ink);
		font-size: 1rem;
		outline: none;
	}
</style>
