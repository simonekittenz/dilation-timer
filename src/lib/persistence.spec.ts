import { describe, expect, it } from 'vitest';
import { defaultSettings } from './defaults';
import { FALLBACK_COLOR } from './dilators';
import { readSaved, readStrings, remember, writeSaved, type Saved } from './persistence';
import { SCENARIOS } from './scenarios';

const timer = SCENARIOS.find((s) => s.id === 'timer-running')?.state;

describe('reading what was saved', () => {
	it('finds nothing on a device that has never saved anything', () => {
		expect(readSaved(null)).toEqual({ hasData: false, saved: null });
	});

	it('counts an empty or broken save as "there was something", so the start page is not shown again', () => {
		expect(readSaved('')).toEqual({ hasData: true, saved: null });
		expect(readSaved('{not json')).toEqual({ hasData: true, saved: null });
		expect(readSaved('null')).toEqual({ hasData: true, saved: null });
	});

	it('gives back what was written, including a session that was running', () => {
		if (!timer) throw new Error('no scenario');
		const saved: Saved = { settings: timer.settings, log: timer.log, active: timer.active };
		const { hasData, saved: back } = readSaved(writeSaved(saved));
		expect(hasData).toBe(true);
		expect(back?.active).toEqual(timer.active);
		expect(back?.log).toEqual(timer.log);
		expect(back?.settings.startDate).toBe(timer.settings.startDate);
	});

	it('ties a history saved before dilators had ids to its dilators, and keeps what it cannot tie', () => {
		const settings = defaultSettings();
		const first = settings.dilators[0];
		if (!first) throw new Error('no dilator');
		const old = {
			settings,
			log: [
				{
					id: 'e1',
					date: '2025-01-01',
					slot: 'morning',
					startedAt: 0,
					finishedAt: 1,
					steps: [
						{ label: first.name, plannedMinutes: 5, actualSeconds: 300 },
						{ label: 'A dilator that was renamed long ago', plannedMinutes: 5, actualSeconds: 300 }
					]
				}
			],
			active: null
		};
		const steps = readSaved(JSON.stringify(old)).saved?.log[0]?.steps ?? [];
		expect(steps.map((s) => s.dilatorId)).toEqual([first.id, undefined]);
		expect(steps.map((s) => s.label)).toEqual([first.name, 'A dilator that was renamed long ago']);
	});

	it('uses the defaults for settings that are missing, and an empty history', () => {
		const { saved } = readSaved(JSON.stringify({}));
		expect(saved?.settings.volume).toBe(defaultSettings().volume);
		expect(saved?.log).toEqual([]);
		expect(saved?.active).toBeNull();
	});

	it('mends a session saved by an older version: no colour on a step, an odd slot', () => {
		if (!timer?.active) throw new Error('no scenario');
		const old = {
			...timer.active,
			slot: 'noon',
			steps: timer.active.steps.map(({ color: _color, ...step }) => step)
		};
		const { saved } = readSaved(JSON.stringify({ settings: timer.settings, log: [], active: old }));
		expect(saved?.active?.slot).toBeNull();
		for (const step of saved?.active?.steps ?? []) expect(step.color).toBe(FALLBACK_COLOR);
	});

	it('is all or nothing: a save whose session cannot be read gives no settings either', () => {
		const broken = {
			settings: defaultSettings(),
			log: [],
			active: { slot: 'morning', steps: 'oops' }
		};
		expect(readSaved(JSON.stringify(broken))).toEqual({ hasData: true, saved: null });
	});
});

describe('the lists of messages already seen', () => {
	it('reads words, and nothing else', () => {
		expect(readStrings('["a","b"]')).toEqual(['a', 'b']);
		expect(readStrings('["a",1,null,"c"]')).toEqual(['a', 'c']);
		expect(readStrings(null)).toEqual([]);
	});

	it('gives nothing when it is not a list or cannot be read', () => {
		expect(readStrings('{"a":1}')).toBeNull();
		expect(readStrings('nope')).toBeNull();
	});

	it('only remembers the most recent ones', () => {
		expect(remember(['a', 'b'], ['c'], 5)).toEqual(['a', 'b', 'c']);
		expect(remember(['a', 'b', 'c'], ['d', 'e'], 3)).toEqual(['c', 'd', 'e']);
		expect(remember([], [], 3)).toEqual([]);
	});
});
