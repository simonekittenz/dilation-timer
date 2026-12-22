import type { Dilator, SessionStep, Settings, Step } from './types';

/** Sizes and colors from the WIH program chart. */
export const WIH_DILATORS: Dilator[] = [
	{ id: 'd0', name: 'Dilator 0', color: '#d6c9f5', diameterMm: 20 },
	{ id: 'd1', name: 'Dilator 1', color: '#5a4b9c', diameterMm: 23 },
	{ id: 'd2', name: 'Dilator 2', color: '#f2c94c', diameterMm: 26 },
	{ id: 'd3', name: 'Dilator 3', color: '#ef7f8a', diameterMm: 29 },
	{ id: 'd4', name: 'Dilator 4', color: '#b9a6ec', diameterMm: 32 },
	{ id: 'd5', name: 'Dilator 5', color: '#6cc3b5', diameterMm: 36 }
];

export function wihDilators(): Dilator[] {
	return structuredClone(WIH_DILATORS);
}

/** Pastel-ish colors to hand out to newly added dilators. */
export const PALETTE = ['#ff9ccb', '#7fd6c2', '#8ec5ff', '#ffb870', '#c3e88d', '#d7a8ff'];

export const FALLBACK_COLOR = '#ff9ccb';

/** The colour for the nth new dilator, going round the palette. */
export const paletteColor = (n: number): string => PALETTE[n % PALETTE.length] ?? FALLBACK_COLOR;

/** "Dilator 3" is long to read again and again: with a nickname it is shown as "#3". Other names stay as they are. */
export function shortLabel(label: string): string {
	const m = /^Dilator\s*(\d+)$/i.exec(label.trim());
	return m ? `#${m[1]}` : label;
}

/** The name as it is written in a line of text: "Dilator 3", or "#3 Sunny" when it has a nickname. */
export function displayName(label: string, nickname?: string): string {
	return nickname ? `${shortLabel(label)} ${nickname}` : label;
}

export function dilatorLabel(d: Dilator): string {
	return displayName(d.name, d.nickname);
}

/**
 * How much wider the next dilator is than the one being swapped away from, like "+3 mm" (or "−3 mm" going down), for the
 * swap screen. Nothing when either size is unknown or they are the same.
 */
export function sizeStep(from: number | undefined, to: number | undefined): string | null {
	if (!from || !to || from === to) return null;
	const change = Math.round((to - from) * 10) / 10;
	return `${change > 0 ? '+' : '−'}${Math.abs(change)} mm`;
}

export function resolveSteps(dilators: Dilator[], steps: Step[]): SessionStep[] {
	return steps.map((s) => {
		const d = dilators.find((x) => x.id === s.dilatorId);
		return {
			...(d ? { dilatorId: d.id } : {}),
			label: d?.name ?? 'Dilator',
			nickname: d?.nickname || undefined,
			minutes: s.minutes,
			color: d?.color ?? FALLBACK_COLOR,
			diameterMm: d?.diameterMm
		};
	});
}

export function stepsInUse(settings: Settings): Set<string> {
	return new Set(settings.phases.flatMap((p) => p.steps.map((s) => s.dilatorId)));
}
