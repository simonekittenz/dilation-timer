<script lang="ts">
	import { DILATOR_SETS, missingFrom, removeSet, withPicked, type DilatorSet } from './dilatorSets';
	import { dilatorsUsed, swapDilators } from './dilatorSwap';
	import { removeSetWithSwap, suggestSwap } from './setRemoval';
	import Swatch from './Swatch.svelte';
	import type { Dilator, Phase } from './types';

	interface Props {
		dilators: Dilator[];
		phases: Phase[];
		/** The phases that change when dilators are swapped: the ones from now on. */
		include: (phase: Phase) => boolean;
	}
	let { dilators = $bindable(), phases = $bindable(), include }: Props = $props();

	const inUse = $derived(new Set(dilatorsUsed($state.snapshot(phases), () => true).keys()));
	const withSize = (d: Dilator) => (d.diameterMm ? `${d.name} · ${d.diameterMm} mm` : d.name);
	const names = (list: Dilator[]) => list.map((d) => d.name).join(', ');
	const inList = (set: DilatorSet) =>
		set.dilators.filter((d) => dilators.some((have) => have.id === d.id)).length;
	/** Which sets you have, for the closed block: "WIH · Soul Source (2 of 6)". */
	const current = $derived(
		DILATOR_SETS.flatMap((set) => {
			const n = inList(set);
			if (n === 0) return [];
			return [
				n === set.dilators.length ? set.label : `${set.label} (${n} of ${set.dilators.length})`
			];
		}).join(' · ')
	);
	const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

	let note = $state<{ text: string; before: { dilators: Dilator[]; phases: Phase[] } } | null>(
		null
	);

	function remember(text: string) {
		note = {
			text,
			before: { dilators: $state.snapshot(dilators), phases: $state.snapshot(phases) }
		};
	}

	function undo() {
		if (!note) return;
		dilators = note.before.dilators;
		phases = note.before.phases;
		note = null;
		removing = null;
	}

	// adding: which of a set's dilators are ticked
	let picks = $state<Record<string, string[]>>({});
	const pickedOf = (set: DilatorSet) => picks[set.id] ?? [];

	function pick(set: DilatorSet, id: string) {
		const now = pickedOf(set);
		picks[set.id] = now.includes(id) ? now.filter((p) => p !== id) : [...now, id];
	}

	function pickAll(set: DilatorSet, missing: Dilator[]) {
		picks[set.id] = pickedOf(set).length === missing.length ? [] : missing.map((d) => d.id);
	}

	function addPicked(set: DilatorSet) {
		const ids = pickedOf(set);
		remember(`Added ${plural(ids.length, 'dilator')} from ${set.label}.`);
		dilators = withPicked($state.snapshot(dilators), set, ids);
		picks[set.id] = [];
	}

	// removing: straight away when no phase uses the set, otherwise with what takes the place of the ones in use
	let removing = $state<string | null>(null);
	let chosen = $state<Record<string, string>>({});
	let alsoDone = $state(true);

	const target = $derived(DILATOR_SETS.find((s) => s.id === removing));
	const stuck = $derived(
		target ? removeSet($state.snapshot(dilators), target, inUse).kept : ([] as Dilator[])
	);
	const staying = $derived(
		target ? dilators.filter((d) => !target.dilators.some((s) => s.id === d.id)) : ([] as Dilator[])
	);
	const suggestion = $derived(suggestSwap($state.snapshot(stuck), $state.snapshot(staying)));
	const swap = $derived(
		Object.fromEntries(
			stuck.flatMap((d) => {
				const to = d.id in chosen ? chosen[d.id] : suggestion[d.id];
				return to ? [[d.id, to]] : [];
			})
		)
	);
	const scope = $derived((phase: Phase) => alsoDone || include(phase));
	const outcome = $derived(
		target
			? removeSetWithSwap($state.snapshot(phases), $state.snapshot(dilators), target, swap, scope)
			: null
	);
	const touched = $derived(swapDilators($state.snapshot(phases), swap, scope));

	function startRemove(set: DilatorSet) {
		const result = removeSet($state.snapshot(dilators), set, inUse);
		if (result.kept.length === 0) {
			remember(`Removed ${set.label}.`);
			dilators = result.dilators;
			return;
		}
		chosen = {};
		alsoDone = true;
		removing = set.id;
	}

	function applyRemove() {
		if (!outcome || !target) return;
		const left =
			outcome.kept.length > 0
				? ` ${names(outcome.kept)} stay${outcome.kept.length === 1 ? 's' : ''}, because days you have done use ${outcome.kept.length === 1 ? 'it' : 'them'}.`
				: '';
		remember(
			`Swapped dilators in ${plural(outcome.changed, 'phase')} and removed ${target.label}.${left}`
		);
		phases = outcome.phases;
		dilators = outcome.dilators;
		removing = null;
	}
</script>

<details class="block sets" data-testid="dilator-sets">
	<summary class="all">
		<span class="who">
			<span class="label">Sets of dilators</span>
			<span class="hint">{current || 'None of the sets yet'}</span>
		</span>
	</summary>
	<p class="hint">
		Open a set to add some or all of its dilators, with their names and sizes filled in, or to
		remove it. Dilators you already have stay as they are. New ones go in by size, and you can move
		them with the ▲ ▼ buttons below.
	</p>

	{#each DILATOR_SETS as set (set.id)}
		{const missing = $derived(missingFrom(dilators, set))}
		{const have = $derived(set.dilators.filter((d) => !missing.some((m) => m.id === d.id)))}
		{const picked = $derived(pickedOf(set))}
		<details class="set" data-set={set.id}>
			<summary>
				<span class="who">
					<strong>{set.label}</strong>
					<span class="hint">{set.blurb}</span>
				</span>
				<span class="hint">{have.length} of {set.dilators.length} in your list</span>
			</summary>

			<div class="body">
				{#if missing.length > 0}
					<label class="tick all">
						<input
							type="checkbox"
							checked={picked.length === missing.length}
							indeterminate={picked.length > 0 && picked.length < missing.length}
							onchange={() => pickAll(set, missing)}
							aria-label="Select all of {set.label}"
						/>
						Select all
					</label>
					{#each missing as d (d.id)}
						<label class="tick">
							<input
								type="checkbox"
								checked={picked.includes(d.id)}
								onchange={() => pick(set, d.id)}
								aria-label={d.name}
							/>
							<Swatch color={d.color} size={18} />
							{withSize(d)}
						</label>
					{/each}
					<button
						class="pill strong"
						disabled={picked.length === 0}
						onclick={() => addPicked(set)}
						aria-label="Add selected from {set.label}"
					>
						Add {picked.length} selected
					</button>
				{:else}
					<p class="hint">All of {set.label} is in your list.</p>
				{/if}

				{#if have.length > 0}
					<p class="hint">In your list: {have.map((d) => d.name).join(', ')}.</p>
					<button class="pill" onclick={() => startRemove(set)} aria-label="Remove {set.label}">
						Remove {set.label}
					</button>
				{/if}

				{#if removing === set.id && outcome}
					<div class="swap" data-testid="remove-swap">
						<span class="label small">Your schedule still uses these</span>
						{#if staying.length === 0}
							<p class="hint">
								There is nothing else in your list for them to become. Add dilators from another set
								first, then remove {set.label}.
							</p>
						{:else}
							<p class="hint">Choose what takes the place of each, then they can go.</p>
							{#each stuck as d (d.id)}
								<div class="swap-row">
									<span class="from"><Swatch color={d.color} size={20} />{withSize(d)}</span>
									<select
										aria-label="What takes the place of {d.name}"
										value={swap[d.id] ?? ''}
										onchange={(e) => (chosen[d.id] = e.currentTarget.value)}
									>
										<option value="">keep {d.name}</option>
										{#each staying as o (o.id)}
											<option value={o.id}>{withSize(o)}</option>
										{/each}
									</select>
								</div>
							{/each}
							<label class="tick">
								<input type="checkbox" bind:checked={alsoDone} />
								Also change the days I have already done, so these can leave my list
							</label>
							<p class="hint">
								Changes {plural(touched.changed, 'phase')}{#if touched.merged > 0}, and in {touched.merged}
									of them two dilators become one, so their minutes are added together{/if}.
								{#if outcome.kept.length > 0}
									{names(outcome.kept)} will stay.
								{/if}
							</p>
							<button class="pill strong" onclick={applyRemove}>
								Swap and remove {set.label}
							</button>
						{/if}
						<button class="pill" onclick={() => (removing = null)}>Cancel</button>
					</div>
				{/if}
			</div>
		</details>
	{/each}

	{#if note}
		<div class="notice" role="status">
			<span>{note.text}</span>
			<button class="pill strong" onclick={undo}>Undo</button>
		</div>
	{/if}
</details>

<style>
	summary.all {
		padding: 0;
	}
	.set {
		border-top: 1px solid var(--line);
	}
	summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem;
		padding: 0.7rem 0;
		cursor: pointer;
	}
	.who {
		display: grid;
	}
	.body {
		display: grid;
		gap: 0.5rem;
		padding: 0 0 0.8rem;
	}
	.tick {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.95rem;
	}
	.tick.all {
		font-weight: 700;
	}
	.swap {
		display: grid;
		gap: 0.5rem;
		padding: 0.8rem;
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--accent-soft) 40%, var(--surface));
	}
	.swap-row {
		display: grid;
		gap: 0.3rem;
	}
	.from {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-weight: 700;
	}
</style>
