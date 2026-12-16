import { describe, expect, it } from 'vitest';
import { EDGES, NODES } from '../flows';
import { COL, NODE_H, NODE_W, ROW, labelPoint, roundedPath, route, type Point } from './routing';

const place = (id: string) => {
	const node = NODES.find((n) => n.scenario === id);
	if (!node) throw new Error(`no screen ${id}`);
	return node;
};

const box = (n: { col: number; row: number }) => ({
	x1: n.col * COL,
	y1: n.row * ROW,
	x2: n.col * COL + NODE_W,
	y2: n.row * ROW + NODE_H
});

/** Whether a straight, axis-aligned stretch goes through the inside of a screen (touching its edge is fine). */
function crosses(a: Point, b: Point, r: ReturnType<typeof box>): boolean {
	const x1 = Math.min(a.x, b.x);
	const x2 = Math.max(a.x, b.x);
	const y1 = Math.min(a.y, b.y);
	const y2 = Math.max(a.y, b.y);
	return x2 > r.x1 && x1 < r.x2 && y2 > r.y1 && y1 < r.y2;
}

describe('the arrows on the flow map', () => {
	it('only turn at right angles', () => {
		for (const e of EDGES) {
			const points = route(place(e.from), place(e.to));
			points.slice(1).forEach((p, i) => {
				const q = points[i] as Point;
				expect(p.x === q.x || p.y === q.y, `${e.from} -> ${e.to}`).toBe(true);
			});
		}
	});

	it('never go over a screen, only between them', () => {
		for (const e of EDGES) {
			const points = route(place(e.from), place(e.to));
			for (const n of NODES) {
				points.slice(1).forEach((p, i) => {
					expect(
						crosses(points[i] as Point, p, box(n)),
						`${e.from} -> ${e.to} over ${n.scenario}`
					).toBe(false);
				});
			}
		}
	});

	it('leave one screen and reach the other, at their edges', () => {
		for (const e of EDGES) {
			const points = route(place(e.from), place(e.to));
			const first = points[0] as Point;
			const last = points.at(-1) as Point;
			const a = box(place(e.from));
			const b = box(place(e.to));
			const onEdge = (p: Point, r: typeof a) =>
				p.x >= r.x1 && p.x <= r.x2 && p.y >= r.y1 && p.y <= r.y2;
			expect(onEdge(first, a), `${e.from} starts on its screen`).toBe(true);
			expect(onEdge(last, b), `${e.to} ends on its screen`).toBe(true);
		}
	});
});

describe('the check for going over a screen', () => {
	it('does notice a line straight through one (so a passing test means something)', () => {
		const screen = box({ col: 0, row: 0 });
		expect(crosses({ x: 100, y: -50 }, { x: 100, y: 500 }, screen)).toBe(true);
		expect(crosses({ x: 100, y: -50 }, { x: 100, y: 0 }, screen)).toBe(false);
		expect(crosses({ x: 250, y: -50 }, { x: 250, y: 500 }, screen)).toBe(false);
	});
});

describe('drawing an arrow', () => {
	const corner: Point[] = [
		{ x: 0, y: 0 },
		{ x: 100, y: 0 },
		{ x: 100, y: 100 }
	];

	it('rounds the corners', () => {
		expect(roundedPath(corner, 10)).toBe('M 0 0 L 90 0 Q 100 0 100 10 L 100 100');
	});

	it('keeps the radius small enough for short stretches', () => {
		const tight: Point[] = [
			{ x: 0, y: 0 },
			{ x: 10, y: 0 },
			{ x: 10, y: 10 }
		];
		expect(roundedPath(tight, 50)).toBe('M 0 0 L 5 0 Q 10 0 10 5 L 10 10');
	});

	it('puts the label halfway along', () => {
		expect(labelPoint(corner)).toEqual({ x: 100, y: 0 });
		expect(labelPoint(corner, 0.25)).toEqual({ x: 50, y: 0 });
		expect(labelPoint(corner, 0.75)).toEqual({ x: 100, y: 50 });
		expect(
			labelPoint([
				{ x: 0, y: 0 },
				{ x: 0, y: 40 }
			])
		).toEqual({ x: 0, y: 20 });
	});
});
