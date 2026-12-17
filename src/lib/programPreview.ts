import { describePattern } from './dayPattern';
import { isRestPhase } from './schedule';
import type { Dilator, Phase } from './types';

export interface PreviewRow {
	label: string;
	/** When it is, in days from Day 1. */
	days: string;
	/** What happens in it. */
	detail: string;
}

const days = (p: Phase): string => {
	if (p.toDay === null) return `Day ${p.fromDay} onwards`;
	return p.fromDay === p.toDay ? `Day ${p.fromDay}` : `Days ${p.fromDay} to ${p.toDay}`;
};

/** A schedule in a few words a phase, for looking at it before choosing it. */
export function previewProgram(
	phases: readonly Phase[],
	dilators: readonly Dilator[]
): PreviewRow[] {
	const nameOf = (id: string) => dilators.find((d) => d.id === id)?.name ?? id;
	return phases.map((p) => {
		if (isRestPhase(p)) return { label: p.label, days: days(p), detail: 'Rest, no dilation' };
		const total = p.steps.reduce((sum, s) => sum + s.minutes, 0);
		const perDay = p.slots.length === 1 ? '1 session a day' : `${p.slots.length} sessions a day`;
		const sessions = p.days ? `${perDay}, ${describePattern(p.days)}` : perDay;
		const steps = p.steps.map((s) => `${nameOf(s.dilatorId)} ${s.minutes} min`).join(', ');
		return { label: p.label, days: days(p), detail: `${sessions}, ${total} min each: ${steps}` };
	});
}
