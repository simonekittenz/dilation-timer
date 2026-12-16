<script lang="ts">
	import { moved } from '#lib/arrays.ts';
	import {
		DILATOR_SETS,
		missingFrom,
		removeSet,
		setOf,
		withSet,
		type DilatorSet
	} from '#lib/dilatorSets.ts';
	import { paletteColor } from '#lib/dilators.ts';
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';

	const form = useSettingsForm();
	const draft = form.draft;
	const hasDate = $derived(form.hasDate);
	const inUse = $derived(form.inUse);

	function addDilator() {
		draft.dilators.push({
			id: `d-${crypto.randomUUID().slice(0, 8)}`,
			name: `Dilator ${draft.dilators.length}`,
			color: paletteColor(draft.dilators.length)
		});
	}

	function move(i: number, by: number) {
		draft.dilators = moved($state.snapshot(draft.dilators), i, by);
	}

	let setNote = $state('');

	/** Adds a set's dilators (the ones not in the list yet) among the others, by size. */
	function addSet(set: DilatorSet) {
		draft.dilators = withSet($state.snapshot(draft.dilators), set);
		setNote = '';
	}

	/** Takes out the set's dilators that no phase uses. The ones a phase uses stay, and the note says so. */
	function dropSet(set: DilatorSet) {
		const result = removeSet($state.snapshot(draft.dilators), set, inUse);
		draft.dilators = result.dilators;
		const names = (list: { name: string }[]) => list.map((d) => d.name).join(', ');
		setNote =
			result.kept.length === 0
				? `Removed ${set.label}.`
				: `${result.removed.length === 0 ? 'Nothing was removed' : `Removed ${names(result.removed)}`}. ${names(result.kept)} ${result.kept.length === 1 ? 'is' : 'are'} still in your schedule, so ${result.kept.length === 1 ? 'it stays' : 'they stay'}. Swap ${result.kept.length === 1 ? 'it' : 'them'} for another dilator first (Your schedule, Mix dilators from different sets), then remove ${set.label} again.`;
	}
</script>

<div class="panel">
	<label class="item">
		<span class="text">
			<span class="label">Day 1 (your surgery date)</span>
			<span class="hint">
				The standard WIH program starts with 7 packing days, so dilation typically begins on day 8.
				You can change that under Your schedule.
			</span>
		</span>
		<input
			type="date"
			value={hasDate ? draft.startDate : ''}
			oninput={(e) => form.setStartDate(e.currentTarget.value)}
			aria-label="Surgery date (Day 1)"
		/>
	</label>
	<div class="block" data-testid="dilator-sets">
		<span class="label">Sets of dilators</span>
		<p class="hint">
			Add a set to fill in its names and sizes, or remove one you don't use. Dilators you already
			have stay as they are. The new ones go in by size, and you can move them with the ▲ ▼ buttons
			below.
		</p>
		{#each DILATOR_SETS as set (set.id)}
			{@const missing = missingFrom(draft.dilators, set)}
			{@const have = draft.dilators.some((d) => set.dilators.some((s) => s.id === d.id))}
			<div class="row">
				<span class="grow">
					<strong>{set.label}</strong>
					<span class="hint">{set.blurb}</span>
				</span>
				{#if missing.length > 0}
					<button class="pill strong" onclick={() => addSet(set)} aria-label="Add {set.label}">
						Add {missing.length === set.dilators.length ? 'all' : missing.length}
					</button>
				{:else}
					<span class="hint">✓ in your list</span>
				{/if}
				{#if have}
					<button class="pill" onclick={() => dropSet(set)} aria-label="Remove {set.label}">
						Remove
					</button>
				{/if}
			</div>
		{/each}
		{#if setNote}<p class="hint" role="status">{setNote}</p>{/if}
	</div>
	<div class="block">
		<span class="label">Your dilators</span>
		<p class="hint">
			Set these up once. Phases in your schedule just pick a dilator and a time. Keep them in order,
			smallest first, however you see that (tapered ones can feel smaller than their width). The ▲ ▼
			buttons move one.
		</p>
	</div>
	{#each draft.dilators as d, di (d.id)}
		{@const set = setOf(d)}
		<div class="block dilator">
			<div class="row">
				<input type="color" class="color" bind:value={d.color} aria-label="{d.name} color" />
				<input class="grow" bind:value={d.name} aria-label="Dilator name" />
				<button
					class="pill"
					onclick={() => move(di, -1)}
					disabled={di === 0}
					aria-label="Move {d.name} earlier"
				>
					▲
				</button>
				<button
					class="pill"
					onclick={() => move(di, 1)}
					disabled={di === draft.dilators.length - 1}
					aria-label="Move {d.name} later"
				>
					▼
				</button>
				<button
					class="pill"
					onclick={() => draft.dilators.splice(di, 1)}
					disabled={inUse.has(d.id)}
					title={inUse.has(d.id) ? 'Used in a phase' : 'Remove'}
					aria-label="Remove {d.name}"
				>
					✕
				</button>
			</div>
			{#if set}<span class="hint">{set.label} set</span>{/if}
			<div class="row">
				<input
					class="grow"
					bind:value={d.nickname}
					placeholder="Nickname (optional), e.g. Sunny"
					aria-label="{d.name} nickname"
				/>
				<input
					type="number"
					min="1"
					class="num"
					placeholder="mm"
					bind:value={d.diameterMm}
					aria-label="Diameter in mm"
				/>
				<span class="hint">mm</span>
			</div>
		</div>
	{/each}
	<div class="block actions-row">
		<button class="pill strong" onclick={addDilator}>+ Add dilator</button>
	</div>
</div>
