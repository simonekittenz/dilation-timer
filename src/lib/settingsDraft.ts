import { cleanCheckin } from './checkin';
import { cleanPattern } from './dayPattern';
import { parseMessages } from './messages';
import { cleanSoundPack } from './soundPacks';
import { cleanOverrides } from './switchHistory';
import type { Phase, Settings } from './types';

export interface MessageText {
	running: string;
	done: string;
	early: string;
	welcome: string;
}

export function messagesToText(m: Settings['messages']): MessageText {
	return {
		running: m.running.join('\n'),
		done: m.done.join('\n'),
		early: m.early?.join('\n') ?? '',
		welcome: m.welcome?.join('\n') ?? ''
	};
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Keeps the volume between 0 (silent) and 100; a blank or broken value means full volume. */
export function clampVolume(v: unknown): number {
	const n = Number(v);
	return Number.isFinite(n) && v !== null && v !== ''
		? Math.min(100, Math.max(0, Math.round(n)))
		: 100;
}

/**
 * Turns the Settings form state into settings that are safe to store.
 * Returns null while a field is mid-edit and unusable (empty date, blank day number),
 * so autosave simply waits instead of saving garbage.
 */
export function buildSettings(draft: Settings, text: MessageText): Settings | null {
	if (!DATE.test(draft.startDate)) return null;
	if (draft.phases.some((p) => typeof p.fromDay !== 'number' || !Number.isFinite(p.fromDay))) {
		return null;
	}

	if (draft.checkin?.fields.some((f) => !f.label.trim())) return null;

	const dilators = draft.dilators.map((d) => ({
		...d,
		name: d.name.trim() || 'Dilator',
		nickname: d.nickname?.trim() || undefined,
		diameterMm: d.diameterMm ? Number(d.diameterMm) : undefined
	}));

	const phases: Phase[] = draft.phases.map(({ days, ...p }) => {
		const pattern = cleanPattern(days);
		return {
			...p,
			...(pattern ? { days: pattern } : {}),
			toDay: typeof p.toDay === 'number' && Number.isFinite(p.toDay) ? p.toDay : null,
			steps: p.steps.filter((s) => s.minutes > 0 && dilators.some((d) => d.id === s.dilatorId))
		};
	});

	return {
		startDate: draft.startDate,
		switchWindowMinutes: Math.max(0, Number(draft.switchWindowMinutes) || 0),
		newDilatorExtraMinutes: Math.max(0, Number(draft.newDilatorExtraMinutes ?? 2) || 0),
		volume: clampVolume(draft.volume),
		...(cleanSoundPack(draft.soundPack) ? { soundPack: cleanSoundPack(draft.soundPack) } : {}),
		...(draft.motion === 'reduced' || draft.motion === 'full' ? { motion: draft.motion } : {}),
		...(draft.checkin ? { checkin: cleanCheckin(draft.checkin) } : {}),
		mascot: draft.mascot === 'kitty' ? 'kitty' : 'bunny',
		celebrations: draft.celebrations !== false,
		streak: draft.streak !== false,
		diagnostics: draft.diagnostics !== false,
		lockScreenTimer: draft.lockScreenTimer !== false,
		ringLikeAlarm: draft.ringLikeAlarm !== false,
		keepGoingOnLast: draft.keepGoingOnLast === true,
		swapCountdown: draft.swapCountdown !== false,
		showSwapTimer: draft.showSwapTimer !== false,
		smartTimer: draft.smartTimer !== false,
		swapOverrides: cleanOverrides(draft.swapOverrides),
		startScreen: draft.startScreen !== false,
		showStartTimer: draft.showStartTimer !== false,
		reminders: draft.reminders,
		setup: draft.setup,
		setupDateChosen: draft.setupDateChosen,
		setupProgram: draft.setupProgram,
		dilators,
		messages: {
			running: parseMessages(text.running),
			early: parseMessages(text.early),
			welcome: parseMessages(text.welcome),
			done: parseMessages(text.done)
		},
		phases
	};
}
