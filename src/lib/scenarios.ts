import { defaultCheckin } from './checkin';
import { addDays, addMonths, dateParts, dayNumber, toDateString } from './dates';
import { defaultSettings } from './defaults';
import { DILATOR_SETS, placeBySize, withSet } from './dilatorSets';
import { resolveSteps } from './dilators';
import { phaseForDay } from './schedule';
import {
	alertStart,
	confirmSwitch,
	finish,
	finishEarly,
	newSession,
	pause,
	ready,
	tick
} from './session';
import { STORAGE_KEYS } from './storageKeys';
import type { ActiveSession, LogEntry, SessionStep, Settings, SetupStage, SlotId } from './types';

/**
 * Named states of the app, each one a whole saved device: settings, history, a session that is running,
 * and the moment the app believes it is. The flow viewer, the screenshot scripts and the tests all open
 * the app in one of these, so "what does it look like when ..." has one answer.
 *
 * They are built with the app's own session functions (`newSession`, `ready`, `tick`, `confirmSwitch`,
 * `finish`), so a change to what a saved session looks like shows up here instead of going stale.
 */
export interface ScenarioState {
	settings: Settings;
	log: LogEntry[];
	active: ActiveSession | null;
	seenMilestones?: string[];
	seenIntros?: string[];
	historyView?: 'calendar';
}

export interface Scenario {
	id: string;
	title: string;
	/** The page to open. */
	path: string;
	/** The moment the app believes it is when it opens (the clock carries on from there). */
	now: number;
	/** A brand-new visitor: nothing saved, and the start page not seen yet. */
	fresh: boolean;
	state: ScenarioState;
	/** Words that must be on the page, so a scenario that stops showing what its title says fails its check. */
	shows: string;
}

/** Wednesday 16 December 2026. Everything that is "today" in a scenario is this date, at its own time. */
const DAY = new Date(2026, 11, 16);
const clock = (hour: number, minute = 0) =>
	new Date(DAY.getFullYear(), DAY.getMonth(), DAY.getDate(), hour, minute).getTime();

const MIN = 60_000;
const READY_MS = 15_000;
/** How long a swap takes when the person switches straight away. */
const SWAP_MS = 20_000;
const WINDOW_MS = MIN;

const today = (now: number) => toDateString(new Date(now));

/** Week 6, a twice-a-day routine with four dilators: the everyday case. */
const EVERYDAY = 43;
/** Week 5: dilator 3 appears for the first time. */
const NEW_DILATOR_DAY = 36;
const REST_DAY = 3;

function settingsFor(now: number, day: number, patch: Partial<Settings> = {}): Settings {
	return {
		...defaultSettings(new Date(now)),
		startDate: addDays(today(now), 1 - day),
		setup: 'done',
		...patch
	};
}

function stepsOn(settings: Settings, date: string): SessionStep[] {
	const phase = phaseForDay(settings.phases, dayNumber(settings.startDate, date));
	return resolveSteps(settings.dilators, phase?.steps ?? []);
}

/**
 * The session as it is `until` ms after it started, going through the real transitions: wait for
 * "Ready", time each dilator, switch after `SWAP_MS`. Past the end it is finished. With `waitAt` the
 * person never switches after that dilator (index), so the session stays on "time to switch".
 */
function play(
	steps: SessionStep[],
	slot: SlotId,
	date: string,
	startAt: number,
	until: number,
	id: string,
	waitAt = -1
): ActiveSession {
	const nowAt = startAt + until;
	let s = newSession(steps, slot, date, startAt, true, id);
	let t = startAt + READY_MS;
	if (nowAt < t) return s;
	s = ready(s, t);
	for (const [i, step] of steps.entries()) {
		const end = t + step.minutes * MIN;
		if (nowAt < end) return tick(s, nowAt);
		s = tick(s, end);
		const swapMs = i === waitAt ? Infinity : SWAP_MS;
		if (s.phase === 'finished' || nowAt < end + swapMs) return s;
		t = end + swapMs;
		s = confirmSwitch(s, t, WINDOW_MS);
	}
	return s;
}

/** A session that ran to the end, as it appears in the history. */
function completed(settings: Settings, now: number, daysBack: number, slot: SlotId, hour: number) {
	const date = addDays(today(now), -daysBack);
	const [y, m, d] = dateParts(date);
	const startAt = new Date(y, m - 1, d, hour, 5).getTime();
	const s = play(stepsOn(settings, date), slot, date, startAt, Infinity, `scn-${date}-${slot}`);
	return finish(s, alertStart(s));
}

/** About when each part of the day's session was done, in the history. */
const HOUR: Record<SlotId, number> = { morning: 8, afternoon: 14, evening: 20, daily: 10 };

/** Every session of the last `days` days (as many a day as the schedule has), newest first. */
function history(settings: Settings, now: number, days: number): LogEntry[] {
	const log: LogEntry[] = [];
	for (let back = 1; back <= days; back++) {
		const date = addDays(today(now), -back);
		const slots = phaseForDay(settings.phases, dayNumber(settings.startDate, date))?.slots ?? [];
		for (const slot of [...slots].reverse())
			log.push(completed(settings, now, back, slot, HOUR[slot]));
	}
	return log;
}

/** The same settings with every phase that has sessions planned for these parts of the day. */
const withSlots = (settings: Settings, slots: SlotId[]): Settings => ({
	...settings,
	phases: settings.phases.map((p) => (p.slots.length > 0 ? { ...p, slots } : p))
});

interface Options {
	title: string;
	path?: string;
	/** What time of day it is (the date is always the same). */
	at?: [hour: number, minute?: number];
	/** The day of the program; day 1 is the surgery date. */
	day?: number;
	setup?: SetupStage;
	/** Days of finished sessions before today. */
	past?: number;
	/** The parts of the day every phase with sessions has (the program's own, when not given). */
	slots?: SlotId[];
	fresh?: boolean;
	shows?: string;
	/** Builds the running session, `until` ms into the real time `now`. */
	session?: (steps: SessionStep[], now: number, date: string) => ActiveSession;
	extra?: (state: ScenarioState, now: number) => void;
}

/** The check-in switched on, with answers on every other session that get better the more recent they are. */
function withCheckins(state: ScenarioState, answered = true) {
	state.settings = { ...state.settings, checkin: { ...defaultCheckin(), on: true } };
	if (!answered) return;
	const bleeding = ['None', 'None', 'Spotting', 'None', 'More', 'Spotting'];
	state.log = state.log.map((e, i) => {
		if (i % 2 === 1 || e.skipped) return e;
		const answers = {
			pain: Math.min(9, 1 + 2 * Math.floor(i / 4)),
			bleeding: bleeding[Math.floor(i / 4) % bleeding.length] ?? 'None',
			insertion: i % 6 === 0 ? 'Easy' : 'OK',
			depth: Math.round((6.5 - Math.min(9, Math.floor(i / 4)) * 0.25) * 4) / 4,
			removal: 'Easy',
			...(i === 2 ? { notes: 'Felt easier today' } : {})
		};
		return { ...e, checkin: { at: e.finishedAt, answers } };
	});
}

/** Soul Source added to the list, and a 28 mm dilator of your own among the others by size. */
function withSoulSourceAndOwn(state: ScenarioState) {
	const soulSource = DILATOR_SETS.find((s) => s.id === 'soul-source');
	const own = { id: 'mine-28', name: 'Mine 28', color: '#a0d8ef', diameterMm: 28 };
	state.settings.dilators = placeBySize(
		soulSource ? withSet(state.settings.dilators, soulSource) : state.settings.dilators,
		own
	);
}

function scenario(id: string, o: Options): Scenario {
	const now = clock(...(o.at ?? [10, 30]));
	const base = settingsFor(now, o.day ?? EVERYDAY, { setup: o.setup ?? 'done' });
	const settings = o.slots ? withSlots(base, o.slots) : base;
	if (o.setup && o.setup !== 'ask-date' && o.setup !== 'done') settings.setupDateChosen = true;
	const date = today(now);
	const state: ScenarioState = {
		settings,
		log: history(settings, now, o.past ?? 0),
		active: o.session ? o.session(stepsOn(settings, date), now, date) : null
	};
	o.extra?.(state, now);
	return {
		id,
		title: o.title,
		path: o.path ?? '/app',
		now,
		fresh: o.fresh ?? false,
		state,
		shows: o.shows ?? ''
	};
}

/** The morning session, `into` ms after it started (and never switched after dilator `waitAt`). */
const morning =
	(into: number, waitAt = -1) =>
	(steps: SessionStep[], now: number, date: string) =>
		play(steps, 'morning', date, now - into, into, 'scn-session', waitAt);

/** The everyday routine (day 43): 5, 10, 10 and 50 minutes. */
const EVERYDAY_MINUTES = [5, 10, 10, 50];

/** How far into the session the timer of dilator `index` runs out, when every swap was quick. */
const endOfStep = (index: number) =>
	READY_MS +
	EVERYDAY_MINUTES.slice(0, index + 1).reduce((sum, minutes) => sum + minutes * MIN, 0) +
	index * SWAP_MS;

/** Three minutes into the second dilator. */
const RUNNING_INTO = endOfStep(0) + SWAP_MS + 3 * MIN;

export const SCENARIOS: readonly Scenario[] = [
	scenario('compatibility', {
		shows: "Can't open the timer yet",
		title: 'Help opening the timer on an older phone',
		path: '/compatibility.html',
		fresh: true
	}),
	scenario('site-home', {
		shows: 'Stay on top of your dilation routine.',
		title: 'Website: front page for a brand-new visitor',
		path: '/',
		fresh: true
	}),
	scenario('site-home-returning', {
		shows: 'Open the web version',
		title: 'Website: front page for someone who uses the web version',
		path: '/',
		at: [9],
		past: 5
	}),
	scenario('site-move', {
		shows: 'Move with a backup',
		title: 'Website: move from the old address',
		path: '/move',
		past: 5
	}),
	scenario('site-get', {
		shows: 'Download the app for the best experience',
		title: 'Website: get the app',
		path: '/get',
		fresh: true
	}),
	scenario('site-testers', {
		shows: 'Test Dilation Timer on Android',
		title: 'Website: join the Google Play closed test',
		path: '/testers',
		fresh: true
	}),
	scenario('site-support', {
		shows: 'Quick answers',
		title: 'Website: support',
		path: '/support',
		fresh: true
	}),
	scenario('site-privacy', {
		shows: 'The short version',
		title: 'Website: privacy',
		path: '/privacy',
		fresh: true
	}),
	scenario('site-whats-new', {
		shows: 'Version 2.1',
		title: "Website: what's new",
		path: '/whats-new',
		fresh: true
	}),
	scenario('site-terms', {
		shows: 'It is not medical advice',
		title: 'Website: terms of use',
		path: '/terms',
		fresh: true
	}),
	scenario('first-run', {
		shows: 'When is your surgery?',
		title: 'First run: surgery date',
		setup: 'ask-date',
		day: 1
	}),
	scenario('setup-program', {
		shows: 'Which schedule would you like?',
		title: 'First run: which schedule?',
		setup: 'ask-program',
		day: 1
	}),
	scenario('setup-dilators', {
		shows: 'Which dilators do you have?',
		title: 'First run: which dilators?',
		setup: 'ask-dilators',
		day: 1
	}),
	scenario('setup-streak', {
		shows: 'Would you like a streak?',
		title: 'First run: day streak',
		setup: 'ask-streak'
	}),
	scenario('setup-sound', {
		shows: 'Sound check',
		title: 'First run: sound check',
		setup: 'ask-sound'
	}),
	scenario('setup-confirm-before-surgery', {
		shows: 'Your surgery is in 10 days',
		title: 'First run: check the plan, surgery still ahead',
		setup: 'confirm',
		day: -9
	}),
	scenario('setup-confirm', {
		shows: 'Does this look right?',
		title: 'First run: check the plan',
		setup: 'confirm'
	}),

	scenario('today-before-surgery', {
		shows: 'Surgery in 10 days',
		title: 'Today, before the surgery',
		day: -9
	}),
	scenario('today-rest', {
		shows: 'No dilation today. Dilation starts in 5 days.',
		title: 'Today, a rest day',
		day: REST_DAY,
		past: 0
	}),
	scenario('today-due', {
		shows: 'Morning Up next',
		title: 'Today, the morning session is due',
		at: [9],
		past: 5
	}),
	scenario('today-announcements', {
		shows: 'Want to test the Android app?',
		title: 'Today: a new announcement',
		past: 5
	}),
	scenario('today-announcements-urgent', {
		shows: 'Important',
		title: 'Today: an important announcement',
		past: 5
	}),
	scenario('today-nicknames', {
		shows: 'Speedbump',
		title: 'Today with nicknames on the dilators',
		past: 5,
		extra: (state) => {
			const names = ['Speedbump', 'The Beast'];
			state.settings.dilators = state.settings.dilators.map((d, i) =>
				i >= 2 && names[i - 2] ? { ...d, nickname: names[i - 2] } : d
			);
		}
	}),
	scenario('today-streak-saved', {
		shows: 'A streak saver covered',
		title: 'Today: a streak saver covered a missed day',
		past: 9,
		extra: (state, now) => {
			// a week and more of everything done, then one evening missed two days ago
			const missed = addDays(today(now), -2);
			state.log = state.log.filter((e) => !(e.date === missed && e.slot === 'evening'));
		}
	}),
	scenario('today-overdue', {
		shows: 'Morning Overdue',
		title: 'Today, the morning session is overdue',
		at: [15],
		past: 5
	}),
	scenario('today-done', {
		shows: 'Morning Done',
		title: 'Today, the morning is done',
		at: [12, 30],
		past: 5,
		extra: (state, now) => {
			state.log.unshift(completed(state.settings, now, 0, 'morning', 8));
		}
	}),
	scenario('today-complete', {
		shows: 'All done for today',
		title: 'Today, all scheduled sessions finished',
		at: [22],
		past: 5,
		extra: (state, now) => {
			state.log.unshift(
				completed(state.settings, now, 0, 'evening', 20),
				completed(state.settings, now, 0, 'morning', 8)
			);
		}
	}),
	scenario('today-three-sessions', {
		shows: 'Afternoon Up next',
		title: 'Today, three sessions a day (the morning is done)',
		at: [13],
		past: 5,
		slots: ['morning', 'afternoon', 'evening'],
		extra: (state, now) => {
			state.log.unshift(completed(state.settings, now, 0, 'morning', 8));
		}
	}),
	scenario('today-soon-again', {
		shows: 'Last session 1 h',
		title: 'Today, the next session is soon after the last one (less than two hours)',
		at: [10, 30],
		past: 5,
		slots: ['morning', 'afternoon', 'evening'],
		extra: (state, now) => {
			state.log.unshift(completed(state.settings, now, 0, 'morning', 8));
		}
	}),
	scenario('today-day-off', {
		shows: 'No session today',
		title: 'Today, a day off in a schedule with sessions every other day',
		at: [9],
		day: 2,
		extra: (state) => {
			state.settings.phases = [
				{
					id: 'every-other-day',
					label: 'Every other day',
					fromDay: 1,
					toDay: null,
					slots: ['morning', 'evening'],
					days: { kind: 'every-other' },
					steps: [{ dilatorId: 'd0', minutes: 20 }]
				}
			];
		}
	}),
	scenario('today-new-dilator', {
		shows: 'New dilator appears!',
		title: 'Today, a new dilator appears',
		day: NEW_DILATOR_DAY,
		at: [9]
	}),
	scenario('today-milestone', {
		shows: 'One month since your surgery',
		title: 'Today, one month since surgery',
		at: [9],
		extra: (state, now) => {
			state.settings.startDate = addMonths(today(now), -1);
		}
	}),
	scenario('today-late-night', {
		shows: 'Still up?',
		title: 'Today, just after midnight: last night’s evening session',
		at: [0, 30],
		past: 3,
		extra: (state, now) => {
			// last night's evening session was never done
			const lastNight = addDays(today(now), -1);
			state.log = state.log.filter((e) => !(e.date === lastNight && e.slot === 'evening'));
		}
	}),

	scenario('timer-start', {
		shows: 'The dilation timer only starts when you press Go.',
		title: 'Timer, waiting for Ready',
		session: morning(10_000)
	}),
	scenario('timer-running', {
		shows: 'Pause + 1 min',
		title: 'Timer, the second dilator running',
		session: morning(RUNNING_INTO)
	}),
	scenario('history-session-running', {
		shows: 'Back to session',
		title: 'History, with a session running (the strip leads back)',
		path: '/app/history',
		past: 5,
		session: morning(RUNNING_INTO)
	}),
	scenario('timer-paused', {
		shows: 'Continue',
		title: 'Timer, paused',
		session: (steps, now, date) => pause(morning(RUNNING_INTO)(steps, now, date), now)
	}),
	scenario('timer-last', {
		shows: 'Finish now',
		title: 'Timer, the last dilator',
		session: morning(endOfStep(2) + SWAP_MS + 20 * MIN)
	}),
	scenario('timer-switch', {
		shows: 'Time to switch',
		title: 'Timer, time to switch',
		session: morning(endOfStep(1) + 20_000, 1)
	}),
	scenario('timer-switch-nudged', {
		shows: 'Time to switch',
		title: 'Timer, still not switched: the gentle nudge',
		past: 5,
		session: morning(endOfStep(1) + 100_000, 1)
	}),
	scenario('timer-switch-counting-up', {
		shows: 'Swapping for',
		title: 'Timer, time to switch with the countdown turned off: it only counts up',
		past: 5,
		session: morning(endOfStep(1) + 100_000, 1),
		extra: (state) => {
			state.settings = { ...state.settings, swapCountdown: false };
		}
	}),
	scenario('timer-switch-no-clock', {
		shows: 'Take your time',
		title:
			'Timer, time to switch with the countdown and the swap timer both turned off: no clock at all',
		past: 5,
		session: morning(endOfStep(1) + 100_000, 1),
		extra: (state) => {
			state.settings = { ...state.settings, swapCountdown: false, showSwapTimer: false };
		}
	}),
	scenario('timer-early', {
		shows: 'Thank you for showing up',
		title: 'Timer, stopped before halfway',
		session: (steps, now, date) => finishEarly(morning(RUNNING_INTO)(steps, now, date), now)
	}),
	scenario('timer-return', {
		shows: 'Welcome back',
		title: 'Timer, first minute back after a break',
		session: morning(READY_MS + 10_000),
		extra: (state, now) => {
			state.log = [completed(state.settings, now, 9, 'morning', 8)];
			state.settings.messages.welcome = [`Welcome back ♡ It's good to see you again!`];
		}
	}),
	scenario('timer-finished', {
		shows: 'All done, you did it!',
		title: 'Timer, the end screen',
		session: morning(endOfStep(3) + 30_000)
	}),

	scenario('timer-finished-checkin', {
		shows: 'How did it go?',
		title: 'Timer, the end screen with the check-in',
		session: morning(endOfStep(3) + 30_000),
		extra: (state) => withCheckins(state, false)
	}),

	scenario('history', {
		shows: 'Statistics Time per dilator',
		title: 'History',
		path: '/app/history',
		past: 12
	}),
	scenario('history-calendar', {
		shows: 'Calendar',
		title: 'History: month calendar and session details',
		path: '/app/history',
		past: 21,
		extra: (state, now) => {
			state.historyView = 'calendar';
			state.log = state.log.filter(
				(e) => e.date !== '2026-12-09' && !(e.date === '2026-12-12' && e.slot === 'evening')
			);
			state.log.unshift(completed(state.settings, now, 0, 'morning', 8));
			withCheckins(state);
		}
	}),
	scenario('stats', {
		shows: 'Time with each dilator',
		title: 'Statistics',
		path: '/app/history/stats',
		past: 12
	}),
	scenario('history-checkin', {
		shows: 'Pain or discomfort: 1/10',
		title: 'History, with check-ins',
		path: '/app/history',
		past: 12,
		extra: (state) => withCheckins(state)
	}),
	scenario('stats-checkin', {
		shows: "How it's been feeling",
		title: 'Statistics, with the check-in trends',
		path: '/app/history/stats',
		past: 21,
		extra: (state) => withCheckins(state)
	}),
	scenario('year', {
		shows: 'a lot of looking after yourself',
		title: 'Your year, looked back on',
		path: '/app/history/year',
		past: 42
	}),
	scenario('custom', {
		shows: 'Pick how long you have.',
		title: 'Custom session',
		path: '/app/custom',
		past: 5
	}),
	scenario('settings', {
		shows: 'Sound & alerts',
		title: 'Settings',
		path: '/app/settings',
		past: 5
	}),
	scenario('settings-checkin', {
		shows: 'Ask after each session',
		title: 'Settings: check-in',
		path: '/app/settings/checkin',
		past: 5,
		extra: (state) => withCheckins(state, false)
	}),
	scenario('settings-announcements', {
		shows: 'Want to test the Android app?',
		title: 'Settings: About the App',
		path: '/app/settings/announcements',
		past: 5
	}),
	scenario('settings-schedule', {
		shows: 'Each phase covers a range of days',
		title: 'Settings: schedule',
		path: '/app/settings/schedule',
		past: 5
	}),
	scenario('settings-schedule-mixed', {
		shows: 'Mix dilators from different sets',
		title: 'Settings: schedule, with Soul Source added and a 28 mm dilator of your own',
		path: '/app/settings/schedule',
		past: 5,
		extra: withSoulSourceAndOwn
	}),
	scenario('settings-about-mixed', {
		shows: 'Sets of dilators',
		title: 'Settings: Your recovery, with Soul Source added and a 28 mm dilator of your own',
		path: '/app/settings/about',
		past: 5,
		extra: withSoulSourceAndOwn
	}),
	scenario('settings-session', {
		shows: 'Show preparation timer',
		title: 'Settings: session start and finish',
		path: '/app/settings/session',
		past: 5
	}),
	scenario('settings-swapping', {
		shows: 'Detailed swap settings',
		title: 'Settings: swapping',
		path: '/app/settings/swapping',
		past: 5
	}),
	scenario('settings-alerts', {
		shows: 'Alarm sound',
		title: 'Settings: sound and alerts',
		path: '/app/settings/alerts',
		past: 5
	}),
	scenario('settings-data', {
		shows: 'Back up your data',
		title: 'Settings: your data',
		path: '/app/settings/data',
		past: 5
	}),
	scenario('settings-encouragement', {
		shows: 'Your little friend',
		title: 'Settings: encouragement',
		path: '/app/settings/encouragement',
		past: 5
	}),
	scenario('settings-about', {
		shows: 'Day 1 (your surgery date)',
		title: 'Settings: dilators and about',
		path: '/app/settings/about',
		past: 5
	}),
	scenario('privacy', {
		shows: 'The short version',
		title: 'Privacy',
		path: '/app/settings/privacy'
	}),
	scenario('terms', {
		shows: 'It is not medical advice',
		title: 'Terms of use',
		path: '/app/settings/terms'
	})
];

export function getScenario(id: string): Scenario | undefined {
	return SCENARIOS.find((s) => s.id === id);
}

/** What the scenario puts in `localStorage`, key by key, exactly as the app itself would have saved it. */
export function storageEntries(s: Scenario): Record<string, string> {
	if (s.fresh) return {};
	const { settings, log, active, seenMilestones, seenIntros } = s.state;
	return {
		[STORAGE_KEYS.store]: JSON.stringify({ settings, log, active }),
		[STORAGE_KEYS.welcome]: 'web',
		...(s.state.historyView ? { [STORAGE_KEYS.historyView]: s.state.historyView } : {}),
		...(seenMilestones ? { [STORAGE_KEYS.milestonesSeen]: JSON.stringify(seenMilestones) } : {}),
		...(seenIntros ? { [STORAGE_KEYS.introsSeen]: JSON.stringify(seenIntros) } : {})
	};
}
