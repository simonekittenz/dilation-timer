import { describe, expect, it } from 'vitest';
import { defaultSettings } from './defaults';
import { buildSettings, clampVolume, messagesToText } from './settingsDraft';
import { at } from './arrays';

const fresh = () => {
	const s = defaultSettings(new Date(2026, 0, 1));
	return { draft: structuredClone(s), text: messagesToText(s.messages) };
};

describe('buildSettings', () => {
	it('round-trips untouched settings', () => {
		const { draft, text } = fresh();
		const out = buildSettings(draft, text)!;
		expect(out.startDate).toBe('2026-01-01');
		expect(out.phases).toHaveLength(draft.phases.length);
		expect(out.messages).toEqual(draft.messages);
	});

	it('keeps the smart timer choice and the swap times you set', () => {
		const { draft, text } = fresh();
		expect(buildSettings(draft, text)!.smartTimer).toBe(true);
		draft.smartTimer = false;
		draft.swapOverrides = { '#3': { ms: 240_000, since: 7 } };
		const out = buildSettings(draft, text)!;
		expect(out.smartTimer).toBe(false);
		expect(out.swapOverrides).toEqual({ '#3': { ms: 240_000, since: 7 } });
	});

	it('keeps the choice to count up the swaps instead of counting down, which is on unless turned off', () => {
		const { draft, text } = fresh();
		expect(buildSettings(draft, text)!.swapCountdown).toBe(true);
		draft.swapCountdown = false;
		expect(buildSettings(draft, text)!.swapCountdown).toBe(false);
		expect(buildSettings(draft, text)!.showSwapTimer).toBe(true);
		draft.showSwapTimer = false;
		expect(buildSettings(draft, text)!.showSwapTimer).toBe(false);
	});

	it('keeps the choice to ring like an alarm, which is on unless turned off', () => {
		const { draft, text } = fresh();
		expect(buildSettings(draft, text)!.ringLikeAlarm).toBe(true);
		draft.ringLikeAlarm = false;
		expect(buildSettings(draft, text)!.ringLikeAlarm).toBe(false);
	});

	it('keeps the choice about the start screen', () => {
		const { draft, text } = fresh();
		expect(buildSettings(draft, text)!.startScreen).toBe(true);
		draft.startScreen = false;
		expect(buildSettings(draft, text)!.startScreen).toBe(false);
	});

	it('keeps the choice about the start screen clock', () => {
		const { draft, text } = fresh();
		expect(buildSettings(draft, text)!.showStartTimer).toBe(true);
		draft.showStartTimer = false;
		expect(buildSettings(draft, text)!.showStartTimer).toBe(false);
	});

	it('keeps the reminders (autosave must never drop them)', () => {
		const { draft, text } = fresh();
		draft.reminders = {
			enabled: true,
			times: { morning: '07:00', afternoon: '14:00', evening: '21:00', daily: '10:00' }
		};
		expect(buildSettings(draft, text)!.reminders).toEqual(draft.reminders);
		expect(buildSettings(fresh().draft, text)!.reminders).toBeUndefined();
	});

	it('waits (returns null) while the date or a day number is blank', () => {
		const a = fresh();
		a.draft.startDate = '';
		expect(buildSettings(a.draft, a.text)).toBeNull();

		const b = fresh();
		(b.draft.phases[2] as { fromDay: number | null }).fromDay = null;
		expect(buildSettings(b.draft, b.text)).toBeNull();
	});

	it('drops zero-minute steps and steps pointing at deleted dilators', () => {
		const { draft, text } = fresh();
		const week2 = draft.phases.find((p) => p.id === 'wih-week-2')!;
		at(week2.steps, 0).minutes = 0;
		at(week2.steps, 1).dilatorId = 'gone';
		expect(buildSettings(draft, text)!.phases.find((p) => p.id === 'wih-week-2')!.steps).toEqual(
			[]
		);
	});

	it('cleans up names, nicknames, switch window and messages', () => {
		const { draft, text } = fresh();
		at(draft.dilators, 0).name = '  ';
		at(draft.dilators, 1).nickname = '  Pip  ';
		at(draft.dilators, 2).nickname = '   ';
		(draft as { switchWindowMinutes: number | null }).switchWindowMinutes = null;
		text.done = 'yay\n\n  woo  \n';
		const out = buildSettings(draft, text)!;
		expect(at(out.dilators, 0).name).toBe('Dilator');
		expect(at(out.dilators, 1).nickname).toBe('Pip');
		expect(at(out.dilators, 2).nickname).toBeUndefined();
		expect(out.switchWindowMinutes).toBe(0);
		expect(out.messages.done).toEqual(['yay', 'woo']);
	});

	it('treats a blank "to day" as open-ended', () => {
		const { draft, text } = fresh();
		(draft.phases[1] as { toDay: number | null | string }).toDay = '';
		expect(at(buildSettings(draft, text)!.phases, 1).toDay).toBeNull();
	});

	it('keeps the volume between 0 and 100, and full when blank', () => {
		expect(clampVolume(70)).toBe(70);
		expect(clampVolume(0)).toBe(0); // silent is allowed
		expect(clampVolume(3)).toBe(3);
		expect(clampVolume(-20)).toBe(0);
		expect(clampVolume(250)).toBe(100);
		expect(clampVolume('55')).toBe(55);
		expect(clampVolume(null)).toBe(100);
		expect(clampVolume('')).toBe(100);
		expect(clampVolume(NaN)).toBe(100);
		const { draft, text } = fresh();
		draft.volume = 40;
		expect(buildSettings(draft, text)!.volume).toBe(40);
	});

	it('only stores a known friend', () => {
		const { draft, text } = fresh();
		draft.mascot = 'kitty';
		expect(buildSettings(draft, text)!.mascot).toBe('kitty');
		(draft as { mascot: string }).mascot = 'dragon';
		expect(buildSettings(draft, text)!.mascot).toBe('bunny');
	});
});

describe('the dilators stay in the order you put them', () => {
	it('does not sort them, whatever their sizes', () => {
		const { draft, text } = fresh();
		draft.dilators.push({ id: 'mine', name: 'SS 28', color: '#fff', diameterMm: 28 });
		draft.dilators.reverse();
		const out = buildSettings(draft, text)!;
		expect(out.dilators.map((d) => d.id)).toEqual(draft.dilators.map((d) => d.id));
	});

	it('reads a size typed into the box, which arrives as a string', () => {
		const { draft, text } = fresh();
		draft.dilators.push({
			id: 'b',
			name: 'Typed',
			color: '#fff',
			diameterMm: '24' as unknown as number
		});
		const out = buildSettings(draft, text)!;
		expect(out.dilators.at(-1)?.diameterMm).toBe(24);
	});
});

describe('the sound pack in the form', () => {
	it('is kept in the saved settings', () => {
		const { draft, text } = fresh();
		draft.soundPack = 'cute';
		expect(buildSettings(draft, text)?.soundPack).toBe('cute');
	});

	it('is left out when there is none, or it is not one of ours', () => {
		const { draft, text } = fresh();
		expect('soundPack' in (buildSettings(draft, text) ?? {})).toBe(false);
		draft.soundPack = 'rainforest' as never;
		expect('soundPack' in (buildSettings(draft, text) ?? {})).toBe(false);
	});
});

describe('the movement in the form', () => {
	it('is kept in the saved settings, when it is a choice', () => {
		const { draft, text } = fresh();
		draft.motion = 'reduced';
		expect(buildSettings(draft, text)?.motion).toBe('reduced');
		draft.motion = 'full';
		expect(buildSettings(draft, text)?.motion).toBe('full');
	});

	it('is left out when it is "like my phone", or not one of ours', () => {
		const { draft, text } = fresh();
		expect('motion' in (buildSettings(draft, text) ?? {})).toBe(false);
		draft.motion = 'lots' as never;
		expect('motion' in (buildSettings(draft, text) ?? {})).toBe(false);
	});
});
