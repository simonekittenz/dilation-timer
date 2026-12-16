import {
	celebrate,
	chime,
	cueGo,
	cueStart,
	cueSwitched,
	keepAwake,
	ping,
	setAppActive,
	setVolume,
	soundReady,
	startAlarm,
	stopAlarm,
	unlock
} from './alarm';
import { addDays, toDateString, toTimeString } from './dates';
import { FALLBACK_COLOR, resolveSteps } from './dilators';
import { planBackgroundAlerts } from './backgroundAlerts';
import { nativeAudioAvailable, stopNative } from './nativeAudio';
import {
	armAlerts,
	clearReminderNotifications,
	disarmAlerts,
	getAlertsPermission,
	notificationsAvailable,
	requestAlertsPermission,
	sendAppToBackground,
	sendTestAlert,
	snoozeReminder,
	syncReminders,
	watchAppState,
	watchReminderActions,
	type AlertsPermission,
	type ReminderAction
} from './notifications';
import { planReminders, SLOT_ORDER, SNOOZE_MINUTES } from './reminders';
import { defaultSettings, wihPhases } from './defaults';
import { migrateLog, migrateSettings, normalizeSlot } from './migrate';
import {
	ADJUST_MS,
	adjust,
	alertStart,
	chillOut,
	confirmSwitch,
	newSession,
	ready,
	restartWait,
	extendSwitchWindow,
	finish,
	isEscalated,
	overtimeMs,
	pause,
	resume,
	skipStep,
	switchWindowLeftMs,
	tick
} from './session';
import { nativePlatform } from './platform';
import { hideSessionNotice, planSessionNotice, showSessionNotice } from './sessionNotice';
import { currentMilestone, type Milestone } from './milestones';
import { isFirstTime, learnSwitches, smartRows, switchWindowFor } from './switchHistory';
import { conqueredDilators, introKey, pendingIntro, type DilatorIntro } from './newDilators';
import { must } from './must';
import { STORAGE_KEYS } from './storageKeys';
import { pushBackPhase } from './phases';
import {
	isOpen,
	lateNightSession,
	nextOpenSlot,
	phaseForDate,
	SLOT_LABELS,
	slotsForDate,
	type LateNight
} from './schedule';
import type {
	ActiveSession,
	Dilator,
	LogEntry,
	Phase,
	ProgramId,
	Reminders,
	Settings,
	SlotId,
	Step
} from './types';

const KEY = STORAGE_KEYS.store;
const SEEN_KEY = STORAGE_KEYS.milestonesSeen;
const INTROS_KEY = STORAGE_KEYS.introsSeen;
/** How long the "time to switch" ears cue stays up. */
const CUE_MS = 3500;
/** The "all done" screen stays up until it is tapped away, but not for ever: an old one is just filed away. */
const FINISH_SCREEN_MS = 30 * 60_000;

/** What "push back" just did, for the note on Today and its Undo. Not saved: it is gone on reload. */
export interface PushBackNote {
	phaseLabel: string;
	days: number;
	/** The date the phase starts on now. */
	startsOn: string;
	before: Settings['phases'];
}

interface Persisted {
	settings: Settings;
	log: LogEntry[];
	active: ActiveSession | null;
}

/** A saved list of strings, or null when there is none or it cannot be read ("nothing remembered"). */
function readStrings(key: string): string[] | null {
	try {
		const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
		return Array.isArray(saved) ? saved.filter((x) => typeof x === 'string') : null;
	} catch {
		return null;
	}
}

class Store {
	settings = $state<Settings>(defaultSettings());
	log = $state<LogEntry[]>([]);
	active = $state<ActiveSession | null>(null);
	now = $state(Date.now());
	cueUntil = $state(0);
	/** True once anything has been saved on this device (the start page is for brand-new visitors). */
	hasSavedData = $state(false);
	/** Whether the phone lets us show alerts while it's locked (the iOS/Android app only). */
	alertsPermission = $state<AlertsPermission>('unavailable');
	soundReady = $state(false);
	/** Milestone messages already dismissed on this device (their ids include the surgery date). */
	seenMilestones = $state<string[]>([]);
	/** Dilators whose "new dilator appears" message was answered with "Okay here we go". */
	seenIntros = $state<string[]>([]);
	pushBackNote = $state<PushBackNote | null>(null);
	/** What the last tap on a reminder did ("I'll remind you again in 30 minutes"). Shown on Today. */
	reminderNote = $state('');
	/** Goes up when a reminder asks to open the app on Today. */
	reminderOpened = $state(0);
	private reminderSyncTimer: ReturnType<typeof setTimeout> | null = null;
	private reminderNoteTimer: ReturnType<typeof setTimeout> | null = null;
	private lastReminderPlan = '';
	private timer: ReturnType<typeof setInterval> | null = null;

	get today() {
		return toDateString(new Date(this.now));
	}

	/** The monthly/yearly milestone to celebrate today, or null (also while setting up or switched off). */
	get milestone(): Milestone | null {
		if (this.settings.celebrations === false || (this.settings.setup ?? 'done') !== 'done')
			return null;
		return currentMilestone(this.settings.startDate, this.today, this.seenMilestones);
	}

	dismissMilestone(id: string) {
		if (this.seenMilestones.includes(id)) return;
		// keep only recent ones, it only has to remember the last few days' worth
		this.seenMilestones = [...this.seenMilestones, id].slice(-40);
		try {
			localStorage.setItem(SEEN_KEY, JSON.stringify(this.seenMilestones));
		} catch {
			// private mode: it simply shows again next time
		}
	}

	/** The "new dilator appears!" message to show today, or null (also while setting up). */
	get dilatorIntro(): DilatorIntro | null {
		if ((this.settings.setup ?? 'done') !== 'done') return null;
		return pendingIntro(this.settings, this.today, this.seenIntros);
	}

	/** "Okay here we go": the new dilator is known, don't ask about it again. */
	acknowledgeIntro() {
		const intro = this.dilatorIntro;
		if (!intro) return;
		const keys = intro.dilators.map((n) => introKey(this.settings.startDate, n.dilator.id));
		this.seenIntros = [...this.seenIntros, ...keys].slice(-60);
		try {
			localStorage.setItem(INTROS_KEY, JSON.stringify(this.seenIntros));
		} catch {
			// private mode: it simply asks again next time
		}
	}

	/** "I'm not ready": start the phase that brings in the new dilator `days` later. */
	pushBackIntro(days: number) {
		const intro = this.dilatorIntro;
		if (!intro) return;
		const before = $state.snapshot(this.settings.phases);
		const phases = pushBackPhase(before, intro.phase.id, days);
		if (phases === before) return;
		const moved = must(
			phases.find((p) => p.id === intro.phase.id),
			'the phase that was pushed back'
		);
		this.updateSettings({ ...$state.snapshot(this.settings), phases });
		this.pushBackNote = {
			phaseLabel: intro.phase.label,
			days,
			startsOn: addDays(this.settings.startDate, moved.fromDay - 1),
			before
		};
	}

	undoPushBack() {
		const note = this.pushBackNote;
		if (!note) return;
		this.updateSettings({ ...$state.snapshot(this.settings), phases: note.before });
		this.pushBackNote = null;
	}

	dismissPushBackNote() {
		this.pushBackNote = null;
	}

	get reminders(): Reminders | undefined {
		return this.settings.reminders;
	}

	/** Today's "Set up reminders" button: the phone app only, and only until they were set up or turned off. */
	get canOfferReminders() {
		return (
			notificationsAvailable() &&
			this.settings.reminders === undefined &&
			(this.settings.setup ?? 'done') === 'done'
		);
	}

	/** Settings' and Today's way to turn the daily reminders on or off, or change their times. */
	async setReminders(reminders: Reminders) {
		this.updateSettings({ ...$state.snapshot(this.settings), reminders });
		if (reminders.enabled && this.alertsPermission !== 'granted') {
			this.alertsPermission = await requestAlertsPermission();
		}
		this.syncRemindersNow(true);
	}

	/** Reminders follow the schedule and the log, so they are worked out again whenever either changes. */
	private syncRemindersSoon() {
		if (!notificationsAvailable()) return;
		if (this.reminderSyncTimer) clearTimeout(this.reminderSyncTimer);
		this.reminderSyncTimer = setTimeout(() => this.syncRemindersNow(), 400);
	}

	private syncRemindersNow(force = false) {
		if (this.reminderSyncTimer) clearTimeout(this.reminderSyncTimer);
		this.reminderSyncTimer = null;
		if (!notificationsAvailable()) return;
		const plan = planReminders(
			$state.snapshot(this.settings),
			$state.snapshot(this.log),
			Date.now(),
			undefined,
			this.active !== null
		);
		const quiet = this.settings.volume === 0;
		// saving happens a lot (every timer change); only bother the phone when the plan is different
		const key = JSON.stringify([plan, quiet]);
		if (!force && key === this.lastReminderPlan) return;
		this.lastReminderPlan = key;
		void syncReminders(plan, quiet);
	}

	private tellAboutReminder(text: string) {
		this.reminderNote = text;
		if (this.reminderNoteTimer) clearTimeout(this.reminderNoteTimer);
		this.reminderNoteTimer = setTimeout(() => (this.reminderNote = ''), 8000);
	}

	dismissReminderNote() {
		this.reminderNote = '';
	}

	/** A button on a reminder was tapped. All of them open the app first. */
	private async onReminderAction(action: ReminderAction, extra: { slot?: string; date?: string }) {
		const slot = SLOT_ORDER.find((id) => id === extra.slot) ?? null;
		const date = extra.date;
		const current = slot !== null && date === this.today;
		void clearReminderNotifications({ pendingSnooze: action !== 'open' });
		if (action === 'start') {
			const view = this.todaySlots.find((s) => s.slot === slot);
			if (current && view && isOpen(view) && !this.active) this.start(slot);
			this.reminderOpened++;
		} else if (action === 'snooze') {
			if (current) await this.snoozeReminderFor(slot, date);
		} else if (action === 'off') {
			this.tellAboutReminder('Okay, no more reminders for this session ♡');
			void sendAppToBackground();
		} else {
			this.reminderOpened++;
		}
	}

	/** "Remind me again": the same reminder, a few minutes from now. */
	private async snoozeReminderFor(slot: SlotId, date: string) {
		const ok = await snoozeReminder(
			slot,
			date,
			slot === 'daily'
				? 'Time for your session ♡'
				: `Time for your ${SLOT_LABELS[slot].toLowerCase()} session ♡`,
			'Ready when you are.',
			this.settings.volume === 0
		);
		this.tellAboutReminder(
			ok
				? `Okay, I'll remind you again in ${SNOOZE_MINUTES} minutes ♡`
				: "Couldn't set that reminder. Check that notifications are allowed for this app."
		);
		void sendAppToBackground();
	}

	/** The swaps in your history, for your usual swap time per dilator. */
	private switchHistory = $derived(learnSwitches(this.log, this.settings.swapOverrides ?? {}));

	/** The smart timer is on: nudges adapt to your usual swap times. */
	get smartTimerOn() {
		return this.settings.smartTimer !== false;
	}

	/** The Settings window alone. */
	private get configuredWindowMs() {
		return Math.max(0, this.settings.switchWindowMinutes) * 60_000;
	}

	/**
	 * How long to wait before nudging about the swap to dilator `step` of this session: how long you
	 * usually take to switch to that dilator, but at least the gentle window from Settings.
	 */
	switchWindowFor = (step: number): number =>
		switchWindowFor(
			this.switchHistory,
			this.active?.steps[step]?.label,
			this.configuredWindowMs,
			this.firstTimeExtraMs,
			this.smartTimerOn
		);

	/** Extra time for the first swap to a dilator you have never used. */
	private get firstTimeExtraMs() {
		return Math.max(0, this.settings.newDilatorExtraMinutes ?? 2) * 60_000;
	}

	/** The swap in progress is to a dilator you have never used before. */
	get swappingToNewDilator(): boolean {
		const label = this.active?.steps[(this.active?.stepIndex ?? 0) + 1]?.label;
		return !!label && isFirstTime(this.switchHistory, label) && this.firstTimeExtraMs > 0;
	}

	/** The same for the swap that is happening (or about to happen) right now. */
	get switchWindowMs() {
		return this.active ? this.switchWindowFor(this.active.stepIndex + 1) : this.configuredWindowMs;
	}

	/** What the smart timer does for each dilator, for Settings. */
	get smartTimerRows() {
		return smartRows(
			this.switchHistory,
			this.settings.dilators.map((d) => d.name),
			this.configuredWindowMs
		);
	}

	/** True once the switch window after a finished timer has run out. */
	get escalated() {
		return !!this.active && isEscalated(this.active, this.now, this.switchWindowMs);
	}

	get switchWindowLeft() {
		return this.active ? switchWindowLeftMs(this.active, this.now, this.switchWindowMs) : 0;
	}

	/** True for a few seconds after a timer ends: ping + mascot ears, no tapping needed. */
	get cueActive() {
		return this.now < this.cueUntil;
	}

	get todaySlots() {
		return slotsForDate(this.settings, this.today, toTimeString(new Date(this.now)), this.log);
	}

	/** Shortly after midnight: yesterday's evening session, if it is still open. */
	get lateNight(): LateNight | null {
		if ((this.settings.setup ?? 'done') !== 'done') return null;
		return lateNightSession(this.settings, this.today, toTimeString(new Date(this.now)), this.log);
	}

	get nextSlot() {
		return nextOpenSlot(this.todaySlots);
	}

	get todayPhase() {
		return phaseForDate(this.settings, this.today);
	}

	boot() {
		if (this.timer) return;
		this.loadSaved();
		this.seenMilestones = readStrings(SEEN_KEY) ?? this.seenMilestones;
		this.seenIntros = readStrings(INTROS_KEY) ?? this.seenIntros;
		this.timer = setInterval(() => this.step(), 250);
		this.step();
		// iOS only counts real taps (not pointerdown) as permission to play sound.
		for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
			addEventListener(type, unlock, { passive: true });
		}
		// In the app, an alarm started by an earlier page load would otherwise keep ringing forever.
		if (nativeAudioAvailable()) void stopNative();
		void this.startLockedScreenAlerts();
		void this.startReminders();
		if (this.sessionInProgress) void keepAwake(true);
		this.syncLiveNotice(); // also clears a Live Activity left over from before the app was last closed
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState !== 'visible') return;
			this.step();
			if (this.sessionInProgress) void keepAwake(true);
		});
	}

	/** A session that has not finished yet, so the screen should stay on. */
	private get sessionInProgress() {
		return this.active !== null && this.active.phase !== 'finished';
	}

	/** What the last visit saved: settings, history and a session that was still running. */
	private loadSaved() {
		try {
			const raw = localStorage.getItem(KEY);
			this.hasSavedData = raw !== null;
			if (!raw) return;
			const saved: Persisted = JSON.parse(raw);
			this.settings = migrateSettings(saved.settings);
			setVolume(this.settings.volume / 100);
			this.log = migrateLog(saved.log ?? []);
			this.active = saved.active
				? {
						...saved.active,
						slot: normalizeSlot(saved.active.slot),
						steps: saved.active.steps.map((st) => ({ ...st, color: st.color ?? FALLBACK_COLOR }))
					}
				: null;
		} catch {
			// corrupt storage: fall back to defaults
		}
	}

	/**
	 * In the app: while it's in the background or the screen is locked, the phone's alarm clock shows
	 * the alerts (a timer ending, then gentle reminders). When the app is back in front they are
	 * cancelled and the app itself takes over again.
	 */
	private async startLockedScreenAlerts() {
		if (!notificationsAvailable()) return;
		void disarmAlerts(); // anything left over from before the app was last closed
		this.alertsPermission = await getAlertsPermission();
		await watchAppState((isActive) => {
			setAppActive(isActive);
			if (isActive) {
				if (nativePlatform() === 'android') void hideSessionNotice();
				this.syncLiveNotice();
				void disarmAlerts();
				void clearReminderNotifications({ pendingSnooze: false });
				this.syncRemindersSoon(); // a new day may have started while the app was away
				this.step();
			} else {
				this.step();
				if (nativePlatform() === 'android') {
					void showSessionNotice(
						this.settings.lockScreenTimer === false
							? null
							: planSessionNotice(
									this.active ? $state.snapshot(this.active) : null,
									Date.now(),
									this.settings.mascot
								)
					);
				}
				void armAlerts(
					planBackgroundAlerts(
						this.active ? $state.snapshot(this.active) : null,
						Date.now(),
						this.switchWindowMs
					),
					this.settings.volume === 0,
					this.settings.ringLikeAlarm !== false
				);
			}
		});
	}

	private async startReminders() {
		if (!notificationsAvailable()) return;
		await watchReminderActions((action, extra) => void this.onReminderAction(action, extra));
		this.syncRemindersNow();
	}

	/** Asks the phone for permission to show alerts, once: the first time a session is started. */
	private async askForAlertPermission() {
		if (!notificationsAvailable() || this.alertsPermission === 'granted') return;
		this.alertsPermission = await requestAlertsPermission();
	}

	/** Settings' "Turn on" button. */
	async enableLockedScreenAlerts() {
		this.alertsPermission = await requestAlertsPermission();
		this.syncRemindersNow(true);
	}

	/** Settings' "send a test alert": lets the user lock their phone and see it work. */
	testLockedScreenAlert() {
		return sendTestAlert(this.settings.volume === 0, 10, this.settings.ringLikeAlarm !== false);
	}

	private save() {
		const data: Persisted = {
			settings: $state.snapshot(this.settings),
			log: $state.snapshot(this.log),
			active: $state.snapshot(this.active)
		};
		localStorage.setItem(KEY, JSON.stringify(data));
		this.hasSavedData = true;
		this.syncRemindersSoon();
		this.syncLiveNotice();
	}

	/** What the iPhone's Live Activity last showed (null: not sent yet since the app started). */
	private lastLiveNotice: string | null = null;

	/**
	 * iPhone: keeps the Live Activity in step with the session. iOS only lets an app start one while it is
	 * in front, so this runs on every change, and the phone ticks the clock itself once the app is away.
	 * (Android puts its notice up when the app goes to the background instead, see startLockedScreenAlerts.)
	 */
	private syncLiveNotice() {
		if (nativePlatform() !== 'ios') return;
		const notice =
			this.settings.lockScreenTimer === false
				? null
				: planSessionNotice(
						this.active ? $state.snapshot(this.active) : null,
						Date.now(),
						this.settings.mascot
					);
		const key = notice
			? JSON.stringify([
					notice.title,
					notice.text,
					notice.clock,
					notice.at,
					notice.afterTitle,
					notice.mascot,
					notice.mood
				])
			: '';
		if (key === this.lastLiveNotice) return;
		this.lastLiveNotice = key;
		void showSessionNotice(notice);
	}

	private step() {
		this.now = Date.now();
		this.soundReady = soundReady();
		const s = this.active;
		if (!s) {
			stopAlarm();
			return;
		}
		const next = tick(s, this.now);
		if (next !== s) {
			this.cueChange(s, next);
			this.active = next;
			this.save();
		}
		const cur = next;
		// the end screen has the session's numbers on it, so it waits to be tapped away
		if (cur.phase === 'finished' && this.now - alertStart(cur) >= FINISH_SCREEN_MS) {
			this.complete();
			return;
		}
		const nextStep = cur.steps[cur.stepIndex + 1];
		if (cur.phase !== 'switch' || !this.escalated || !nextStep) stopAlarm();
		else startAlarm(`Switch to ${nextStep.label}`);
	}

	/** The sound for what just changed: a new phase, the 10 seconds warning, or the last planned time ending. */
	private cueChange(was: ActiveSession, now: ActiveSession) {
		// Only cue if it just happened, not when catching up after the app was asleep.
		const justHappened = overtimeMs(now, this.now) < 10_000;
		if (now.phase !== was.phase) {
			// nothing left to time: the screen may go to sleep while the summary is on show
			if (now.phase === 'finished') void keepAwake(false);
			if (justHappened && now.phase === 'finished') celebrate();
			else if (justHappened) this.softCue();
		} else if (now.warned && !was.warned) {
			chime();
		} else if (now.overrun && !was.overrun && justHappened) {
			// the last dilator's planned time is up but the session carries on: a soft ping, no fanfare
			this.softCue();
		}
	}

	private softCue() {
		this.cueUntil = this.now + CUE_MS;
		ping();
	}

	/** On the end screen: the dilators this session got you through for the first time. */
	get conquered(): Dilator[] {
		const s = this.active;
		if (!s || this.settings.celebrations === false) return [];
		return conqueredDilators(
			$state.snapshot(this.settings),
			$state.snapshot(this.log),
			$state.snapshot(s)
		);
	}

	/** The end screen's "Yay" button: files the session away and clears the screen. */
	acknowledgeFinish() {
		if (this.active?.phase === 'finished') this.complete();
	}

	/** The last dilator is done: log the session (ending when the timer ended) and clear it. */
	private complete() {
		const s = this.active;
		if (!s) return;
		this.log = [finish(s, alertStart(s)), ...this.log];
		this.active = null;
		stopAlarm();
		void keepAwake(false);
		this.save();
	}

	start(slot: SlotId | null) {
		this.begin(this.todayPhase, slot, this.today);
	}

	/** After midnight: a session that counts as yesterday's evening one, with that day's routine. */
	startLateNight() {
		const late = this.lateNight;
		if (late) this.begin(late.phase, 'evening', late.date);
	}

	private begin(phase: Phase | undefined, slot: SlotId | null, date: string) {
		if (this.active || !phase || phase.steps.length === 0) return;
		unlock();
		void this.askForAlertPermission();
		void clearReminderNotifications({ pendingSnooze: true }); // no reminders while a session runs
		this.active = newSession(
			resolveSteps(this.settings.dilators, phase.steps),
			slot,
			date,
			Date.now(),
			this.settings.startScreen !== false,
			undefined,
			this.settings.keepGoingOnLast === true
		);
		void keepAwake(true);
		this.save();
		this.cueBegin();
	}

	/** A happy sound for starting: a sparkle for the start screen, or the "Go!" trill when the timer runs at once. */
	private cueBegin() {
		if (this.active?.phase === 'start') cueStart();
		else cueGo();
	}

	/**
	 * Starts a session made up on the spot, instead of today's routine. `slot` is the schedule slot it
	 * stands in for (so Today counts it as done), or null for an extra session.
	 */
	startCustom(steps: Step[], slot: SlotId | null): boolean {
		if (this.active) return false;
		const usable = steps
			.map((s) => ({ dilatorId: s.dilatorId, minutes: Number(s.minutes) }))
			.filter((s) => Number.isFinite(s.minutes) && s.minutes > 0);
		if (usable.length === 0) return false;
		unlock();
		void this.askForAlertPermission();
		void clearReminderNotifications({ pendingSnooze: true });
		this.active = {
			...newSession(
				resolveSteps(this.settings.dilators, usable),
				slot,
				this.today,
				Date.now(),
				this.settings.startScreen !== false,
				undefined,
				this.settings.keepGoingOnLast === true
			),
			custom: true
		};
		void keepAwake(true);
		this.save();
		this.cueBegin();
		return true;
	}

	confirm() {
		if (!this.active) return;
		unlock();
		const now = Date.now();
		const was = this.active.phase;
		if (was === 'start') {
			this.active = ready(this.active, now);
		} else if (was === 'switch') {
			this.active = confirmSwitch(this.active, now, this.switchWindowMs);
		}
		this.save();
		this.step();
		// after step(), which silences a ringing alarm, so the cue is not cut off by it
		if (was === 'start') cueGo();
		else if (was === 'switch') cueSwitched();
	}

	private change(fn: (s: ActiveSession, now: number) => ActiveSession) {
		if (!this.active) return;
		unlock();
		this.active = fn(this.active, Date.now());
		this.save();
		this.step();
	}

	/** Reset on the start screen: the clock counting how long it took to be ready goes back to zero. */
	restartWait() {
		this.change(restartWait);
	}

	pause() {
		this.change(pause);
	}

	resume() {
		this.change(resume);
	}

	/** Switch screen: one more gentle minute before the louder nudging, for this switch only. */
	addSwitchMinute() {
		this.change((s, now) => extendSwitchWindow(s, now, this.switchWindowMs));
	}

	/** Switch screen, once the alarm is going: stop it and wait a fresh switch window. */
	chill() {
		this.change((s, now) => chillOut(s, now, this.switchWindowMs));
	}

	/** Add (or, with a negative number, remove) minutes on the current dilator. */
	addMinutes(minutes: number) {
		this.change((s, now) => adjust(s, minutes * ADJUST_MS, now));
	}

	/** End this dilator's timer now and move on to the switch prompt. */
	skipStep() {
		this.change(skipStep);
		if (this.active?.phase === 'finished') {
			celebrate();
			void keepAwake(false);
		}
	}

	cancel() {
		this.active = null;
		void keepAwake(false);
		this.save();
		this.step();
	}

	updateSettings(settings: Settings) {
		this.settings = settings;
		setVolume(settings.volume / 100);
		this.save();
	}

	skip(slot: SlotId) {
		const now = Date.now();
		this.log = [
			{
				id: crypto.randomUUID(),
				date: this.today,
				slot,
				startedAt: now,
				finishedAt: now,
				skipped: true,
				steps: []
			},
			...this.log
		];
		this.save();
	}

	/** Replaces everything on this device with a (already validated) backup. */
	restoreBackup(backup: {
		settings: Settings;
		log: LogEntry[];
	}): { ok: true } | { ok: false; error: string } {
		if (this.active) {
			return { ok: false, error: 'Finish or cancel the session that is running first.' };
		}
		this.settings = backup.settings;
		this.log = backup.log;
		setVolume(backup.settings.volume / 100);
		this.save();
		return { ok: true };
	}

	/** First run: which ready-made WIH schedule to start from. Next comes the surgery date. */
	chooseProgram(program: ProgramId) {
		if (this.settings.setup !== 'ask-program') return;
		this.updateSettings({
			...$state.snapshot(this.settings),
			phases: wihPhases(program),
			setup: 'ask-date'
		});
	}

	/** First run: the surgery date the user just told us. Next comes "does this look right?". */
	chooseSurgeryDate(date: string) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
		this.updateSettings({
			...$state.snapshot(this.settings),
			startDate: date,
			setup: 'ask-streak'
		});
	}

	/** First run: whether they want the day streak. Next comes "does this look right?". */
	chooseStreak(on: boolean) {
		if (this.settings.setup !== 'ask-streak') return;
		this.updateSettings({ ...$state.snapshot(this.settings), streak: on, setup: 'confirm' });
	}

	/** First run: they've answered the question (yes, or "no, I'll go and fix it in Settings"). */
	finishSetup() {
		if ((this.settings.setup ?? 'done') === 'done') return;
		this.updateSettings({ ...$state.snapshot(this.settings), setup: 'done' });
	}

	removeLog(id: string) {
		this.log = this.log.filter((e) => e.id !== id);
		this.save();
	}
}

export const store = new Store();
