import type { MotionSetting } from './types';

/**
 * How much the little animations move. The styles that calm things down are written under `html.calm`, not under
 * `@media (prefers-reduced-motion)`, so the person can ask for less (or more) than their phone's own setting says:
 * `Reduce Motion` on the phone is followed unless Settings says otherwise.
 */
export const wantsCalm = (
	setting: MotionSetting | undefined,
	phoneAsksForLess: boolean
): boolean => (setting === 'reduced' ? true : setting === 'full' ? false : phoneAsksForLess);

const QUERY = '(prefers-reduced-motion: reduce)';
let chosen: MotionSetting | undefined;
let watching = false;

function paint() {
	const phone = window.matchMedia?.(QUERY).matches ?? false;
	document.documentElement.classList.toggle('calm', wantsCalm(chosen, phone));
}

/** Puts the choice on the page (and keeps following the phone while the choice is "like my phone"). */
export function applyMotion(setting: MotionSetting | undefined) {
	chosen = setting;
	if (typeof document === 'undefined') return;
	paint();
	if (!watching) {
		watching = true;
		window.matchMedia?.(QUERY).addEventListener?.('change', paint);
	}
}
