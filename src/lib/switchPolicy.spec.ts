import { describe, expect, it } from 'vitest';
import { defaultSettings } from './defaults';
import { SCENARIOS } from './scenarios';
import { learnSwitches } from './switchHistory';
import {
	configuredWindowMs,
	currentWindowMs,
	firstTimeExtraMs,
	isNudging,
	smartTimerOn,
	swapCountdownOn,
	swapTimerShown,
	swappingToNewDilator,
	windowForStep,
	windowLeftMs
} from './switchPolicy';

const scenario = (id: string) => {
	const found = SCENARIOS.find((s) => s.id === id);
	if (!found) throw new Error(`no scenario ${id}`);
	return found;
};
const MIN = 60_000;

describe('the numbers from Settings', () => {
	it('turns minutes into ms, and never goes below nothing', () => {
		expect(configuredWindowMs({ ...defaultSettings(), switchWindowMinutes: 3 })).toBe(3 * MIN);
		expect(configuredWindowMs({ ...defaultSettings(), switchWindowMinutes: -2 })).toBe(0);
	});

	it('gives two minutes extra for a new dilator unless Settings say otherwise', () => {
		expect(firstTimeExtraMs({ ...defaultSettings(), newDilatorExtraMinutes: undefined })).toBe(
			2 * MIN
		);
		expect(firstTimeExtraMs({ ...defaultSettings(), newDilatorExtraMinutes: 0 })).toBe(0);
		expect(firstTimeExtraMs({ ...defaultSettings(), newDilatorExtraMinutes: -5 })).toBe(0);
	});

	it('has the countdown between swaps on unless it is switched off', () => {
		expect(swapCountdownOn({ ...defaultSettings(), swapCountdown: undefined })).toBe(true);
		expect(swapCountdownOn({ ...defaultSettings(), swapCountdown: false })).toBe(false);
	});

	it('shows the clock counting up only with the countdown off, and unless that is switched off too', () => {
		const off = { ...defaultSettings(), swapCountdown: false };
		expect(swapTimerShown(off)).toBe(true);
		expect(swapTimerShown({ ...off, showSwapTimer: false })).toBe(false);
		expect(swapTimerShown({ ...defaultSettings(), showSwapTimer: true })).toBe(false); // the countdown is on
	});

	it('has the smart timer on unless it is switched off', () => {
		expect(smartTimerOn({ ...defaultSettings(), smartTimer: undefined })).toBe(true);
		expect(smartTimerOn({ ...defaultSettings(), smartTimer: false })).toBe(false);
	});
});

describe('the window for a swap', () => {
	it('is the window from Settings plus the first-time extra, to a dilator not used before', () => {
		const { state } = scenario('timer-switch');
		const history = learnSwitches(state.log);
		const window = currentWindowMs(state.settings, history, state.active);
		expect(window).toBe(configuredWindowMs(state.settings) + firstTimeExtraMs(state.settings));
		expect(swappingToNewDilator(state.settings, history, state.active)).toBe(true);
	});

	it('is just the window from Settings once the dilator has been used before', () => {
		const { state } = scenario('timer-switch-nudged');
		const history = learnSwitches(state.log);
		expect(currentWindowMs(state.settings, history, state.active)).toBe(
			configuredWindowMs(state.settings)
		);
		expect(swappingToNewDilator(state.settings, history, state.active)).toBe(false);
	});

	it('is the window from Settings when there is no session', () => {
		const { state } = scenario('today-due');
		const history = learnSwitches(state.log);
		expect(currentWindowMs(state.settings, history, null)).toBe(configuredWindowMs(state.settings));
		expect(windowLeftMs(state.settings, history, null, 0)).toBe(0);
		expect(isNudging(state.settings, history, null, 0)).toBe(false);
	});

	it('can be asked about any step of the session', () => {
		const { state } = scenario('timer-switch-nudged');
		const history = learnSwitches(state.log);
		expect(windowForStep(state.settings, history, state.active, 2)).toBeGreaterThanOrEqual(
			configuredWindowMs(state.settings)
		);
	});
});

describe('the nudge', () => {
	it('has not started a few seconds after a timer ended, and has a minute and a half after', () => {
		const calm = scenario('timer-switch');
		const calmHistory = learnSwitches(calm.state.log);
		expect(isNudging(calm.state.settings, calmHistory, calm.state.active, calm.now)).toBe(false);
		expect(
			windowLeftMs(calm.state.settings, calmHistory, calm.state.active, calm.now)
		).toBeGreaterThan(0);
		const late = scenario('timer-switch-nudged');
		const lateHistory = learnSwitches(late.state.log);
		expect(isNudging(late.state.settings, lateHistory, late.state.active, late.now)).toBe(true);
		// once it is over, the time left is zero or below (the screens show it as nothing)
		expect(
			windowLeftMs(late.state.settings, lateHistory, late.state.active, late.now)
		).toBeLessThanOrEqual(0);
	});
});

describe('with the countdown between swaps turned off', () => {
	const off = scenario('timer-switch-counting-up');

	it('never runs out, so the swap is never nudged however long it takes', () => {
		const history = learnSwitches(off.state.log);
		expect(currentWindowMs(off.state.settings, history, off.state.active)).toBe(Infinity);
		expect(isNudging(off.state.settings, history, off.state.active, off.now)).toBe(false);
		expect(isNudging(off.state.settings, history, off.state.active, off.now + 3_600_000)).toBe(
			false
		);
	});

	it('still plans the end of the whole session from the usual window', () => {
		const history = learnSwitches(off.state.log);
		expect(windowForStep(off.state.settings, history, off.state.active, 2)).toBeLessThan(Infinity);
	});
});
