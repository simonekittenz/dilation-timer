/**
 * Where the arrows of the flow map run. The screens sit in a grid with empty strips between the rows and
 * between the columns; an arrow only ever travels in those strips, so it never passes over a screen.
 */
export const COL = 290;
export const ROW = 520;
export const NODE_W = 200;
export const NODE_H = 420;

export interface Place {
	col: number;
	row: number;
}

export interface Point {
	x: number;
	y: number;
}

const left = (col: number) => col * COL;
const top = (row: number) => row * ROW;
const centerX = (col: number) => left(col) + NODE_W / 2;
const middleY = (row: number) => top(row) + NODE_H / 2;
const bottom = (row: number) => top(row) + NODE_H;

/** The middle of the strip below a row (for `row` -1: above the first one). */
const stripBelow = (row: number) => bottom(row) + (ROW - NODE_H) / 2;
/** The middle of the strip to the left of a column. */
const stripLeftOf = (col: number) => left(col) - (COL - NODE_W) / 2;
const stripRightOf = (col: number) => left(col) + NODE_W + (COL - NODE_W) / 2;

/** The corners an arrow runs through, from the edge of one screen to the edge of the other. */
export function route(from: Place, to: Place): Point[] {
	const sx = centerX(from.col);
	const tx = centerX(to.col);

	if (from.row === to.row) {
		if (to.col - from.col === 1) {
			const y = middleY(from.row);
			return [
				{ x: left(from.col) + NODE_W, y },
				{ x: left(to.col), y }
			];
		}
		// anything else on the same row goes round below, wider arcs a little lower
		const y = bottom(from.row) + 12 + Math.min(Math.abs(to.col - from.col), 6) * 6;
		return [
			{ x: sx, y: bottom(from.row) },
			{ x: sx, y },
			{ x: tx, y },
			{ x: tx, y: bottom(to.row) }
		];
	}

	const down = to.row > from.row;
	const start = { x: sx, y: down ? bottom(from.row) : top(from.row) };
	const end = { x: tx, y: down ? top(to.row) : bottom(to.row) };
	// the strip just outside the first screen, and the one just outside the last
	const leave = down ? stripBelow(from.row) : stripBelow(from.row - 1);
	const arrive = down ? stripBelow(to.row - 1) : stripBelow(to.row);

	if (leave === arrive) {
		if (sx === tx) return [start, end];
		return [start, { x: sx, y: leave }, { x: tx, y: leave }, end];
	}
	// several rows apart: along the strip between columns beside the target, then in
	const lane = to.col > from.col ? stripLeftOf(to.col) : stripRightOf(to.col);
	return [
		start,
		{ x: sx, y: leave },
		{ x: lane, y: leave },
		{ x: lane, y: arrive },
		{ x: tx, y: arrive },
		end
	];
}

/** The same corners as an SVG path, with the corners rounded. */
export function roundedPath(points: Point[], radius = 12): string {
	const [first, ...rest] = points;
	if (!first) return '';
	let path = `M ${first.x} ${first.y}`;
	rest.forEach((point, i) => {
		const before = points[i];
		const after = rest[i + 1];
		if (!before || !after) {
			path += ` L ${point.x} ${point.y}`;
			return;
		}
		const inLength = Math.hypot(point.x - before.x, point.y - before.y);
		const outLength = Math.hypot(after.x - point.x, after.y - point.y);
		const r = Math.min(radius, inLength / 2, outLength / 2);
		const a = {
			x: point.x - ((point.x - before.x) / inLength) * r,
			y: point.y - ((point.y - before.y) / inLength) * r
		};
		const b = {
			x: point.x + ((after.x - point.x) / outLength) * r,
			y: point.y + ((after.y - point.y) / outLength) * r
		};
		path += ` L ${a.x} ${a.y} Q ${point.x} ${point.y} ${b.x} ${b.y}`;
	});
	return path;
}

/** Where to write on the arrow: `at` of the way along it (0 to 1; halfway by default). */
export function labelPoint(points: Point[], at = 0.5): Point {
	const lengths = points.slice(1).map((p, i) => {
		const q = points[i] as Point;
		return Math.hypot(p.x - q.x, p.y - q.y);
	});
	let remaining = lengths.reduce((a, b) => a + b, 0) * at;
	for (const [i, length] of lengths.entries()) {
		const a = points[i] as Point;
		const b = points[i + 1] as Point;
		if (remaining <= length || i === lengths.length - 1) {
			const t = length === 0 ? 0 : remaining / length;
			return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
		}
		remaining -= length;
	}
	return points[0] ?? { x: 0, y: 0 };
}
