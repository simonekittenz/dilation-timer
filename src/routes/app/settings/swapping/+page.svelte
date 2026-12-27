<script lang="ts">
	import SessionSwitch from '#lib/SessionSwitch.svelte';
	import { describeSwitch, type SmartRow } from '#lib/switchHistory.ts';
	import { store } from '#lib/store.svelte.ts';
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';

	const form = useSettingsForm();
	const draft = form.draft;

	// Smart timer: what is typed for each dilator's own value (minutes), until it is used
	let typed = $state<Record<string, string>>({});
	const minutesOf = (ms: number) => String(Math.round((ms / 60000) * 10) / 10);
	const shownMinutes = (row: SmartRow) =>
		typed[row.label] ?? (row.usualMs !== null ? minutesOf(row.usualMs) : '');
	const day = (ms: number) =>
		new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
	function useMyValue(row: SmartRow) {
		const minutes = Number(String(shownMinutes(row)).replace(',', '.'));
		if (!Number.isFinite(minutes) || minutes <= 0) return;
		draft.swapOverrides = {
			...(draft.swapOverrides ?? {}),
			[row.label]: { ms: Math.round(minutes * 60000), since: Date.now() }
		};
		delete typed[row.label];
	}
	function backToLearning(row: SmartRow) {
		const next = { ...(draft.swapOverrides ?? {}) };
		delete next[row.label];
		draft.swapOverrides = next;
		delete typed[row.label];
	}
</script>

<section class="group">
	<h2 class="group-title">Nudges to swap</h2>
	<div class="panel">
		<SessionSwitch
			label="Swapping countdown and reminder"
			hint={draft.swapCountdown === false
				? 'Off. No countdown or nudging. I just time the swap, for your statistics'
				: 'A quiet window to swap, then I nudge. Off, I just count up how long each swap takes'}
			checked={draft.swapCountdown !== false}
			onchange={(value) => (draft.swapCountdown = value)}
		/>
		{#if draft.swapCountdown === false}
			<SessionSwitch
				nested
				label="Swap timer"
				hint={draft.showSwapTimer === false
					? 'Off. No clock while you swap. The time is still noted for your statistics'
					: 'Show how long the swap has taken'}
				checked={draft.showSwapTimer !== false}
				onchange={(value) => (draft.showSwapTimer = value)}
			/>
		{/if}
	</div>
</section>

{#if draft.swapCountdown !== false}
	<section class="group">
		<h2 class="group-title">Tweak swap times </h2>
		<div class="panel">
			<label class="item">
				<span class="text">
					<span class="label">Minimum switch time</span>
					<span class="hint">
						Minimum minutes to swap before I nudge, excluding what the smart timer adds
					</span>
				</span>
				<input
					type="number"
					min="0"
					step="0.5"
					class="num"
					bind:value={draft.switchWindowMinutes}
				/>
			</label>
		</div>
	</section>

	<section class="group">
		<h2 class="group-title">Smart timer settings</h2>
		<div class="panel" data-testid="smart-timer">
			<SessionSwitch
				label="Smart timer"
				hint={draft.smartTimer === false
					? 'Off. I nudge after the gentle window above, for every dilator, however your swaps go.'
					: 'I learn how long you take to swap to each dilator and nudge after that, never sooner than the window above.'}
				checked={draft.smartTimer !== false}
				onchange={(value) => (draft.smartTimer = value)}
			/>
			<details data-testid="swap-details">
				<summary><span class="label">Detailed swap settings</span></summary>
				<label class="item">
					<span class="text">
						<span class="label">Extra time for a new dilator</span>
						<span class="hint">Extra minutes the first time you use one</span>
					</span>
					<input
						type="number"
						min="0"
						step="0.5"
						class="num"
						bind:value={draft.newDilatorExtraMinutes}
					/>
				</label>
				{#if draft.smartTimer !== false}
					<div class="block">
						<details class="own">
							<summary>Which swaps count?</summary>
							<p class="hint">
								Swaps where you only pressed the button after the nudge, without asking for more
								time, don't count: that's most likely forgetting. The first swap to a dilator
								doesn't count either, since that one is slow on purpose.
							</p>
						</details>
						<ul class="smart">
							{#each store.smartTimerRows as row (row.label)}
								<li data-testid="smart-row">
									<div class="top">
										<span class="name">{row.label}</span>
										<strong>nudge after {describeSwitch(row.nudgeMs)}</strong>
									</div>
									<p class="hint">
										{#if row.state === 'learned'}
											Learned from your last {Math.min(row.samples, 10)} swaps: you usually take {describeSwitch(
												row.usualMs ?? 0
											)}.
										{:else if row.state === 'set'}
											You set {describeSwitch(row.override?.ms ?? 0)} on {day(
												row.override?.since ?? 0
											)}. {row.samples} of {row.needed} swaps since, then I learn from them.
										{:else if row.state === 'set-learned'}
											Started from your {describeSwitch(row.override?.ms ?? 0)} (set {day(
												row.override?.since ?? 0
											)}), now learned from {row.samples} swaps: you usually take {describeSwitch(
												row.usualMs ?? 0
											)}.
										{:else if row.fromAll}
											{row.samples} of {row.needed} swaps so far. Until then I use your usual over all
											dilators,
											{describeSwitch(row.usualMs ?? 0)}.
										{:else}
											{row.samples} of {row.needed} swaps so far. Until then I nudge after the window
											only.
										{/if}
										{#if row.forgotten > 0 && row.state !== 'set'}
											{row.forgotten} where you forgot to press were left out.
										{/if}
									</p>
									{#if row.recent.length}
										<p class="hint">
											Latest swaps: {row.recent.map((ms) => describeSwitch(ms)).join(' · ')}
										</p>
									{/if}
									<details class="own">
										<summary>
											{row.override ? 'Change my own swap time' : 'Set my own swap time'}
										</summary>
										<div class="edit">
											<label>
												<span class="hint">You usually take</span>
												<input
													type="number"
													min="0.5"
													step="0.5"
													class="num"
													value={shownMinutes(row)}
													oninput={(e) => (typed[row.label] = e.currentTarget.value)}
													aria-label={`Usual swap time for ${row.label}, in minutes`}
												/>
												<span class="hint">min</span>
											</label>
											<button class="pill strong" onclick={() => useMyValue(row)}>Use this</button>
											{#if row.override}
												<button class="pill" onclick={() => backToLearning(row)}>
													Back to learning
												</button>
											{/if}
										</div>
										<p class="hint">
											I start from your value and ignore the swaps from before now. New swaps are
											still learned from: once there are {row.needed} of them they take over. I still
											never nudge sooner than the window above.
										</p>
									</details>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
			</details>
		</div>
	</section>
{/if}
