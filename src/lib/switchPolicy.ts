import { isEscalated, switchWindowLeftMs } from './session';
import { isFirstTime, switchWindowFor, type SwitchHistory } from './switchHistory';
import type { ActiveSession, Settings } from './types';

/**
 * How long the gentle window before the louder nudging is, for a session: the Settings window, made longer for
 * a dilator you take your time over, and by a few minutes the first time you use one.
 */

/** The window from Settings alone. */
export const configuredWindowMs = (settings: Settings): number =>
	Math.max(0, settings.switchWindowMinutes) * 60_000;

/** Extra time for the first swap to a dilator you have never used. */
export const firstTimeExtraMs = (settings: Settings): number =>
	Math.max(0, settings.newDilatorExtraMinutes ?? 2) * 60_000;

/** The countdown while swapping is on (it is, unless turned off in Settings). Off means counting up and no nudging. */
export const swapCountdownOn = (settings: Settings): boolean => settings.swapCountdown !== false;

/** The clock counting up how long the swap takes is shown: only when the countdown is off, and unless that is turned off too. */
export const swapTimerShown = (settings: Settings): boolean =>
	!swapCountdownOn(settings) && settings.showSwapTimer !== false;

/** The smart timer is on: nudges adapt to how long you usually take to swap. */
export const smartTimerOn = (settings: Settings): boolean => settings.smartTimer !== false;

/** How long to wait before nudging about the swap to dilator `step` of this session. */
export function windowForStep(
	settings: Settings,
	history: SwitchHistory,
	active: ActiveSession | null,
	step: number
): number {
	return switchWindowFor(
		history,
		active?.steps[step]?.label,
		configuredWindowMs(settings),
		firstTimeExtraMs(settings),
		smartTimerOn(settings)
	);
}

/**
 * The window for the swap that is happening (or about to happen) right now, as far as nudging goes. With the countdown
 * turned off it never runs out, so nothing escalates and no reminders are planned (the swap is only timed, for the stats).
 */
export function currentWindowMs(
	settings: Settings,
	history: SwitchHistory,
	active: ActiveSession | null
): number {
	if (!swapCountdownOn(settings)) return Number.POSITIVE_INFINITY;
	return active
		? windowForStep(settings, history, active, active.stepIndex + 1)
		: configuredWindowMs(settings);
}

/** The swap in progress is to a dilator you have never used before. */
export function swappingToNewDilator(
	settings: Settings,
	history: SwitchHistory,
	active: ActiveSession | null
): boolean {
	const label = active?.steps[active.stepIndex + 1]?.label;
	return !!label && isFirstTime(history, label) && firstTimeExtraMs(settings) > 0;
}

/** True once the window after a finished timer has run out. */
export function isNudging(
	settings: Settings,
	history: SwitchHistory,
	active: ActiveSession | null,
	now: number
): boolean {
	return !!active && isEscalated(active, now, currentWindowMs(settings, history, active));
}

/** How much of the window is left, in ms. */
export function windowLeftMs(
	settings: Settings,
	history: SwitchHistory,
	active: ActiveSession | null,
	now: number
): number {
	return active ? switchWindowLeftMs(active, now, currentWindowMs(settings, history, active)) : 0;
}
