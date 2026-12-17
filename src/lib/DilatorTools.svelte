<script lang="ts">
	import { DILATOR_SETS, setInList, withSet, type DilatorSet } from './dilatorSets';
	import { dilatorLabel } from './dilators';
	import { addNextTo, dilatorsUsed, matchBySize, swapDilators, type Side } from './dilatorSwap';
	import Swatch from './Swatch.svelte';
	import type { Dilator, Phase } from './types';

	interface Props {
		phases: Phase[];
		dilators: Dilator[];
		/** The phases that change: the ones from now on. */
		include: (phase: Phase) => boolean;
		/** The schedule changes: here are the new phases, and what to tell the person. */
		onapply: (change: { phases: Phase[]; text: string }) => void;
		/** A set is added to the list of dilators, so there is something to swap to. */
		onaddset: (dilators: Dilator[]) => void;
	}
	let { phases, dilators, include, onapply, onaddset }: Props = $props();

	const used = $derived(dilatorsUsed($state.snapshot(phases), include));
	const usedDilators = $derived(dilators.filter((d) => used.has(d.id)));
	const label = (id: string) => {
		const found = dilators.find((d) => d.id === id);
		return found ? dilatorLabel(found) : 'a dilator';
	};
	const withSize = (d: Dilator) =>
		d.diameterMm ? `${dilatorLabel(d)} · ${d.diameterMm} mm` : dilatorLabel(d);

	// swapping: for each dilator in use, what takes its place ('' keeps it)
	let chosen = $state<Record<string, string>>({});
	const swap = $derived(
		Object.fromEntries(
			Object.entries(chosen).filter(([from, to]) => to && to !== from && used.has(from))
		)
	);
	const swapped = $derived(swapDilators($state.snapshot(phases), swap, include));
	const swapCount = $derived(Object.keys(swap).length);

	/** Adds the set to the list if it is not there yet, and picks the nearest size for each dilator in use. */
	function matchTo(set: DilatorSet) {
		const list = withSet($state.snapshot(dilators), set);
		onaddset(list);
		chosen = matchBySize(
			list.filter((d) => used.has(d.id)),
			setInList(list, set)
		);
	}

	function applySwap() {
		const phasesWord = swapped.changed === 1 ? '1 phase' : `${swapped.changed} phases`;
		const mergedNote =
			swapped.merged > 0 ? ` In ${swapped.merged} of them two dilators became one.` : '';
		onapply({
			phases: swapped.phases,
			text: `Swapped ${swapCount === 1 ? 'a dilator' : `${swapCount} dilators`} in ${phasesWord}.${mergedNote}`
		});
		chosen = {};
	}

	// adding one next to another
	let addId = $state('');
	let side = $state<Side>('after');
	let anchorId = $state('');
	let addMinutes = $state(5);
	let keepLength = $state(true);
	const anchors = $derived(usedDilators.filter((d) => d.id !== addId));
	const added = $derived(
		addId && anchorId
			? addNextTo(
					$state.snapshot(phases),
					addId,
					anchorId,
					side,
					{ minutes: Math.max(1, Math.round(Number(addMinutes)) || 1), keepLength },
					include
				)
			: null
	);

	function applyAdd() {
		if (!added) return;
		const phasesWord = added.added === 1 ? '1 phase' : `${added.added} phases`;
		onapply({
			phases: added.phases,
			text: `Added ${label(addId)} ${side} ${label(anchorId)} in ${phasesWord}.`
		});
		addId = '';
		anchorId = '';
	}
</script>

<details class="tools" data-testid="dilator-tools">
	<summary>
		<span class="label">Mix dilators from different sets</span>
		<span class="hint">
			Swap one dilator for another, or add one before or after another, in the whole schedule.
		</span>
	</summary>

	<div class="body">
		<p class="hint">
			Only the phases from now on change, so the days you have done keep the dilators you really
			used. You can undo it straight after.
		</p>

		<div class="part">
			<span class="label small">Swap</span>
			<p class="hint">
				Pick what takes the place of each dilator you use. Leave it on "keep" to change nothing. If
				two dilators become one in a phase, their minutes are added together.
			</p>
			<div class="matches">
				{#each DILATOR_SETS as set (set.id)}
					<button class="pill" onclick={() => matchTo(set)}>Match sizes to {set.label}</button>
				{/each}
				{#if swapCount > 0}<button class="pill" onclick={() => (chosen = {})}>Clear</button>{/if}
			</div>
			{#each usedDilators as d (d.id)}
				<div class="swap-row">
					<Swatch color={d.color} size={22} />
					<span class="from">
						{withSize(d)}
						<span class="hint">
							in {used.get(d.id)}
							{used.get(d.id) === 1 ? 'phase' : 'phases'}
						</span>
					</span>
					<select
						aria-label="What takes the place of {d.name}"
						value={chosen[d.id] ?? ''}
						onchange={(e) => (chosen[d.id] = e.currentTarget.value)}
					>
						<option value="">keep</option>
						{#each dilators.filter((o) => o.id !== d.id) as option (option.id)}
							<option value={option.id}>{withSize(option)}</option>
						{/each}
					</select>
				</div>
			{/each}
			{#if swapCount > 0}
				<p class="hint">
					Changes {swapped.changed}
					{swapped.changed === 1 ? 'phase' : 'phases'}{#if swapped.merged > 0}, and in {swapped.merged}
						of them two dilators become one{/if}.
				</p>
				<button class="pill strong" onclick={applySwap} disabled={swapped.changed === 0}>
					Swap in {swapped.changed}
					{swapped.changed === 1 ? 'phase' : 'phases'}
				</button>
			{/if}
		</div>

		<div class="part">
			<span class="label small">Add one next to another</span>
			<p class="hint">
				Pick the dilator to add, whether it goes before or after another one, and which one. It goes
				into every phase that uses that dilator, in the right place.
			</p>
			<select aria-label="Dilator to add" data-testid="add-dilator-select" bind:value={addId}>
				<option value="">Choose a dilator to add</option>
				{#each dilators as d (d.id)}
					<option value={d.id}>{withSize(d)}</option>
				{/each}
			</select>
			<div class="add-row">
				<select aria-label="Before or after" bind:value={side}>
					<option value="before">before</option>
					<option value="after">after</option>
				</select>
				<select aria-label="Next to" data-testid="add-next-to-select" bind:value={anchorId}>
					<option value="">Choose a dilator</option>
					{#each anchors as d (d.id)}
						<option value={d.id}>{withSize(d)}</option>
					{/each}
				</select>
			</div>
			<label class="minutes">
				<input
					type="number"
					min="1"
					bind:value={addMinutes}
					aria-label="Minutes for the new dilator"
				/>
				min
			</label>
			<label class="check">
				<input type="checkbox" bind:checked={keepLength} />
				Take the time from {anchorId ? label(anchorId) : 'that dilator'}, so sessions stay as long
				as they were
			</label>
			{#if added}
				<p class="hint">
					{#if added.added > 0}
						Goes into {added.added}
						{added.added === 1 ? 'phase' : 'phases'}, {side}
						{label(anchorId)}.
					{:else}
						No phase from now on uses {label(anchorId)}, or they all have {label(addId)} already.
					{/if}
					{#if added.skipped > 0}
						{added.skipped}
						{added.skipped === 1 ? 'phase has' : 'phases have'} no time to spare on {label(
							anchorId
						)}.
					{/if}
				</p>
				<button class="pill strong" onclick={applyAdd} disabled={added.added === 0}>
					Add to {added.added}
					{added.added === 1 ? 'phase' : 'phases'}
				</button>
			{/if}
		</div>
	</div>
</details>

<style>
	.tools {
		border-top: 1px solid var(--line);
	}
	summary {
		display: grid;
		gap: 0.15rem;
		padding: 0.9rem 1rem;
		cursor: pointer;
	}
	.body {
		display: grid;
		gap: 1.1rem;
		padding: 0 1rem 1rem;
	}
	.part {
		display: grid;
		gap: 0.5rem;
	}
	.matches {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.swap-row {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.4rem 0.6rem;
		align-items: center;
	}
	.swap-row select {
		grid-column: 1 / -1;
	}
	.from {
		display: grid;
	}
	.add-row {
		display: flex;
		gap: 0.5rem;
		align-items: center;
	}
	.add-row select {
		flex: 1;
		min-width: 0;
	}
	.minutes {
		display: flex;
		align-items: center;
		gap: 0.3rem;
	}
	.minutes input {
		width: 4rem;
	}
	.check {
		display: flex;
		gap: 0.5rem;
		align-items: flex-start;
		font-size: 0.9rem;
	}
</style>
