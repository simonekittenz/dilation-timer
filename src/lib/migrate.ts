import { cleanCheckin, cleanStored } from './checkin';
import { cleanPattern } from './dayPattern';
import { cleanSoundPack } from './soundPacks';
import { defaultSettings } from './defaults';
import { alignLog } from './dilatorLinks';
import { paletteColor } from './dilators';
import { must } from './must';
import { normalizeReminders } from './reminders';
import { cleanOverrides } from './switchHistory';
import type { Dilator, LogEntry, Phase, Settings, SlotId } from './types';

const TIME = /^(\d{1,2}):\d{2}$/;
const OLD_BUNNY_MESSAGE = 'The bunny is doing a happy hop for you 🐰';

/** Older versions stored clock times ("08:00"); map them to parts of the day. */
export function normalizeSlot(raw: unknown): SlotId | null {
	if (raw === 'morning' || raw === 'afternoon' || raw === 'evening' || raw === 'daily') return raw;
	if (typeof raw === 'string') {
		const m = TIME.exec(raw);
		if (m) return Number(m[1]) < 12 ? 'morning' : 'evening';
	}
	return null;
}

function slotsFromTimes(times: unknown): SlotId[] {
	if (!Array.isArray(times) || times.length <= 1) return ['daily'];
	return ['morning', 'evening'];
}

interface LegacyStep {
	label?: string;
	dilatorId?: string;
	minutes: number;
}

/** Old steps carried their own name; hook them up to (or create) a global dilator. */
function migrateSteps(steps: LegacyStep[], dilators: Dilator[]) {
	return steps.map((st) => {
		if (st.dilatorId) return { dilatorId: st.dilatorId, minutes: st.minutes };
		const name = st.label?.trim() || 'Dilator';
		let d = dilators.find((x) => x.name.toLowerCase() === name.toLowerCase());
		if (!d) {
			d = {
				id: `d-${crypto.randomUUID().slice(0, 8)}`,
				name,
				color: paletteColor(dilators.length)
			};
			dilators.push(d);
		}
		return { dilatorId: d.id, minutes: st.minutes };
	});
}

function migratePhases(saved: Partial<Settings>, base: Settings, dilators: Dilator[]): Phase[] {
	return (saved.phases ?? base.phases).map((p) => {
		const legacy = p as unknown as {
			times?: unknown;
			days?: unknown;
			slots?: SlotId[];
			steps: LegacyStep[];
		};
		const { times, days, ...rest } = legacy;
		const pattern = cleanPattern(days);
		return {
			...(rest as object),
			...(pattern ? { days: pattern } : {}),
			slots: legacy.slots ?? slotsFromTimes(times),
			steps: migrateSteps(legacy.steps ?? [], dilators)
		} as Phase;
	});
}

function migrateMessages(saved: Partial<Settings>, base: Settings): Settings['messages'] {
	const lastDone = must(base.messages.done.at(-1), 'the last default "done" message');
	return {
		running: saved.messages?.running ?? base.messages.running,
		welcome:
			saved.messages?.welcome ??
			(saved.messages?.running?.length === 0 ? [] : base.messages.welcome),
		early: saved.messages?.early ?? (saved.messages?.done?.length === 0 ? [] : base.messages.early),
		// the old default named the bunny; it now follows whichever friend you pick
		done: (saved.messages?.done ?? base.messages.done).map((m) =>
			m === OLD_BUNNY_MESSAGE ? lastDone : m
		)
	};
}

/** "leeway" was the old name for the switch window; an untouched old default of 2 becomes 1. */
function migrateSwitchWindow(saved: Partial<Settings>, base: Settings, leeway?: number): number {
	const legacy = leeway === 2 ? base.switchWindowMinutes : leeway;
	return saved.switchWindowMinutes ?? legacy ?? base.switchWindowMinutes;
}

/** Anything saved before first-run setup existed is an established user: never ask them. */
function migrateSetup(setup: Settings['setup'] | undefined): Settings['setup'] {
	const asking = ['ask-program', 'ask-dilators', 'ask-date', 'ask-streak', 'ask-sound', 'confirm'];
	return setup && asking.includes(setup) ? setup : 'done';
}

export function migrateSettings(saved: Partial<Settings> | undefined): Settings {
	const base = defaultSettings();
	if (!saved) return base;
	const dilators = structuredClone(saved.dilators ?? base.dilators);
	const phases = migratePhases(saved, base, dilators);
	const messages = migrateMessages(saved, base);
	const mascot = saved.mascot === 'kitty' ? 'kitty' : 'bunny';
	const celebrations = saved.celebrations !== false;
	const { leewayMinutes, soundPack, motion, ...rest } = saved as Partial<Settings> & {
		leewayMinutes?: number;
	};
	const pack = cleanSoundPack(soundPack);
	const switchWindowMinutes = migrateSwitchWindow(saved, base, leewayMinutes);
	// Old installs asked for the program and dilators before collecting a date.
	const needsDate =
		!saved.setupDateChosen && (saved.setup === 'ask-program' || saved.setup === 'ask-dilators');
	const setup = needsDate ? 'ask-date' : migrateSetup(saved.setup);
	return {
		...base,
		...rest,
		...(needsDate ? { setupProgram: undefined } : {}),
		...(pack ? { soundPack: pack } : {}),
		...(motion === 'reduced' || motion === 'full' ? { motion } : {}),
		...(saved.checkin ? { checkin: cleanCheckin(saved.checkin) } : {}),
		switchWindowMinutes,
		newDilatorExtraMinutes: Math.max(0, Number(saved.newDilatorExtraMinutes ?? 2) || 0),
		dilators,
		messages,
		mascot,
		celebrations,
		streak: saved.streak !== false,
		lockScreenTimer: saved.lockScreenTimer !== false,
		ringLikeAlarm: saved.ringLikeAlarm !== false,
		diagnostics: saved.diagnostics !== false,
		keepGoingOnLast: saved.keepGoingOnLast === true,
		swapCountdown: saved.swapCountdown !== false,
		showSwapTimer: saved.showSwapTimer !== false,
		smartTimer: saved.smartTimer !== false,
		swapOverrides: cleanOverrides(saved.swapOverrides),
		startScreen: saved.startScreen !== false,
		showStartTimer: saved.showStartTimer !== false,
		reminders: normalizeReminders(saved.reminders),
		setup,
		phases
	};
}

/** The history in today's format. With the dilators it also ties every step to its dilator by id (see dilatorLinks.ts). */
export function migrateLog(log: LogEntry[], dilators: readonly Dilator[] = []): LogEntry[] {
	return alignLog(
		log.map(({ checkin, ...e }) => {
			const stored = cleanStored(checkin);
			return { ...e, slot: normalizeSlot(e.slot), ...(stored ? { checkin: stored } : {}) };
		}),
		dilators
	);
}
