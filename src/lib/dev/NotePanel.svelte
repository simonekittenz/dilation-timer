<script lang="ts">
	import type { Scenario } from '#lib/scenarios.ts';
	import { describeElement, highlight, sourceOf, startPointing } from './annotate';
	import type { Note, NoteElement, NoteSource } from './notes';
	import { addNote, removeNote, setNoteStatus } from './notesApi';

	interface Props {
		scenario: Scenario;
		/** The phone the scenario is shown in. */
		frame: () => HTMLIFrameElement | null;
		notes: Note[];
		/** Something was added, changed or removed. */
		onchange: () => void;
	}
	let { scenario, frame, notes, onchange }: Props = $props();

	let stopPointing: (() => void) | null = $state(null);
	let picked = $state<{ element: NoteElement | null; source: NoteSource | null } | null>(null);
	let text = $state('');
	let busy = $state(false);
	let problem = $state('');

	const doc = () => frame()?.contentDocument ?? null;
	const open = $derived(notes.filter((n) => n.status === 'open'));
	const done = $derived(notes.filter((n) => n.status === 'done'));

	/** The element a note was left on, if it is still on the screen. */
	function find(note: Note): Element | null {
		try {
			return note.element ? (doc()?.querySelector(note.element.selector) ?? null) : null;
		} catch {
			return null;
		}
	}

	function toggle() {
		if (stopPointing) {
			stopPointing();
			stopPointing = null;
			return;
		}
		const d = doc();
		if (!d) return;
		stopPointing = startPointing(d, (el) => {
			stopPointing?.();
			stopPointing = null;
			picked = { element: describeElement(el), source: sourceOf(el) };
			highlight(d, el);
		});
	}

	function cancel() {
		const d = doc();
		if (d) highlight(d, null);
		picked = null;
		text = '';
		problem = '';
	}

	async function save() {
		if (!picked) return;
		busy = true;
		problem = '';
		try {
			await addNote({ scenario: scenario.id, text, ...picked });
			cancel();
			onchange();
		} catch (error) {
			problem = error instanceof Error ? error.message : 'That did not save.';
		} finally {
			busy = false;
		}
	}

	async function change(action: () => Promise<unknown>) {
		try {
			await action();
		} finally {
			onchange();
		}
	}

	const what = (e: NoteElement | null) =>
		e ? `${e.tag}${e.text ? ` “${e.text}”` : ''}` : 'the whole screen';
</script>

<section>
	<h3>Notes on this screen</h3>

	{#if picked}
		<form
			onsubmit={(e) => {
				e.preventDefault();
				void save();
			}}
		>
			<p class="what">
				{what(picked.element)}
				{#if picked.source}<code>{picked.source.file}:{picked.source.line}</code>{/if}
			</p>
			<!-- svelte-ignore a11y_autofocus -->
			<textarea bind:value={text} rows="3" placeholder="What should change?" autofocus></textarea>
			<div class="row">
				<button type="submit" class="primary" disabled={busy || text.trim() === ''}>
					Save note
				</button>
				<button type="button" onclick={cancel}>Cancel</button>
			</div>
			{#if problem}<p class="problem">{problem}</p>{/if}
		</form>
	{:else}
		<div class="row">
			<button type="button" class={{ on: stopPointing }} onclick={toggle}>
				{stopPointing ? 'Stop pointing' : '👆 Point at something'}
			</button>
			<button type="button" onclick={() => (picked = { element: null, source: null })}>
				Note on the whole screen
			</button>
		</div>
		{#if stopPointing}
			<p class="hint">Click something in the phone. Nothing you click gets pressed.</p>
		{/if}
	{/if}

	{#if open.length}
		<ul>
			{#each open as note (note.id)}
				<li
					onmouseenter={() => {
						const d = doc();
						if (d) highlight(d, find(note), '#ff9f1c');
					}}
					onmouseleave={() => {
						const d = doc();
						if (d) highlight(d, null);
					}}
				>
					<p>{note.text}</p>
					<p class="meta">
						{what(note.element)}
						{#if note.source}<code>{note.source.file}:{note.source.line}</code>{/if}
					</p>
					<div class="row">
						<button type="button" onclick={() => change(() => setNoteStatus(note.id, 'done'))}>
							Done ✓
						</button>
						<button type="button" onclick={() => change(() => removeNote(note.id))}>Delete</button>
					</div>
				</li>
			{/each}
		</ul>
	{/if}

	{#if done.length}
		<details>
			<summary>{done.length} done</summary>
			<ul>
				{#each done as note (note.id)}
					<li class="done">
						<p>{note.text}</p>
						<div class="row">
							<button type="button" onclick={() => change(() => setNoteStatus(note.id, 'open'))}>
								Open again
							</button>
							<button type="button" onclick={() => change(() => removeNote(note.id))}>
								Delete
							</button>
						</div>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</section>

<style>
	section {
		margin-top: 1rem;
	}
	h3 {
		margin: 0 0 0.5rem;
		font-size: 0.9rem;
		color: var(--muted, #8a6a7a);
	}
	.row {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	button {
		padding: 0.35rem 0.8rem;
		border: 2px solid var(--line, #ffd1e6);
		border-radius: 999px;
		background: var(--surface, #fff);
		font: inherit;
		font-size: 0.85rem;
		font-weight: 800;
		color: var(--accent-strong, #ff4f9a);
		cursor: pointer;
	}
	button.on,
	button.primary {
		background: var(--accent-strong, #ff4f9a);
		color: #fff;
		border-color: var(--accent-strong, #ff4f9a);
	}
	button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	textarea {
		width: 100%;
		box-sizing: border-box;
		margin: 0.4rem 0;
		padding: 0.5rem;
		border: 2px solid var(--line, #ffd1e6);
		border-radius: 10px;
		font: inherit;
		font-size: 16px;
	}
	.what,
	.meta,
	.hint {
		margin: 0.3rem 0;
		font-size: 0.85rem;
		color: var(--muted, #8a6a7a);
	}
	.problem {
		color: #c0392b;
		font-size: 0.85rem;
	}
	code {
		font-size: 0.75rem;
		word-break: break-all;
	}
	ul {
		margin: 0.8rem 0 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 0.5rem;
	}
	li {
		padding: 0.6rem 0.7rem;
		border: 1px solid var(--line, #ffd1e6);
		border-radius: 12px;
	}
	li p {
		margin: 0;
	}
	li .meta {
		margin: 0.25rem 0 0.5rem;
	}
	li.done {
		opacity: 0.65;
	}
	details {
		margin-top: 0.8rem;
		font-size: 0.85rem;
	}
</style>
