import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dayNumber, toDateString } from './dates';
import { currentMilestone } from './milestones';
import { migrateSettings } from './migrate';
import { pendingIntro } from './newDilators';
import { getScenario, SCENARIOS, storageEntries, type Scenario } from './scenarios';
import { isRestPhase, phaseForDay } from './schedule';
import { isEscalated, isLastStep, isPaused } from './session';
import { STORAGE_KEYS } from './storageKeys';
import { learnSwitches, switchWindowFor } from './switchHistory';

function scenario(id: string): Scenario {
	const found = getScenario(id);
	if (!found) throw new Error(`There is no scenario called ${id}`);
	return found;
}

const dateOf = (s: Scenario) => toDateString(new Date(s.now));

/** Whether the nudge has started, worked out the way the app does it (first-time extra and swap history included). */
function nudgeStarted(s: Scenario): boolean {
	const { settings, log, active } = s.state;
	if (!active) throw new Error('no session');
	const next = active.steps[active.stepIndex + 1];
	const windowMs = settings.switchWindowMinutes * 60_000;
	const extraMs = (settings.newDilatorExtraMinutes ?? 2) * 60_000;
	const window = switchWindowFor(learnSwitches(log), next?.label, windowMs, extraMs);
	return isEscalated(active, s.now, window);
}

describe('scenarios', () => {
	it('each has its own id, a title, and words it must show', () => {
		expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
		for (const s of SCENARIOS) {
			expect(s.title, s.id).not.toBe('');
			expect(s.shows, s.id).not.toBe('');
		}
	});

	it('is the same every time: no random ids', () => {
		for (const s of SCENARIOS) {
			const ids = [...s.state.log.map((e) => e.id), ...(s.state.active ? [s.state.active.id] : [])];
			for (const id of ids) expect(id, s.id).toMatch(/^scn-/);
		}
	});

	it('saves what the app itself would have saved, and a brand-new visitor has nothing saved', () => {
		for (const s of SCENARIOS) {
			const entries = storageEntries(s);
			if (s.fresh) {
				expect(entries, s.id).toEqual({});
				continue;
			}
			const saved = JSON.parse(entries[STORAGE_KEYS.store] ?? 'null');
			expect(saved.log, s.id).toHaveLength(s.state.log.length);
			expect(() => migrateSettings(saved.settings), s.id).not.toThrow();
			expect(entries[STORAGE_KEYS.welcome], s.id).toBe('web');
		}
	});

	it('has a screen for every page of the app', () => {
		const pages = readdirSync(new URL('../routes', import.meta.url), { recursive: true })
			.map(String)
			.filter((file) => file.endsWith('+page.svelte'))
			.filter((file) => !file.startsWith('dev/'))
			.map((file) => '/' + file.replace(/\/?\+page\.svelte$/, ''));
		const shown = new Set(SCENARIOS.map((s) => s.path));
		for (const page of pages) expect(shown, `a scenario for ${page}`).toContain(page);
	});
});

describe('what each scenario puts you in', () => {
	it('first-run setup is at the stage it names', () => {
		expect(scenario('first-run').state.settings.setup).toBe('ask-program');
		expect(scenario('setup-date').state.settings.setup).toBe('ask-date');
		expect(scenario('setup-streak').state.settings.setup).toBe('ask-streak');
		expect(scenario('setup-confirm').state.settings.setup).toBe('confirm');
		expect(scenario('setup-confirm-before-surgery').state.settings.setup).toBe('confirm');
	});

	it('knows where in the program it is', () => {
		const day = (id: string) => {
			const s = scenario(id);
			return dayNumber(s.state.settings.startDate, dateOf(s));
		};
		expect(day('today-before-surgery')).toBe(-9);
		expect(day('setup-confirm-before-surgery')).toBe(-9);
		expect(day('today-due')).toBe(43);
		const rest = scenario('today-rest').state.settings;
		const restPhase = phaseForDay(rest.phases, day('today-rest'));
		expect(restPhase && isRestPhase(restPhase)).toBe(true);
	});

	it('shows a new dilator, a milestone, and a missed late-night session when it says so', () => {
		const intro = scenario('today-new-dilator');
		expect(pendingIntro(intro.state.settings, dateOf(intro))).not.toBeNull();
		const month = scenario('today-milestone');
		expect(currentMilestone(month.state.settings.startDate, dateOf(month))).not.toBeNull();
		const late = scenario('today-late-night');
		const lastNight = toDateString(new Date(late.now - 24 * 60 * 60_000));
		expect(late.state.log.some((e) => e.date === lastNight && e.slot === 'evening')).toBe(false);
		expect(late.state.log.some((e) => e.date === lastNight && e.slot === 'morning')).toBe(true);
	});

	it('has the morning done, or not, as the title says', () => {
		const done = scenario('today-done');
		const date = dateOf(done);
		expect(done.state.log.some((e) => e.date === date && e.slot === 'morning')).toBe(true);
		const due = scenario('today-due');
		expect(due.state.log.some((e) => e.date === dateOf(due))).toBe(false);
	});

	it('has the timer in the phase it names', () => {
		const active = (id: string) => scenario(id).state.active;
		expect(active('timer-start')?.phase).toBe('start');
		expect(active('timer-running')?.phase).toBe('running');
		expect(active('timer-running')?.stepIndex).toBe(1);
		const paused = active('timer-paused');
		expect(paused && isPaused(paused)).toBe(true);
		const last = active('timer-last');
		expect(last && isLastStep(last) && last.phase === 'running').toBe(true);
		expect(active('timer-switch')?.phase).toBe('switch');
		expect(active('timer-switch-nudged')?.phase).toBe('switch');
		expect(active('timer-finished')?.phase).toBe('finished');
	});

	it('has the nudge started only in the scenario that is about it', () => {
		expect(nudgeStarted(scenario('timer-switch'))).toBe(false);
		expect(nudgeStarted(scenario('timer-switch-nudged'))).toBe(true);
	});
});
