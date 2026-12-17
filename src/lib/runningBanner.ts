import { at } from './arrays';
import { formatClock } from './dates';
import { displayName } from './dilators';
import { isPaused, remainingMs } from './session';
import type { ActiveSession } from './types';

export interface RunningBanner {
	/** What is going on, in a few words. */
	title: string;
	/** The one number that matters for it. */
	detail: string;
	/** Something is waiting for you: the colour says so. */
	urgent: boolean;
}

/** The strip shown on the other pages while a session is on: where it is, so it is not forgotten. */
export function runningBanner(s: ActiveSession, now: number): RunningBanner {
	const step = at(s.steps, s.stepIndex);
	const name = displayName(step.label, step.nickname);
	if (s.phase === 'start') return { title: 'Your session is ready', detail: '', urgent: false };
	if (s.phase === 'switch') return { title: 'Time to switch dilators', detail: '', urgent: true };
	if (s.phase === 'finished')
		return { title: 'Session done', detail: 'tap to finish up', urgent: true };
	if (isPaused(s))
		return {
			title: `${name}, paused`,
			detail: `${formatClock(remainingMs(s, now))} left`,
			urgent: false
		};
	if (s.overrun) return { title: `${name}, extra time`, detail: '', urgent: false };
	return { title: name, detail: `${formatClock(remainingMs(s, now))} left`, urgent: false };
}
