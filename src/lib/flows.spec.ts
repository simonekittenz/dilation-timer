import { describe, expect, it } from 'vitest';
import { EDGES, LANES, NODES } from './flows';
import { SCENARIOS } from './scenarios';

const nodeIds = NODES.map((n) => n.scenario);

describe('the map of the app', () => {
	it('shows every scenario exactly once, and only scenarios that exist', () => {
		expect([...nodeIds].sort()).toEqual(SCENARIOS.map((s) => s.id).sort());
	});

	it('gives each node its own place, on a lane that has a name', () => {
		const places = NODES.map((n) => `${n.col},${n.row}`);
		expect(new Set(places).size).toBe(places.length);
		const lanes = new Set(LANES.map((l) => l.row));
		for (const n of NODES) expect(lanes, n.scenario).toContain(n.row);
	});

	it('only connects screens that are on the map, with words for what the person does', () => {
		for (const e of EDGES) {
			expect(nodeIds, `${e.from} -> ${e.to}`).toContain(e.from);
			expect(nodeIds, `${e.from} -> ${e.to}`).toContain(e.to);
			expect(e.from, 'a screen does not lead to itself').not.toBe(e.to);
			expect(e.label.trim(), `${e.from} -> ${e.to}`).not.toBe('');
		}
	});

	it('does not draw the same step twice', () => {
		const steps = EDGES.map((e) => `${e.from} -> ${e.to}`);
		expect(new Set(steps).size).toBe(steps.length);
	});

	it('leaves no screen on its own: each one leads somewhere or is led to', () => {
		const touched = new Set(EDGES.flatMap((e) => [e.from, e.to]));
		for (const id of nodeIds) expect(touched, id).toContain(id);
	});

	it('can be reached from the front page of the website', () => {
		const reached = new Set(['site-home']);
		for (let again = true; again;) {
			again = false;
			for (const e of EDGES) {
				if (reached.has(e.from) && !reached.has(e.to)) {
					reached.add(e.to);
					again = true;
				}
			}
		}
		for (const id of nodeIds) expect(reached, `${id} cannot be reached`).toContain(id);
	});
});
