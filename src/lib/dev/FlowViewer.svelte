<script lang="ts">
	import {
		Background,
		Controls,
		MarkerType,
		SvelteFlow,
		type Edge,
		type Node
	} from '@xyflow/svelte';
	import '@xyflow/svelte/style.css';
	import {
		EDGES,
		LANES,
		NODES,
		type FlowEdge,
		type FlowNode as FlowNodePlace
	} from '#lib/flows.ts';
	import { getScenario } from '#lib/scenarios.ts';
	import FlowNode from './FlowNode.svelte';
	import LaneLabel from './LaneLabel.svelte';
	import NotePanel from './NotePanel.svelte';
	import type { Note } from './notes';
	import { listNotes } from './notesApi';
	import RoutedEdge from './RoutedEdge.svelte';
	import { COL, ROW, route } from './routing';

	const PHONE = { width: 440, height: 880 };

	const nodeTypes = { screen: FlowNode, lane: LaneLabel };
	const edgeTypes = { routed: RoutedEdge };
	const place = new Map<string, FlowNodePlace>(NODES.map((n) => [n.scenario, n]));
	const titleOf = (id: string) => getScenario(id)?.title ?? id;
	const srcOf = (id: string) => {
		const s = getScenario(id);
		return s ? `${s.path}?scenario=${s.id}` : '';
	};

	/** Which sides of the two boxes an arrow joins: straight on to a neighbour, round below otherwise. */
	function sides(edge: FlowEdge): [source: string, target: string] {
		const from = place.get(edge.from);
		const to = place.get(edge.to);
		if (!from || !to) return ['right-source', 'left-target'];
		if (from.row === to.row) {
			return to.col - from.col === 1
				? ['right-source', 'left-target']
				: ['bottom-source', 'bottom-target'];
		}
		return to.row > from.row ? ['bottom-source', 'top-target'] : ['top-source', 'bottom-target'];
	}

	const screens: Node[] = NODES.map((n) => ({
		id: n.scenario,
		type: 'screen',
		position: { x: n.col * COL, y: n.row * ROW },
		data: { title: titleOf(n.scenario), src: srcOf(n.scenario) },
		draggable: false
	}));
	const lanes: Node[] = LANES.map((l) => ({
		id: `lane-${l.row}`,
		type: 'lane',
		position: { x: -190, y: l.row * ROW + 20 },
		data: { title: l.title },
		draggable: false,
		selectable: false
	}));
	/**
	 * Two arrows that are each other's reverse share a path. Each writes its words a third of the way from
	 * where it starts, so the two labels end up at opposite ends of it.
	 */
	function labelPosition(edge: FlowEdge): number {
		const hasReverse = EDGES.some((o) => o.from === edge.to && o.to === edge.from);
		return hasReverse ? 0.3 : 0.5;
	}

	const arrows: Edge[] = EDGES.map((e) => {
		const [sourceHandle, targetHandle] = sides(e);
		return {
			id: `${e.from}->${e.to}`,
			source: e.from,
			target: e.to,
			sourceHandle,
			targetHandle,
			type: 'routed',
			markerEnd: { type: MarkerType.ArrowClosed },
			data: {
				label: e.label,
				passes: e.passes === true,
				labelAt: labelPosition(e),
				points: route(
					place.get(e.from) ?? { col: 0, row: 0 },
					place.get(e.to) ?? { col: 0, row: 0 }
				)
			}
		};
	});

	let notes = $state<Note[]>([]);
	async function reloadNotes() {
		notes = await listNotes().catch(() => []);
	}
	void reloadNotes();

	/** How many notes still wait on each screen, shown as a badge on it. */
	const waiting = $derived(
		notes.reduce<Record<string, number>>(
			(counts, n) =>
				n.status === 'open' ? { ...counts, [n.scenario]: (counts[n.scenario] ?? 0) + 1 } : counts,
			{}
		)
	);
	const nodes = $derived<Node[]>([
		...lanes,
		...screens.map((s) => ({ ...s, data: { ...s.data, notes: waiting[s.id] ?? 0 } }))
	]);

	let selected = $state<string | null>(null);
	let reloads = $state(0);
	let frameEl = $state<HTMLIFrameElement | null>(null);
	let windowHeight = $state(900);

	const scenario = $derived(selected ? getScenario(selected) : undefined);
	const leaving = $derived(EDGES.filter((e) => e.from === selected));
	const arriving = $derived(EDGES.filter((e) => e.to === selected));
	/**
	 * Every arrow is drawn quietly, so the map stays readable; the ones to and from the selected screen
	 * are drawn strongly and say what you do. Dashed ones need no tap: time passes.
	 */
	const shownEdges = $derived(
		arrows.map((e) => {
			const active = selected !== null && (e.source === selected || e.target === selected);
			const dashed = e.data?.passes ? 'stroke-dasharray: 6 5;' : '';
			return active
				? {
						...e,
						label: String(e.data?.label ?? ''),
						labelStyle: 'font-size: 12px; font-weight: 800;',
						style: `stroke: #ff4f9a; stroke-width: 3; ${dashed}`,
						zIndex: 10
					}
				: { ...e, style: `stroke: #e4b5cc; stroke-width: 1.5; ${dashed}` };
		})
	);
	/** The full-size phone is shrunk to what fits under the title and above the lists. */
	const scale = $derived(Math.min(1, Math.max(0.4, (windowHeight - 330) / PHONE.height)));
</script>

<svelte:window
	bind:innerHeight={windowHeight}
	onkeydown={(e) => e.key === 'Escape' && (selected = null)}
/>

<div class="viewer">
	<div class="graph">
		<SvelteFlow
			{nodes}
			edges={shownEdges}
			{nodeTypes}
			{edgeTypes}
			nodesDraggable={false}
			nodesConnectable={false}
			onlyRenderVisibleElements
			minZoom={0.15}
			maxZoom={1.5}
			initialViewport={{ x: 220, y: 20, zoom: 0.6 }}
			proOptions={{ hideAttribution: true }}
			onnodeclick={({ node }) => {
				if (node.type === 'screen') selected = node.id;
			}}
			onpaneclick={() => (selected = null)}
		>
			<Background />
			<Controls showLock={false} />
		</SvelteFlow>
	</div>

	{#if scenario}
		<aside>
			<header>
				<div>
					<h2>{scenario.title}</h2>
					<p class="id">{scenario.id} · {scenario.path}</p>
				</div>
				<button class="close" onclick={() => (selected = null)} aria-label="Close">✕</button>
			</header>

			<div
				class="frame"
				style:width="{PHONE.width * scale}px"
				style:height="{PHONE.height * scale}px"
			>
				{#key `${scenario.id}-${reloads}`}
					<iframe
						bind:this={frameEl}
						title={scenario.title}
						src="{scenario.path}?scenario={scenario.id}"
						style:transform="scale({scale})"
					></iframe>
				{/key}
			</div>

			<div class="tools">
				<button onclick={() => reloads++}>Start over</button>
				<a href="{scenario.path}?scenario={scenario.id}" target="_blank" rel="noopener">
					Open on its own
				</a>
			</div>

			{#key `${scenario.id}-${reloads}`}
				<NotePanel
					{scenario}
					frame={() => frameEl}
					notes={notes.filter((n) => n.scenario === scenario.id)}
					onchange={reloadNotes}
				/>
			{/key}

			{#if leaving.length}
				<h3>From here</h3>
				<ul>
					{#each leaving as e (e.to)}
						<li>
							<button onclick={() => (selected = e.to)}>
								{e.passes ? '⏳' : '👆'}
								{e.label} <span>to {titleOf(e.to)}</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			{#if arriving.length}
				<h3>How you get here</h3>
				<ul>
					{#each arriving as e (e.from)}
						<li>
							<button onclick={() => (selected = e.from)}>
								{e.passes ? '⏳' : '👆'}
								{e.label} <span>from {titleOf(e.from)}</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</aside>
	{/if}
</div>

<style>
	.viewer {
		display: flex;
		height: 100dvh;
		background: var(--bg, #fff0f6);
	}
	.graph {
		flex: 1;
		min-width: 0;
		--xy-background-color: #fff7fb;
	}
	aside {
		width: 480px;
		flex: none;
		overflow-y: auto;
		padding: 1rem 1.2rem 2rem;
		background: var(--surface, #fff);
		border-left: 2px solid var(--line, #ffd1e6);
	}
	header {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
	}
	h2 {
		margin: 0;
		font-size: 1.15rem;
	}
	h3 {
		margin: 1.2rem 0 0.4rem;
		font-size: 0.9rem;
		color: var(--muted, #8a6a7a);
	}
	.id {
		margin: 0.2rem 0 0.8rem;
		font-size: 0.8rem;
		color: var(--muted, #8a6a7a);
	}
	.close {
		align-self: flex-start;
		border: 0;
		background: none;
		font-size: 1.2rem;
		cursor: pointer;
	}
	.frame {
		overflow: hidden;
		margin: 0 auto;
		border: 2px solid var(--line, #ffd1e6);
		border-radius: 18px;
		background: #fff;
	}
	iframe {
		width: 440px;
		height: 880px;
		border: 0;
		transform-origin: 0 0;
	}
	.tools {
		display: flex;
		gap: 0.6rem;
		justify-content: center;
		margin-top: 0.7rem;
	}
	.tools button,
	.tools a {
		padding: 0.35rem 0.8rem;
		border: 2px solid var(--line, #ffd1e6);
		border-radius: 999px;
		background: var(--surface, #fff);
		font: inherit;
		font-size: 0.85rem;
		font-weight: 800;
		color: var(--accent-strong, #ff4f9a);
		text-decoration: none;
		cursor: pointer;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 0.3rem;
	}
	li button {
		width: 100%;
		text-align: left;
		padding: 0.4rem 0.6rem;
		border: 1px solid var(--line, #ffd1e6);
		border-radius: 10px;
		background: none;
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
	}
	li button span {
		color: var(--muted, #8a6a7a);
	}
</style>
