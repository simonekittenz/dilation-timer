import type { CheckinSettings, StoredCheckin } from './checkin';

/** A part of the day rather than a clock time: 'daily' is a once-a-day session. */
export type SlotId = 'morning' | 'afternoon' | 'evening' | 'daily';

/** One dilator in your kit. Defined once in Settings, referenced by id from phases. */
export interface Dilator {
	id: string;
	name: string;
	/** Optional pet name, shown next to the real one. */
	nickname?: string;
	/** CSS color, e.g. "#f2c94c". */
	color: string;
	diameterMm?: number;
}

/** A phase step: which dilator, for how long. */
export interface Step {
	dilatorId: string;
	minutes: number;
}

/** A step resolved against the dilator list when a session starts. */
export interface SessionStep {
	/** Which dilator this is (its id in the settings). Missing in sessions that began before ids were kept. */
	dilatorId?: string;
	label: string;
	nickname?: string;
	minutes: number;
	color: string;
	diameterMm?: number;
}

/**
 * Which days of a phase have sessions. Missing means every day. Weekdays count from 0 (Monday) to 6 (Sunday).
 * "Every other day" starts on the first day of the phase.
 */
export type DayPattern = { kind: 'every-other' } | { kind: 'weekdays'; days: number[] };

/** A block of days sharing one routine. `toDay: null` means "from fromDay onwards". */
export interface Phase {
	id: string;
	label: string;
	fromDay: number;
	toDay: number | null;
	/** Parts of the day that get a session. */
	slots: SlotId[];
	/** Which days have them. Missing: every day. */
	days?: DayPattern;
	steps: Step[];
}

export interface Messages {
	running: string[];
	done: string[];
	early?: string[];
	welcome?: string[];
}

/** A pack of alarm sounds, sold in the iPhone app. No pack means the app's own sounds. */
export type SoundPackId = 'cute' | 'meow';

/** How much the little animations move: 'reduced' for as little as possible, 'full' for all of them. Missing: as the phone says. */
export type MotionSetting = 'reduced' | 'full';

/** Which little friend keeps you company. */
export type MascotKind = 'bunny' | 'kitty';

/**
 * First-run setup, shown on the Today screen. Saves from before this existed count as `done`.
 *  - ask-date: choose a surgery date, past or future
 *  - ask-program: which ready-made schedule to start from
 *  - ask-dilators: a program was chosen; which dilators they have is still to be answered
 *  - ask-streak: a date was chosen; the day streak on/off question is still to be answered
 *  - ask-sound: try the timer sounds and choose a volume on this device
 *  - confirm: review the plan before finishing setup
 */
export type SetupStage =
	'ask-date' | 'ask-program' | 'ask-dilators' | 'ask-streak' | 'ask-sound' | 'confirm' | 'done';

/** The ready-made schedules (two WIH programs, and a simple one to build your own from). Everything can still be edited afterwards. */
export type ProgramId = 'standard' | 'size5' | 'own';

/** Daily reminders to start a session (the phone app only). */
export interface Reminders {
	enabled: boolean;
	/** The clock time (HH:MM) of the reminder for each part of the day. */
	times: Record<SlotId, string>;
}

export interface Settings {
	/** Local date (YYYY-MM-DD) that counts as day 1. */
	startDate: string;
	/** How long you get to switch dilators after a timer ends before the alarm escalates. */
	switchWindowMinutes: number;
	/** Extra minutes added to the swap window the first time you use a dilator. Missing means 2. */
	newDilatorExtraMinutes?: number;
	/** Where the first-run setup is up to. Missing means done. */
	setup?: SetupStage;
	/** Distinguishes a chosen date from the placeholder during setup, including on older installs. */
	setupDateChosen?: boolean;
	/** The program picked in the first run, so going back a step can undo what came after it. Only while setting up. */
	setupProgram?: ProgramId;
	/** Alarm volume, 0 (silent) to 100. */
	volume: number;
	/** Which pack of alarm sounds is used (iPhone app). Missing: the app's own sounds. */
	soundPack?: SoundPackId;
	/** Less (or more) movement than the phone's own setting asks for. Missing means follow the phone. */
	motion?: MotionSetting;
	mascot: MascotKind;
	/** Show a small, dismissible message on each monthly and yearly milestone. Missing means yes. */
	celebrations?: boolean;
	/** The optional check-in after a session (see checkin.ts). Missing means it was never set up: off. */
	checkin?: CheckinSettings;
	/** The iPhone and Android apps tell the developer about errors and count basic things (see telemetry.ts). Missing means yes. */
	diagnostics?: boolean;
	/** Show the day streak on Today. Missing means yes. */
	streak?: boolean;
	/** Android app: keep the running session's timer on the lock screen. Missing means yes. */
	lockScreenTimer?: boolean;
	/** Android app: the alerts (timer ended, still waiting, all done) ring on the alarm volume, so they sound even
	 * when the phone is on vibrate. Missing means yes. */
	ringLikeAlarm?: boolean;
	/** The countdown after a timer ends, and the blinking and beeping when it runs out. Missing means yes; off just counts
	 * up how long the swap takes. */
	swapCountdown?: boolean;
	/** With the countdown off, the clock counting up how long the swap takes. Missing means yes; off shows no clock at all
	 * (the swap is still timed). */
	showSwapTimer?: boolean;
	/** Adapt the nudge to how long you usually take to swap. Missing means yes; off nudges after the window only. */
	smartTimer?: boolean;
	/** Swap times you set yourself, by dilator name (see `SwapOverride`). */
	swapOverrides?: Record<string, { ms: number; since: number }>;
	/** The last dilator's clock keeps running past zero, counting up, until you press Finish. Missing means no. */
	keepGoingOnLast?: boolean;
	/** Start sessions on the "Let's get started" screen, with the first timer waiting for Go. Missing means yes. */
	startScreen?: boolean;
	/** Show the clock (with Pause and Reset) on the start screen. It is timed either way. Missing means yes. */
	showStartTimer?: boolean;
	/** Daily reminders to start a session. Missing means never set up. */
	reminders?: Reminders;
	dilators: Dilator[];
	messages: Messages;
	phases: Phase[];
}

/** 'start': the session has begun and is waiting for "Ready" before the first timer runs. */
export type SessionPhase = 'start' | 'running' | 'switch' | 'finished';

export interface StepRecord {
	dilatorId?: string;
	label: string;
	nickname?: string;
	color?: string;
	plannedMinutes: number;
	startedAt: number;
	endedAt: number | null;
	/** The first dilator only: how long it took from starting the session to pressing "Ready". */
	readyAfterMs?: number;
	/** How long it took to get to this dilator: from the previous timer ending to "I switched". */
	switchedAfterMs?: number;
	/** The nudge had already started when "I switched" was pressed. */
	switchNudged?: boolean;
	/** "+1 min" or "Chill out" was used during this swap. */
	switchAskedMore?: boolean;
}

export interface ActiveSession {
	id: string;
	date: string;
	slot: SlotId | null;
	/** Made up on the spot ("Custom session") instead of following the schedule. */
	custom?: boolean;
	startedAt: number;
	steps: SessionStep[];
	stepIndex: number;
	stepStartedAt: number;
	phase: SessionPhase;
	warned: boolean;
	/** When the timer was paused (null while running). Older saved sessions won't have this. */
	pausedAt?: number | null;
	/** This session keeps timing the last dilator past zero until Finish (the setting when it started). */
	keepGoing?: boolean;
	/** The last dilator's planned time is up and the clock is running on as extra time. */
	overrun?: boolean;
	/** The start screen's clock counts from here (set by Reset and Continue). Missing means `startedAt`. */
	waitSince?: number;
	/** Minutes added or removed from the current step with the +/- buttons. */
	adjustMs?: number;
	/** When the current step's timer ended (or was skipped), used for the switch window and overtime. */
	alertSince?: number | null;
	/** Stop and save may show the finish screen long after the timer was paused or ended. */
	finishScreenAt?: number;
	/** Stopped by hand before half of the original planned time with the dilators. */
	shortFinish?: boolean;
	/** Extra gentle time added with "+1 min" on the switch screen. Applies to this switch only. */
	windowExtraMs?: number;
	/** "Chill out, I'm on it": no nudging before this moment. Applies to this switch only. */
	quietUntil?: number | null;
	records: StepRecord[];
}

export interface LogEntry {
	id: string;
	date: string;
	slot: SlotId | null;
	/** Made up on the spot ("Custom session") instead of following the schedule. */
	custom?: boolean;
	startedAt: number;
	finishedAt: number;
	/** Set when the slot was skipped instead of done. */
	skipped?: boolean;
	/** Put in the history by hand afterwards ("I did one that isn't here"): the times are made up from the schedule. */
	added?: boolean;
	/** How it felt, if they said (see checkin.ts). */
	checkin?: StoredCheckin;
	steps: {
		/** The dilator's id in the settings, so the history follows it when it is renamed. Entries from before are linked by name when they load. */
		dilatorId?: string;
		label: string;
		nickname?: string;
		color?: string;
		plannedMinutes: number;
		actualSeconds: number;
		/** The first dilator only: seconds from starting the session to pressing "Ready". */
		readySeconds?: number;
		/** Seconds between the previous timer ending and pressing "I switched" to start this one. */
		switchSeconds?: number;
		/** The nudge had already started when "I switched" was pressed. */
		switchNudged?: boolean;
		/** "+1 min" or "Chill out" was used during this swap. */
		switchAskedMore?: boolean;
	}[];
}

export type SlotStatus = 'done' | 'skipped' | 'overdue' | 'due' | 'upcoming';

export interface SlotView {
	slot: SlotId;
	label: string;
	status: SlotStatus;
	entry?: LogEntry;
}
