import {
	celebrate,
	chime,
	cueGo,
	cueStart,
	cueSwitched,
	fadeOutCelebration,
	keepAwake,
	ping,
	setAppActive,
	setSoundPack,
	setVolume,
	soundReady,
	startAlarm,
	stopAlarm,
	unlock
} from './alarm';
import { addDoneSession } from './addSession';
import { checkinOf, withCheckin, type Answers } from './checkin';
import { toDateString, toTimeString } from './dates';
import { planBackgroundAlerts } from './backgroundAlerts';
import { alignLog, renamedKeys } from './dilatorLinks';
import { applyMotion } from './motion';
import { nativeAudioAvailable, soundPacksAvailable, stopNative } from './nativeAudio';
import {
	packsOwned,
	pricedOffers,
	unlocked,
	usablePack,
	type PackPrices,
	type ProductId
} from './packOffers';
import { applyTelemetry, signal } from './telemetry';
import { buyProduct, loadOwned, loadPrices, reportNotOwned, restoreOwned } from './purchases';
import {
	armAlerts,
	clearReminderNotifications,
	disarmAlerts,
	getAlertsPermission,
	notificationsAvailable,
	requestAlertsPermission,
	sendAppToBackground,
	sendTestAlert,
	setNotificationSoundPack,
	snoozeReminder,
	syncReminders,
	watchAppState,
	watchReminderActions,
	type AlertsPermission,
	type ReminderAction
} from './notifications';
import {
	canOfferReminders as offerReminders,
	planReminders,
	planReminderTap,
	reminderSyncKey,
	snoozeBody,
	snoozeSaid
} from './reminders';
import {
	chooseDilators as withDilators,
	goBack as withStepBack,
	chooseProgram as withProgram,
	chooseStreak as withStreak,
	chooseSurgeryDate as withSurgeryDate,
	finishSetup as withSetupFinished,
	finishSoundCheck as withSoundChecked,
	isSettingUp
} from './setup';
import { defaultSettings } from './defaults';
import type { DilatorSet } from './dilatorSets';
import type { Swap } from './dilatorSwap';
import {
	ADJUST_MS,
	adjust,
	chillOut,
	restartWait,
	extendSwitchWindow,
	finishEarly,
	pause,
	resume,
	skipStep
} from './session';
import { nativePlatform } from './platform';
import {
	hideSessionNotice,
	noticeKey,
	planSessionNotice,
	showSessionNotice
} from './sessionNotice';
import { milestoneToShow, type Milestone } from './milestones';
import { learnSwitches, smartRows } from './switchHistory';
import {
	configuredWindowMs,
	currentWindowMs,
	isNudging,
	smartTimerOn as isSmart,
	swapCountdownOn,
	swapTimerShown,
	swappingToNewDilator as isSwappingToNew,
	windowForStep,
	windowLeftMs
} from './switchPolicy';
import {
	conqueredDilators,
	introKeys,
	pendingIntro,
	pushBackIntro,
	type DilatorIntro,
	type PushBackNote
} from './newDilators';
import {
	beginCue,
	beginCustomSession,
	beginSession,
	confirmStep,
	fanfarePlaying,
	fileSession,
	restoreBlockedBy,
	skippedEntry,
	stepSession,
	type StepCue
} from './sessionFlow';
import { readSaved, readStrings, remember, writeSaved, type Saved } from './persistence';
import { STORAGE_KEYS } from './storageKeys';
import { SyncController, type SyncView } from './syncController';
import { availableProviders } from './syncProviders';
import {
	lateNightSession,
	nextOpenSlot,
	phaseForDate,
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
	SoundPackId,
	Step
} from './types';

const KEY = STORAGE_KEYS.store;
const SEEN_KEY = STORAGE_KEYS.milestonesSeen;
const INTROS_KEY = STORAGE_KEYS.introsSeen;
const HINTS_KEY = STORAGE_KEYS.hintsSeen;
/** How long the "time to switch" ears cue stays up. */
const CUE_MS = 3500;
/** A saved list of words from this device, or null when there is none or it cannot be read. */
function readStoredStrings(key: string): string[] | null {
	try {
		return readStrings(localStorage.getItem(key));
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
	/** One-time hints (ids) that have been shown, so they are not shown again. */
	seenHints = $state<string[]>([]);
	pushBackNote = $state<PushBackNote | null>(null);
	/** Syncing between phones (see syncController.ts): what the Data page shows. */
	sync = $state<SyncView>({ provider: null, lastAt: null, busy: false, note: '', canUndo: false });
	/** Goes up when a sync or an undo took over settings, so open Settings pages show them. */
	settingsRevision = $state(0);
	private syncing = new SyncController({
		places: availableProviders,
		read: (key) => localStorage.getItem(key),
		write: (key, text) => localStorage.setItem(key, text),
		remove: (key) => localStorage.removeItem(key),
		state: () => ({
			settings: $state.snapshot(this.settings),
			log: $state.snapshot(this.log),
			sessionRunning: this.active !== null
		}),
		apply: (merged) => {
			this.log = merged.state.log;
			if (merged.settingsAdopted) this.takeSettings(merged.state.settings);
			this.log = alignLog(this.log, this.settings.dilators);
			this.save();
		},
		restore: (copy) => {
			this.log = copy.log;
			this.takeSettings(copy.settings);
			this.save();
		},
		now: () => Date.now(),
		newId: () => crypto.randomUUID(),
		later: (task, ms) => {
			const timer = setTimeout(task, ms);
			return () => clearTimeout(timer);
		},
		show: (view) => (this.sync = view)
	});
	/** The sound packs bought (iPhone app): the phone asks the App Store, nothing is stored by the app. */
	packsOwned = $state<SoundPackId[]>([]);
	/** What the packs cost here, as the App Store writes it, once it has answered. */
	packPrices = $state<PackPrices | 'restricted'>();
	private packRefresh = 0;
	private ownershipRequest = 0;
	/** Something is being bought or restored, so the buttons wait. */
	packBusy = $state(false);
	/** What happened to the last purchase, in words. */
	packNote = $state('');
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
		return milestoneToShow(this.settings, this.today, this.seenMilestones);
	}

	dismissMilestone(id: string) {
		if (this.seenMilestones.includes(id)) return;
		// it only has to remember the last few days' worth
		this.seenMilestones = remember(this.seenMilestones, [id], 40);
		try {
			localStorage.setItem(SEEN_KEY, JSON.stringify(this.seenMilestones));
		} catch {
			// private mode: it simply shows again next time
		}
	}

	/** The "new dilator appears!" message to show today, or null (also while setting up). */
	get dilatorIntro(): DilatorIntro | null {
		if (isSettingUp(this.settings)) return null;
		return pendingIntro(this.settings, this.today, this.seenIntros);
	}

	/** A one-time hint was seen (or acted on): do not show it again. */
	markHintSeen(id: string) {
		if (this.seenHints.includes(id)) return;
		this.seenHints = remember(this.seenHints, [id], 20);
		try {
			localStorage.setItem(HINTS_KEY, JSON.stringify(this.seenHints));
		} catch {
			// private mode: it simply shows again next time
		}
	}

	/** "Okay here we go": the new dilator is known, don't ask about it again. */
	acknowledgeIntro() {
		const intro = this.dilatorIntro;
		if (!intro) return;
		this.seenIntros = remember(this.seenIntros, introKeys(this.settings, intro), 60);
		try {
			localStorage.setItem(INTROS_KEY, JSON.stringify(this.seenIntros));
		} catch {
			// private mode: it simply asks again next time
		}
	}

	/** "Not sure": start the phase that brings in the new dilator `days` later. */
	pushBackIntro(days: number) {
		const intro = this.dilatorIntro;
		if (!intro) return;
		const settings = $state.snapshot(this.settings);
		const pushed = pushBackIntro(settings, intro, days);
		if (!pushed) return;
		this.updateSettings({ ...settings, phases: pushed.phases });
		this.pushBackNote = pushed.note;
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
		return offerReminders(this.settings, notificationsAvailable());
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
		const key = reminderSyncKey(plan, quiet, this.settings.soundPack);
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
		const plan = planReminderTap(action, extra, this.today, this.todaySlots, this.active !== null);
		void clearReminderNotifications({ pendingSnooze: plan.clearSnooze });
		if (plan.start) this.start(plan.start);
		if (plan.openToday) this.reminderOpened++;
		if (plan.snooze) await this.snoozeReminderFor(plan.snooze.slot, plan.snooze.date);
		if (plan.say) this.tellAboutReminder(plan.say);
		if (plan.background) void sendAppToBackground();
	}

	/** "Remind me again": the same reminder, a few minutes from now. */
	private async snoozeReminderFor(slot: SlotId, date: string) {
		const worked = await snoozeReminder(
			slot,
			date,
			snoozeBody(slot),
			'Ready when you are.',
			this.settings.volume === 0
		);
		this.tellAboutReminder(snoozeSaid(worked));
		void sendAppToBackground();
	}

	/** The swaps in your history, for your usual swap time per dilator. */
	private switchHistory = $derived(learnSwitches(this.log, this.settings.swapOverrides ?? {}));

	/** The smart timer is on: nudges adapt to your usual swap times. */
	get smartTimerOn() {
		return isSmart(this.settings);
	}

	/**
	 * How long to wait before nudging about the swap to dilator `step` of this session: how long you
	 * usually take to switch to that dilator, but at least the gentle window from Settings.
	 */
	switchWindowFor = (step: number): number =>
		windowForStep(this.settings, this.switchHistory, this.active, step);

	/** The countdown and the nudging while swapping is on. Off, the swap is only counted up. */
	get swapCountdown() {
		return swapCountdownOn(this.settings);
	}

	/** With the countdown off: the clock counting up how long the swap takes is on screen. */
	get swapTimerShown() {
		return swapTimerShown(this.settings);
	}

	/** The swap in progress is to a dilator you have never used before. */
	get swappingToNewDilator(): boolean {
		return isSwappingToNew(this.settings, this.switchHistory, this.active);
	}

	/** The same for the swap that is happening (or about to happen) right now. */
	get switchWindowMs() {
		return currentWindowMs(this.settings, this.switchHistory, this.active);
	}

	/** What the smart timer does for each dilator, for Settings. */
	get smartTimerRows() {
		return smartRows(
			this.switchHistory,
			this.settings.dilators.map((d) => d.name),
			configuredWindowMs(this.settings)
		);
	}

	/** True once the switch window after a finished timer has run out. */
	get escalated() {
		return isNudging(this.settings, this.switchHistory, this.active, this.now);
	}

	get switchWindowLeft() {
		return windowLeftMs(this.settings, this.switchHistory, this.active, this.now);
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
		if (isSettingUp(this.settings)) return null;
		return lateNightSession(this.settings, this.today, toTimeString(new Date(this.now)), this.log);
	}

	get nextSlot() {
		return nextOpenSlot(this.todaySlots);
	}

	get todayPhase() {
		return phaseForDate(this.settings, this.today);
	}

	/** The volume, the sound pack and the movement of these settings: the alarm, the locked-screen notifications, the page. */
	private applySound(settings: Settings) {
		applyMotion(settings.motion);
		setVolume(settings.volume / 100);
		// a pack that was chosen in a build that had them is ignored in one that does not
		const pack = soundPacksAvailable()
			? usablePack(settings.soundPack, this.packsOwned)
			: undefined;
		setSoundPack(pack);
		setNotificationSoundPack(pack);
	}

	/** Asks the App Store what is owned and what it costs. The pack that was chosen plays once it is known to be yours. */
	async refreshPacks() {
		if (this.packBusy || !soundPacksAvailable()) return;
		await this.loadPacks();
	}

	private async loadPacks() {
		const refresh = ++this.packRefresh;
		const ownership = ++this.ownershipRequest;
		this.packPrices = undefined;
		const [owned, prices] = await Promise.all([loadOwned(), loadPrices()]);
		if (refresh === this.packRefresh) this.packPrices = prices;
		// Restore supersedes an outstanding ownership check, but its prices are still useful.
		if (ownership === this.ownershipRequest) this.updatePacksOwned(owned);
	}

	private updatePacksOwned(bought: ProductId[] | null) {
		if (bought === null) return;
		this.packsOwned = packsOwned(bought);
		this.applySound(this.settings);
	}

	async buyPack(product: ProductId) {
		if (this.packBusy) return;
		if (!pricedOffers(this.packsOwned, this.packPrices).some((offer) => offer.product === product))
			return;
		this.packBusy = true;
		this.packNote = '';
		const result = await buyProduct(product);
		if (result === 'purchased') {
			await this.loadPacks();
			if (unlocked(product, this.packsOwned)) {
				this.packNote = 'Yay, it is yours now ♡';
			} else {
				void reportNotOwned(product);
				this.packNote = "Couldn't unlock your purchase yet. Tap Restore purchases ♡";
			}
		} else if (result === 'pending') {
			this.packNote = 'Waiting for approval. It will unlock by itself once it is approved ♡';
		} else if (result === 'failed') {
			this.packNote =
				"Couldn't confirm your purchase. If you were charged, tap Restore purchases ♡";
			await this.loadPacks();
		}
		this.packBusy = false;
	}

	async restorePacks() {
		if (this.packBusy) return;
		this.packBusy = true;
		this.packNote = '';
		const bought = await restoreOwned();
		if (bought !== null) this.ownershipRequest++;
		this.updatePacksOwned(bought);
		this.packNote =
			bought === null
				? "Couldn't reach the App Store. Try again in a moment ♡"
				: packsOwned(bought).length > 0
					? 'All your packs are back ♡'
					: 'No purchases found for this Apple account yet.';
		this.packBusy = false;
	}

	/** Settings that came from outside (another phone, an undo): sounds follow, and open Settings pages are told. */
	private takeSettings(settings: Settings) {
		this.settings = settings;
		this.applySound(settings);
		this.settingsRevision++;
	}

	/** The places this app can sync to. Empty until one is built into the app. */
	get syncPlaces() {
		return availableProviders();
	}

	startSync = (place: string) => this.syncing.start(place);
	stopSync = () => this.syncing.stop();
	syncNow = () => this.syncing.run(true);
	undoLastSync = () => (this.active ? false : this.syncing.undo());

	boot() {
		if (this.timer) return;
		this.syncing.load();
		this.loadSaved();
		this.seenMilestones = readStoredStrings(SEEN_KEY) ?? this.seenMilestones;
		this.seenIntros = readStoredStrings(INTROS_KEY) ?? this.seenIntros;
		this.seenHints = readStoredStrings(HINTS_KEY) ?? this.seenHints;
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
		void this.refreshPacks();
		void this.syncing.run();
		if (this.sessionInProgress) void keepAwake(true);
		this.syncLiveNotice(); // also clears a Live Activity left over from before the app was last closed
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState !== 'visible') return;
			this.step();
			if (this.sessionInProgress) void keepAwake(true);
			void this.syncing.run();
		});
	}

	/** A session that has not finished yet, so the screen should stay on. */
	private get sessionInProgress() {
		return this.active !== null && this.active.phase !== 'finished';
	}

	/** What the last visit saved: settings, history and a session that was still running. */
	private loadSaved() {
		let raw: string | null = null;
		try {
			raw = localStorage.getItem(KEY);
		} catch {
			// storage is not available: start from the defaults
		}
		const { hasData, saved } = readSaved(raw);
		this.hasSavedData = hasData;
		applyTelemetry(saved?.settings ?? this.settings, localStorage, true);
		if (!saved) return;
		this.settings = saved.settings;
		this.applySound(this.settings);
		this.log = saved.log;
		this.active = saved.active;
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
		const data: Saved = {
			settings: $state.snapshot(this.settings),
			log: $state.snapshot(this.log),
			active: $state.snapshot(this.active)
		};
		localStorage.setItem(KEY, writeSaved(data));
		this.hasSavedData = true;
		this.syncing.soon();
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
		const key = noticeKey(notice);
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
		const plan = stepSession(s, this.now, currentWindowMs(this.settings, this.switchHistory, s));
		if (plan.changed) {
			if (plan.releaseScreen) void keepAwake(false);
			this.playCue(plan.cue);
			this.active = plan.next;
			this.save();
		}
		if (plan.file) {
			this.complete();
			return;
		}
		if (plan.alarm) startAlarm(plan.alarm);
		else stopAlarm();
	}

	/** When the fanfare for the end of the session began, while the end screen is up. */
	private celebratedAt: number | null = null;

	private playCue(cue: StepCue | null) {
		if (cue === 'celebrate') {
			this.celebratedAt = this.now;
			celebrate();
		} else if (cue === 'chime') chime();
		else if (cue === 'ping') {
			this.cueUntil = this.now + CUE_MS;
			ping();
		}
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

	/**
	 * The end screen's "Yay" button: files the session away and clears the screen. When it was tapped, a fanfare that is
	 * still playing fades into the short "I switched" sound.
	 */
	acknowledgeFinish(answers?: Answers, tapped = false) {
		if (this.active?.phase !== 'finished') return;
		if (tapped) {
			if (fanfarePlaying(this.celebratedAt, Date.now())) fadeOutCelebration();
			cueSwitched();
		}
		this.celebratedAt = null;
		this.complete(answers);
	}

	/** The last dilator is done: log the session (ending when the timer ended) and clear it. */
	private complete(answers?: Answers) {
		const s = this.active;
		if (!s) return;
		this.log = alignLog(fileSession(this.log, s), this.settings.dilators);
		if (answers)
			this.log = withCheckin(this.log, s.id, answers, checkinOf(this.settings).fields, Date.now());
		this.active = null;
		stopAlarm();
		void keepAwake(false);
		this.save();
		signal('Session.finished');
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
		if (this.active) return;
		const session = beginSession(this.settings, phase, slot, date, Date.now());
		if (session) this.launch(session);
	}

	/** A session is about to run: let the sound play, ask for alerts, hold the screen, and say hello. */
	private launch(session: ActiveSession) {
		unlock();
		void this.askForAlertPermission();
		void clearReminderNotifications({ pendingSnooze: true }); // no reminders while a session runs
		this.active = session;
		void keepAwake(true);
		this.save();
		signal('Session.started');
		if (beginCue(session) === 'sparkle') cueStart();
		else cueGo();
	}

	/**
	 * Starts a session made up on the spot, instead of today's routine. `slot` is the schedule slot it
	 * stands in for (so Today counts it as done), or null for an extra session.
	 */
	startCustom(steps: Step[], slot: SlotId | null): boolean {
		if (this.active) return false;
		const session = beginCustomSession(this.settings, steps, slot, this.today, Date.now());
		if (!session) return false;
		this.launch(session);
		return true;
	}

	confirm() {
		if (!this.active) return;
		unlock();
		const { next, cue } = confirmStep(this.active, Date.now(), this.switchWindowMs);
		this.active = next;
		this.save();
		this.step();
		// after step(), which silences a ringing alarm, so the cue is not cut off by it
		if (cue === 'go') cueGo();
		else if (cue === 'switched') cueSwitched();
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
		if (this.active?.phase !== 'running') return;
		this.endStep(skipStep);
	}

	finishEarly() {
		if (this.active?.phase !== 'running' && this.active?.phase !== 'switch') return;
		this.endStep(finishEarly);
	}

	/** A tap gets one short cue whether it takes us to the switch or the finish screen. */
	private endStep(action: typeof skipStep) {
		this.change(action);
		cueSwitched();
		if (this.active?.phase === 'finished') void keepAwake(false);
	}

	cancel() {
		this.active = null;
		void keepAwake(false);
		this.save();
		this.step();
	}

	updateSettings(typed: Settings) {
		// a swap time set by hand stays with its dilator when that is renamed
		const swapOverrides = renamedKeys(typed.swapOverrides, this.settings.dilators, typed.dilators);
		const moved = swapOverrides !== typed.swapOverrides;
		const settings = moved ? { ...typed, swapOverrides } : typed;
		this.syncing.settingsChanged(this.settings, settings);
		this.settings = settings;
		// a renamed dilator is still the same one in the history
		this.log = alignLog(this.log, settings.dilators);
		if (moved) this.settingsRevision++;
		this.applySound(settings);
		applyTelemetry(settings, localStorage);
		this.save();
	}

	skip(slot: SlotId) {
		this.log = [skippedEntry(slot, this.today, Date.now(), crypto.randomUUID()), ...this.log];
		this.save();
	}

	/** Replaces everything on this device with a (already validated) backup. */
	restoreBackup(backup: {
		settings: Settings;
		log: LogEntry[];
	}): { ok: true } | { ok: false; error: string } {
		const blocked = restoreBlockedBy(this.active);
		if (blocked) return { ok: false, error: blocked };
		const kept = new Set(backup.log.map((e) => e.id));
		this.syncing.replaced(this.log.filter((e) => !kept.has(e.id)).map((e) => e.id));
		this.settings = backup.settings;
		this.log = backup.log;
		this.applySound(backup.settings);
		applyTelemetry(backup.settings, localStorage);
		this.save();
		return { ok: true };
	}

	/** First run: which ready-made WIH schedule to start from. Next come the dilators. */
	chooseProgram(program: ProgramId) {
		this.answerSetup(withProgram($state.snapshot(this.settings), program));
	}

	/** First run: which sets of dilators they have, and what takes the place of the ones in the schedule they don't. */
	chooseDilators(owned: readonly DilatorSet[], swap: Swap) {
		this.answerSetup(withDilators($state.snapshot(this.settings), owned, swap));
	}

	/** First run: back to the question before this one. */
	goBack() {
		this.answerSetup(withStepBack($state.snapshot(this.settings)));
	}

	/** First run: the surgery date the user just told us. */
	chooseSurgeryDate(date: string) {
		this.answerSetup(withSurgeryDate($state.snapshot(this.settings), date));
	}

	/** First run: whether they want the day streak. Next comes "does this look right?". */
	chooseStreak(on: boolean) {
		this.answerSetup(withStreak($state.snapshot(this.settings), on));
	}

	finishSoundCheck() {
		this.answerSetup(withSoundChecked($state.snapshot(this.settings)));
	}

	/** First run: they've answered the question (yes, or "no, I'll go and fix it in Settings"). */
	finishSetup() {
		this.answerSetup(withSetupFinished($state.snapshot(this.settings)));
	}

	private answerSetup(next: Settings | null) {
		if (next) this.updateSettings(next);
	}

	/** "I did one that isn't here": a done session put in the history afterwards, from that day's schedule. */
	addSession(
		date: string,
		slot: SlotId,
		time: string
	): { ok: true } | { ok: false; error: string } {
		const added = addDoneSession(
			$state.snapshot(this.settings),
			$state.snapshot(this.log),
			{ date, slot, time, id: crypto.randomUUID() },
			Date.now(),
			this.today
		);
		if (!added.ok) return added;
		if (added.replaced) this.syncing.deleted([added.replaced]);
		this.log = alignLog(added.log, this.settings.dilators);
		this.save();
		return { ok: true };
	}

	/** Adds, changes or (with no answers) removes how a logged session felt. */
	saveCheckin(id: string, answers: Answers) {
		this.log = withCheckin(this.log, id, answers, checkinOf(this.settings).fields, Date.now());
		this.save();
	}

	removeLog(id: string) {
		this.removeLogs([id]);
	}

	removeLogs(ids: readonly string[]) {
		const removed = new Set(ids);
		this.syncing.deleted(ids);
		this.log = this.log.filter((e) => !removed.has(e.id));
		this.save();
	}
}

export const store = new Store();
