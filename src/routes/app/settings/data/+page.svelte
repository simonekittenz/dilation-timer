<script lang="ts">
	import { backupFileName, createBackup, describeBackup, parseBackup } from '#lib/backup.ts';
	import { ask } from '#lib/dialog.svelte.ts';
	import { saveTextFile } from '#lib/files.ts';
	import { isNative } from '#lib/platform.ts';
	import { useSettingsForm } from '#lib/settingsForm.svelte.ts';
	import { store } from '#lib/store.svelte.ts';
	import { canShareReports } from '#lib/telemetry.ts';

	const form = useSettingsForm();

	const places = $derived(store.syncPlaces);
	const placeLabel = $derived(places.find((p) => p.id === store.sync.provider)?.label ?? '');
	const syncedAt = $derived(
		store.sync.lastAt
			? new Date(store.sync.lastAt).toLocaleString(undefined, {
					day: 'numeric',
					month: 'short',
					hour: '2-digit',
					minute: '2-digit'
				})
			: ''
	);
	async function undoSync() {
		const yes = await ask({
			title: 'Undo the last sync?',
			message:
				'Your history and settings go back to how this phone had them before that sync, and syncing turns off.',
			confirmLabel: 'Yes, undo it',
			cancelLabel: 'Keep it',
			danger: true
		});
		if (yes && !store.sync.busy && store.undoLastSync()) form.reload();
	}

	let backupNote = $state<{ kind: 'ok' | 'error'; text: string } | null>(null);

	async function saveBackup() {
		const backup = createBackup($state.snapshot(store.settings), $state.snapshot(store.log));
		try {
			const result = await saveTextFile(backupFileName(), JSON.stringify(backup, null, 2));
			backupNote =
				result === 'cancelled'
					? null
					: { kind: 'ok', text: 'Backup saved. Keep the file somewhere safe ♡' };
		} catch {
			backupNote = { kind: 'error', text: "Couldn't save the backup. Please try again." };
		}
	}

	async function restoreBackup(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		input.value = ''; // so choosing the same file again still works
		if (!file) return;
		const parsed = parseBackup(await file.text());
		if (!parsed.ok) {
			backupNote = { kind: 'error', text: parsed.error };
			return;
		}
		const yes = await ask({
			title: 'Replace everything with this backup?',
			message: `${describeBackup(parsed)}\n\nThis can't be undone.`,
			confirmLabel: 'Yes, restore it',
			cancelLabel: 'Cancel',
			danger: true
		});
		if (!yes) return;
		const result = store.restoreBackup(parsed);
		if (!result.ok) {
			backupNote = { kind: 'error', text: result.error };
			return;
		}
		form.reload();
		backupNote = { kind: 'ok', text: 'Restored ✓ Your history and settings are back.' };
	}
</script>

<div class="panel">
	<div class="block">
		<span class="label">Back up your data 💾</span>
		<p class="hint">
			Save a copy of your history and settings before you switch phones or move to the app.
		</p>
		<div class="actions-row">
			<button class="pill strong" onclick={saveBackup}>💾 Save backup</button>
			<label class="pill file">
				📂 Restore backup
				<input type="file" accept="application/json,.json" onchange={restoreBackup} />
			</label>
		</div>
		{#if backupNote}
			<p class="hint note-{backupNote.kind}" role="status">{backupNote.text}</p>
		{/if}
	</div>
	{#if places.length > 0}
		<div class="block" data-testid="sync">
			<span class="label">Sync between your phones ☁️</span>
			<p class="hint">
				Choose the same service and account on each device. You can sync with one service at a time.
				Turn off sync to change services.
			</p>
			{#if store.sync.provider}
				<p class="hint">
					On, with {placeLabel}. Your history and schedule follow you between devices. Volume,
					sounds and reminders stay on each device.{syncedAt ? ` Last synced ${syncedAt}.` : ''}
				</p>
				<div class="actions-row">
					<button class="pill strong" disabled={store.sync.busy} onclick={() => store.syncNow()}>
						Sync now
					</button>
					<button class="pill" disabled={store.sync.busy} onclick={() => store.stopSync()}>
						Turn off
					</button>
					{#if store.sync.canUndo}
						<button class="pill" disabled={store.sync.busy} onclick={undoSync}>
							Undo the last sync
						</button>
					{/if}
				</div>
			{:else}
				<p class="hint">
					Your history and schedule sync through your own account. I never see it, and this device
					keeps a copy before anything changes.
				</p>
				<div class="actions-row">
					{#each places as place (place.id)}
						<button
							class="pill strong"
							disabled={store.sync.busy}
							onclick={() => store.startSync(place.id)}
						>
							Turn on sync with {place.label}
						</button>
					{/each}
				</div>
			{/if}
			{#if store.sync.note}<p class="hint" role="status">{store.sync.note}</p>{/if}
		</div>
	{/if}
	{#if !isNative()}
		<a class="item link" href="/get">
			<span class="text">
				<span class="label">Get the iPhone or Android app</span>
				<span class="hint">or see what the web version can't do</span>
			</span>
			<span aria-hidden="true">→</span>
		</a>
	{/if}
</div>

{#if canShareReports()}
	<div class="panel" data-testid="diagnostics">
		<div class="block">
			<span class="label">Help me fix bugs 🔧</span>
			<label class="item">
				<span class="text">
					<span class="label">Share errors and basic counts</span>
					<span class="hint">
						{#if form.draft.diagnostics !== false}
							On by default. I get error messages and counts like “a session finished”, with details
							like your phone model and screen size. Never your history, schedule, dates or notes.
						{:else}
							Off. Nothing is sent.
						{/if}
					</span>
				</span>
				<input
					type="checkbox"
					class="toggle"
					checked={form.draft.diagnostics !== false}
					onchange={(e) => (form.draft.diagnostics = e.currentTarget.checked)}
					aria-label="Share errors and basic counts"
					data-testid="diagnostics-toggle"
				/>
			</label>
			<a class="hint" href="/app/settings/privacy">What's sent</a>
		</div>
	</div>
{/if}
