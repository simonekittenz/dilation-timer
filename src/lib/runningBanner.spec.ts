import { describe, expect, it } from 'vitest';
import { runningBanner } from './runningBanner';
import { confirmSwitch, newSession, pause, startSession, tick } from './session';
import type { ActiveSession } from './types';

const steps = [
	{ label: 'A', minutes: 1, color: '#fff' },
	{ label: 'B', minutes: 2, color: '#000' }
];
const running = (): ActiveSession => startSession(steps, 'morning', '2026-01-01', 0, 'x');

describe('the strip that says a session is on', () => {
	it('names the dilator and how long is left while it runs', () => {
		expect(runningBanner(running(), 20_000)).toEqual({
			title: 'A',
			detail: '00:40 left',
			urgent: false
		});
	});

	it('uses the nickname the way the timer does', () => {
		const s = running();
		const named = {
			...s,
			steps: [{ label: 'Dilator 3', nickname: 'Sunny', minutes: 1, color: '#fff' }]
		};
		expect(runningBanner(named, 20_000).title).toBe('#3 Sunny');
	});

	it('says paused, and the time stays where it froze', () => {
		const paused = pause(running(), 20_000);
		expect(runningBanner(paused, 20_000).detail).toBe('00:40 left');
		expect(runningBanner(paused, 500_000)).toEqual({
			title: 'A, paused',
			detail: '00:40 left',
			urgent: false
		});
	});

	it('asks to be looked at when it is time to switch, and when it is done', () => {
		const switching = tick(running(), 61_000);
		expect(runningBanner(switching, 61_000)).toMatchObject({
			title: 'Time to switch dilators',
			urgent: true
		});
		const last = tick(confirmSwitch(switching, 90_000), 90_000 + 120_000);
		expect(runningBanner(last, 300_000)).toMatchObject({ title: 'Session done', urgent: true });
	});

	it('says a session is ready when it has not been started yet', () => {
		const ready = newSession(steps, 'morning', '2026-01-01', 0, true, 'x');
		expect(runningBanner(ready, 0)).toEqual({
			title: 'Your session is ready',
			detail: '',
			urgent: false
		});
	});

	it('says extra time when the last dilator runs on', () => {
		expect(runningBanner({ ...running(), overrun: true }, 70_000).title).toBe('A, extra time');
	});
});
