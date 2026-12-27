<script lang="ts">
	import { moved } from '#lib/arrays.ts';
	import { formatShortDate } from '#lib/dates.ts';
	import DilatorSets from '#lib/DilatorSets.svelte';
	import DilatorTools from '#lib/DilatorTools.svelte';
	import { setOf } from '#lib/dilatorSets.ts';
	import { paletteColor } from '#lib/dilators.ts';
	import { firstSessionDate } from '#lib/schedule.ts';
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';
	import type { Phase } from '#lib/types.ts';

	const form = useSettingsForm();
	const draft = form.draft;
	const hasDate = $derived(form.hasDate);
	const firstSession = $derived(hasDate ? firstSessionDate(draft) : null);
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

	let change = $state<{ text: string; before: Phase[] } | null>(null);

	/** Swapping or adding dilators in the whole schedule: the new phases, kept so they can be undone. */
	function applyDilatorChange(result: { phases: Phase[]; text: string }) {
		change = { text: result.text, before: $state.snapshot(draft.phases) };
		draft.phases = result.phases;
	}

	function undoChange() {
		if (!change) return;
		draft.phases = change.before;
		change = null;
	}
</script>

<section class="group">
	<h2 class="group-title">Important dates</h2>
	<div class="panel">
		<label class="item">
			<span class="text label">Day 1 (your surgery date)</span>
			<input
				type="date"
				value={hasDate ? draft.startDate : ''}
				oninput={(e) => form.setStartDate(e.currentTarget.value)}
				aria-label="Surgery date (Day 1)"
			/>
		</label>
		<div class="block intro">
			<p class="hint">
				{#if firstSession}
					First scheduled session:
					<time datetime={firstSession}>{formatShortDate(firstSession, true)}</time>
				{:else if hasDate}
					No sessions scheduled yet.
				{:else}
					Choose a date to see your first session.
				{/if}
			</p>
		</div>
	</div>
</section>

<section class="group">
	<h2 class="group-title">Your dilators</h2>
	<div class="panel">
		<DilatorSets bind:dilators={draft.dilators} bind:phases={draft.phases} include={form.fromNow} />
		<div class="block intro">
			<p class="hint">Use ▲ ▼ to put your dilators in order, smallest first.</p>
		</div>
		{#each draft.dilators as d, di (d.id)}
			{const set = $derived(setOf(d))}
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
</section>

<section class="group">
	<h2 class="group-title">Schedule tools</h2>
	<div class="panel">
		<DilatorTools
			phases={draft.phases}
			dilators={draft.dilators}
			include={form.fromNow}
			onapply={applyDilatorChange}
			onaddset={(list) => (draft.dilators = list)}
		/>
		{#if change}
			<div class="notice" role="status">
				<span>{change.text}</span>
				<button class="pill strong" onclick={undoChange}>Undo</button>
			</div>
		{/if}
	</div>
</section>

<style>
	time {
		white-space: nowrap;
	}
</style>
