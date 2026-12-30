import { describe, expect, it } from 'vitest';
import { defaultSettings } from './defaults';
import { must } from './must';
import { confirmSwitch, finishEarly, pause, ready, sessionOverview, tick } from './session';
import {
	beginCue,
	beginCustomSession,
	beginSession,
	confirmStep,
	fileSession,
	fanfarePlaying,
	FINISH_SCREEN_MS,
	restoreBlockedBy,
	skippedEntry,
	stepSession,
	usableSteps
} from './sessionFlow';
import type { ActiveSession, Phase, Step } from './types';

const MIN = 60_000;
const SEC = 1000;
const T0 = 1_800_000_000_000;
const WINDOW = MIN;
const settings = defaultSettings();
const steps: Step[] = [
	{ dilatorId: 'd1', minutes: 5 },
	{ dilatorId: 'd2', minutes: 10 }
];

/** A session that began at T0 and whose first timer is running from T0. */
function running(extra: Partial<typeof settings> = {}, list: Step[] = steps): ActiveSession {
	const session = must(
		beginCustomSession({ ...settings, ...extra }, list, 'morning', '2026-12-16', T0, 'a-session'),
		'a session'
	);
	return ready(session, T0);
}
const firstEnds = T0 + 5 * MIN;

describe('each quarter of a second, for a session that is running', () => {
	it('does nothing while a timer is simply running', () => {
		const s = running();
		const plan = stepSession(s, T0 + MIN, WINDOW);
		expect(plan).toEqual({
			next: s,
			changed: false,
			cue: null,
			releaseScreen: false,
			file: false,
			alarm: null
		});
		expect(plan.next).toBe(s);
	});

	it('chimes once, with ten seconds to go', () => {
		const plan = stepSession(running(), firstEnds - 5 * SEC, WINDOW);
		expect(plan.changed).toBe(true);
		expect(plan.next.warned).toBe(true);
		expect(plan.cue).toBe('chime');
		const again = stepSession(plan.next, firstEnds - 4 * SEC, WINDOW);
		expect(again.cue).toBeNull();
	});

	it('pings when a timer ends and there is another dilator, without the alarm yet', () => {
		const plan = stepSession(running(), firstEnds + SEC, WINDOW);
		expect(plan.next.phase).toBe('switch');
		expect(plan.cue).toBe('ping');
		expect(plan.releaseScreen).toBe(false);
		expect(plan.alarm).toBeNull();
	});

	it('celebrates when the last timer ends, and lets the screen go to sleep', () => {
		const lastEnds = firstEnds + 10 * MIN;
		const switched = ready(running(), T0);
		const second = {
			...switched,
			stepIndex: 1,
			stepStartedAt: firstEnds,
			phase: 'running' as const
		};
		const plan = stepSession(second, lastEnds + SEC, WINDOW);
		expect(plan.next.phase).toBe('finished');
		expect(plan.cue).toBe('celebrate');
		expect(plan.releaseScreen).toBe(true);
		expect(plan.alarm).toBeNull();
	});

	it('knows the fanfare is playing from when it began until its last note is over', () => {
		expect(fanfarePlaying(null, T0)).toBe(false);
		expect(fanfarePlaying(T0, T0 + 5 * SEC)).toBe(true);
		expect(fanfarePlaying(T0, T0 + 7 * SEC)).toBe(false); // 2 gaps of 2.3s, then 2s
	});

	it('stays quiet about something that happened while the app was asleep', () => {
		const plan = stepSession(running(), firstEnds + 5 * MIN, WINDOW);
		expect(plan.next.phase).toBe('switch');
		expect(plan.changed).toBe(true);
		expect(plan.cue).toBeNull();
	});

	it('does nothing while it is paused', () => {
		const paused = { ...running(), pausedAt: T0 + MIN };
		const plan = stepSession(paused, T0 + 20 * MIN, WINDOW);
		expect(plan.changed).toBe(false);
		expect(plan.cue).toBeNull();
	});

	it('pings when the last planned time is up and the session carries on (keep going)', () => {
		const one = running({ keepGoingOnLast: true }, [{ dilatorId: 'd1', minutes: 5 }]);
		const plan = stepSession(one, firstEnds + SEC, WINDOW);
		expect(plan.next.phase).toBe('running');
		expect(plan.next.overrun).toBe(true);
		expect(plan.cue).toBe('ping');
		expect(plan.releaseScreen).toBe(false);
	});
});

describe('the alarm', () => {
	const switching = (): ActiveSession => stepSession(running(), firstEnds + SEC, WINDOW).next;

	it('rings once the switch window has run out, saying which dilator to switch to', () => {
		const plan = stepSession(switching(), firstEnds + WINDOW + 5 * SEC, WINDOW);
		expect(plan.changed).toBe(false);
		expect(plan.alarm).toBe('Switch to Dilator 2');
	});

	it('is quiet inside the window, and quiet when nothing is waiting to be switched', () => {
		expect(stepSession(switching(), firstEnds + 30 * SEC, WINDOW).alarm).toBeNull();
		expect(stepSession(running(), T0 + MIN, WINDOW).alarm).toBeNull();
	});

	it('is quiet once the window has been made longer', () => {
		expect(stepSession(switching(), firstEnds + WINDOW + 5 * SEC, 5 * MIN).alarm).toBeNull();
	});
});

describe('Stop and save', () => {
	it('keeps earlier steps and the partial timer, leaving unstarted dilators out of the summary and log', () => {
		const s = running({}, [...steps, { dilatorId: 'd3', minutes: 20 }]);
		const next = confirmSwitch(tick(s, firstEnds), firstEnds + 20 * SEC);
		const now = firstEnds + 50 * SEC;
		const done = finishEarly(next, now);
		expect(done.phase).toBe('finished');
		expect(sessionOverview(done, now).rows.map((row) => row.status)).toEqual(['done', 'done']);
		expect(fileSession([], done)[0]).toMatchObject({
			id: s.id,
			slot: 'morning',
			custom: true,
			finishedAt: now,
			steps: [
				{ dilatorId: 'd1', actualSeconds: 320 },
				{ dilatorId: 'd2', actualSeconds: 30, switchSeconds: 20 }
			]
		});
		expect(s.steps).toHaveLength(3);
	});

	it('excludes even a long pause or unfinished swap and still leaves time for a check-in', () => {
		for (const s of [pause(running(), T0 + MIN), tick(running(), firstEnds)]) {
			const now = firstEnds + FINISH_SCREEN_MS + MIN;
			const done = finishEarly(s, now);
			expect(stepSession(done, now, WINDOW)).toMatchObject({ alarm: null, file: false });
			expect(stepSession(done, now + FINISH_SCREEN_MS, WINDOW).file).toBe(true);
			expect(fileSession([], done)[0]?.steps).toMatchObject([
				{ actualSeconds: s.phase === 'switch' ? 300 : 60 }
			]);
		}
	});

	it('does not count overtime unless the last timer was set to keep going', () => {
		const now = firstEnds + MIN;
		expect(fileSession([], finishEarly(running(), now))[0]?.finishedAt).toBe(firstEnds);
		const one = running({ keepGoingOnLast: true }, steps.slice(0, 1));
		expect(fileSession([], finishEarly(one, now))[0]?.finishedAt).toBe(now);
	});

	it('cannot save preparation time as dilation or change a completed session', () => {
		const waiting = beginCustomSession(settings, steps, null, '2026-12-16', T0)!;
		expect(finishEarly(waiting, T0 + MIN)).toBe(waiting);
		const done = finishEarly(running(), T0 + MIN);
		expect(finishEarly(done, firstEnds)).toBe(done);
	});
});

describe('the end screen', () => {
	const finished = (): ActiveSession => {
		const one = running({}, [{ dilatorId: 'd1', minutes: 5 }]);
		return stepSession(one, firstEnds + SEC, WINDOW).next;
	};

	it('waits to be tapped away, but not for ever', () => {
		expect(stepSession(finished(), firstEnds + FINISH_SCREEN_MS - SEC, WINDOW).file).toBe(false);
		const plan = stepSession(finished(), firstEnds + FINISH_SCREEN_MS, WINDOW);
		expect(plan.file).toBe(true);
		expect(plan.alarm).toBeNull();
		expect(plan.changed).toBe(false);
	});
});

describe('Go! and I switched', () => {
	it('start the first timer, with the "go" sound', () => {
		const waiting = must(beginCustomSession(settings, steps, null, '2026-12-16', T0), 'a session');
		expect(waiting.phase).toBe('start');
		const { next, cue } = confirmStep(waiting, T0 + 20 * SEC, WINDOW);
		expect(next.phase).toBe('running');
		expect(cue).toBe('go');
	});

	it('start the next timer, with the "switched" sound', () => {
		const switching = stepSession(running(), firstEnds + SEC, WINDOW).next;
		const { next, cue } = confirmStep(switching, firstEnds + 20 * SEC, WINDOW);
		expect(next.phase).toBe('running');
		expect(next.stepIndex).toBe(1);
		expect(cue).toBe('switched');
	});

	it('do nothing to a timer that is already running', () => {
		const s = running();
		const { next, cue } = confirmStep(s, T0 + MIN, WINDOW);
		expect(next).toBe(s);
		expect(cue).toBeNull();
	});
});

describe('starting a session', () => {
	const phase: Phase = {
		id: 'p',
		label: 'Test',
		fromDay: 1,
		toDay: null,
		slots: ['morning'],
		steps
	};

	it('needs a routine with something in it', () => {
		expect(beginSession(settings, undefined, 'morning', '2026-12-16', T0)).toBeNull();
		expect(beginSession(settings, { ...phase, steps: [] }, 'morning', '2026-12-16', T0)).toBeNull();
	});

	it('names the dilators from Settings and waits on the start screen', () => {
		const s = must(beginSession(settings, phase, 'morning', '2026-12-16', T0, 'x'), 'a session');
		expect(s.id).toBe('x');
		expect(s.steps.map((step) => step.label)).toEqual(['Dilator 1', 'Dilator 2']);
		expect(s.phase).toBe('start');
		expect(s.slot).toBe('morning');
		expect(s.keepGoing).toBeUndefined();
	});

	it('records preparation separately from dilation even with the preparation timer hidden', () => {
		const waiting = beginSession(
			{ ...settings, showStartTimer: false },
			phase,
			'morning',
			'2026-12-16',
			T0
		)!;
		const started = confirmStep(waiting, T0 + 25 * SEC, WINDOW).next;
		const finished = finishEarly(started, T0 + 25 * SEC + MIN);
		expect(fileSession([], finished)[0]?.steps[0]).toMatchObject({
			readySeconds: 25,
			actualSeconds: 60
		});
	});

	it('follows Settings for the preparation screen and for carrying on past the last timer', () => {
		const quick = beginSession(
			{ ...settings, startScreen: false, keepGoingOnLast: true },
			phase,
			null,
			'2026-12-16',
			T0
		);
		expect(quick?.phase).toBe('running');
		expect(quick?.keepGoing).toBe(true);
	});

	it('sounds a sparkle for the start screen and the "Go!" trill when the timer runs at once', () => {
		const waiting = beginSession(settings, phase, null, '2026-12-16', T0);
		const quick = beginSession({ ...settings, startScreen: false }, phase, null, '2026-12-16', T0);
		expect(waiting && beginCue(waiting)).toBe('sparkle');
		expect(quick && beginCue(quick)).toBe('go');
	});
});

describe('a made-up session', () => {
	it('only times the steps that have a dilator and some minutes', () => {
		const mixed = [
			{ dilatorId: 'd1', minutes: 10 },
			{ dilatorId: 'd2', minutes: 0 },
			{ dilatorId: 'd3', minutes: -5 },
			{ dilatorId: 'd4', minutes: Number.NaN },
			{ dilatorId: 'd5', minutes: '15' as unknown as number }
		];
		expect(usableSteps(mixed)).toEqual([
			{ dilatorId: 'd1', minutes: 10 },
			{ dilatorId: 'd5', minutes: 15 }
		]);
	});

	it('is not started when nothing can be timed, and is marked as made up when it is', () => {
		expect(
			beginCustomSession(settings, [{ dilatorId: 'd1', minutes: 0 }], null, '2026-12-16', T0)
		).toBeNull();
		const custom = beginCustomSession(settings, steps, 'evening', '2026-12-16', T0);
		expect(custom?.custom).toBe(true);
		expect(custom?.slot).toBe('evening');
	});
});

describe('the history', () => {
	it('puts a finished session on top, ending when its last timer did', () => {
		const one = running({}, [{ dilatorId: 'd1', minutes: 5 }]);
		const done = stepSession(one, firstEnds + SEC, WINDOW).next;
		const log = fileSession([], done);
		expect(log).toHaveLength(1);
		expect(log[0]?.id).toBe('a-session');
		expect(log[0]?.finishedAt).toBe(firstEnds);
		const more = fileSession(log, done);
		expect(more).toHaveLength(2);
	});

	it('keeps a skipped slot as an entry with no steps', () => {
		expect(skippedEntry('evening', '2026-12-16', T0, 'skip-1')).toEqual({
			id: 'skip-1',
			date: '2026-12-16',
			slot: 'evening',
			startedAt: T0,
			finishedAt: T0,
			skipped: true,
			steps: []
		});
	});

	it('is not replaced by a backup while a session is running', () => {
		expect(restoreBlockedBy(null)).toBeNull();
		expect(restoreBlockedBy(running())).toMatch(/Finish or stop/);
	});
});
