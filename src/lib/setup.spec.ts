import { describe, expect, it } from 'vitest';
import { defaultSettings, wihPhases } from './defaults';
import { migrateSettings } from './migrate';
import { buildSettings, messagesToText } from './settingsDraft';
import {
	chooseProgram,
	chooseStreak,
	chooseSurgeryDate,
	finishSetup,
	isSettingUp,
	summarizeWeek
} from './setup';
import type { Settings, SetupStage } from './types';

const settingsFor = (surgery: string) => ({ ...defaultSettings(), startDate: surgery });

describe('a brand-new install does not assume a surgery date', () => {
	it('starts by asking which program, before anything else', () => {
		expect(defaultSettings().setup).toBe('ask-program');
	});

	it('but anything saved before setup existed counts as already set up', () => {
		expect(migrateSettings({ startDate: '2026-01-01' }).setup).toBe('done');
		expect(migrateSettings({ startDate: '2026-01-01', setup: 'done' }).setup).toBe('done');
		expect(migrateSettings({ startDate: '2026-01-01', setup: 'bogus' } as never).setup).toBe(
			'done'
		);
	});

	it('keeps an unfinished setup unfinished across saves and reloads', () => {
		expect(migrateSettings({ startDate: '2026-01-01', setup: 'confirm' }).setup).toBe('confirm');
		expect(migrateSettings({ startDate: '2026-01-01', setup: 'ask-date' }).setup).toBe('ask-date');
		expect(migrateSettings({ startDate: '2026-01-01', setup: 'ask-streak' }).setup).toBe(
			'ask-streak'
		);
		expect(migrateSettings({ startDate: '2026-01-01', setup: 'ask-program' }).setup).toBe(
			'ask-program'
		);
		expect(migrateSettings(undefined).setup).toBe('ask-program');
	});

	it('survives the Settings form (autosave must not lose or finish it)', () => {
		for (const stage of ['ask-program', 'ask-date', 'ask-streak', 'confirm', 'done'] as const) {
			const s = { ...defaultSettings(), setup: stage };
			expect(buildSettings(structuredClone(s), messagesToText(s.messages))!.setup).toBe(stage);
		}
	});
});

describe('summarizeWeek: "where are you today?"', () => {
	it('on a rest day, says when dilation starts', () => {
		const w = summarizeWeek(settingsFor('2026-10-10'), '2026-10-12'); // day 3
		expect(w).toMatchObject({
			state: 'rest',
			day: 3,
			phaseStart: '2026-10-10',
			phaseEnd: '2026-10-16',
			daysUntilDilation: 5,
			firstDilationDate: '2026-10-17'
		});
		expect(w.phase?.id).toBe('wih-week-0');
	});

	it('on a dilation day, says how many sessions and how long', () => {
		const w = summarizeWeek(settingsFor('2026-09-25'), '2026-10-18'); // day 24: Week 3
		expect(w.state).toBe('dilation');
		expect(w.phase?.id).toBe('wih-week-3');
		expect(w).toMatchObject({ sessionsPerDay: 2, minutesPerSession: 75 });
		expect(w.phaseStart).toBe('2026-10-16');
		expect(w.phaseEnd).toBe('2026-10-22');
	});

	it("the first week is once a day, with that day's length", () => {
		const w = summarizeWeek(settingsFor('2026-10-10'), '2026-10-18'); // day 9 = week 1 day 2
		expect(w).toMatchObject({ state: 'dilation', sessionsPerDay: 1, minutesPerSession: 60 });
	});

	it('before the surgery, counts down instead of pretending', () => {
		const w = summarizeWeek(settingsFor('2026-10-22'), '2026-10-18');
		expect(w).toMatchObject({ state: 'before-surgery', daysUntilSurgery: 4 });
		expect(w.phase).toBeUndefined();
	});

	it('on the day itself it is Day 1', () => {
		expect(summarizeWeek(settingsFor('2026-10-18'), '2026-10-18')).toMatchObject({
			state: 'rest',
			day: 1
		});
	});

	it('copes with an open-ended phase and with a date so old nothing is planned', () => {
		const late = summarizeWeek(settingsFor('2024-01-01'), '2026-10-18');
		expect(late.state).toBe('dilation');
		expect(late.phaseEnd).toBeNull(); // "Year 3 and beyond" keeps going
		const none = { ...settingsFor('2026-10-10'), phases: [] };
		expect(summarizeWeek(none, '2026-10-12').state).toBe('beyond');
	});
});

describe('the extra time for a new dilator', () => {
	it('is 2 minutes unless you changed it, in new installs and in older saves', () => {
		expect(defaultSettings().newDilatorExtraMinutes).toBe(2);
		expect(migrateSettings({ startDate: '2026-01-01' }).newDilatorExtraMinutes).toBe(2);
		expect(
			migrateSettings({ startDate: '2026-01-01', newDilatorExtraMinutes: 0 }).newDilatorExtraMinutes
		).toBe(0);
	});

	it('survives the Settings form, and never goes below nothing', () => {
		const s = { ...defaultSettings(), newDilatorExtraMinutes: 3.5 };
		expect(
			buildSettings(structuredClone(s), messagesToText(s.messages))!.newDilatorExtraMinutes
		).toBe(3.5);
		const negative = { ...s, newDilatorExtraMinutes: -4 };
		expect(
			buildSettings(structuredClone(negative), messagesToText(s.messages))!.newDilatorExtraMinutes
		).toBe(0);
	});
});

describe('the first-run questions', () => {
	const asking = (setup: SetupStage | undefined): Settings => ({ ...defaultSettings(), setup });

	it('knows whether setup is still going (and that saved settings from before it existed are done)', () => {
		expect(isSettingUp(asking('ask-program'))).toBe(true);
		expect(isSettingUp(asking('confirm'))).toBe(true);
		expect(isSettingUp(asking('done'))).toBe(false);
		expect(isSettingUp(asking(undefined))).toBe(false);
	});

	it('goes program, then surgery date, then streak, then "does this look right?"', () => {
		const program = chooseProgram(asking('ask-program'), 'size5');
		expect(program?.setup).toBe('ask-date');
		expect(program?.phases).toEqual(wihPhases('size5'));
		const date = chooseSurgeryDate(asking('ask-date'), '2026-11-04');
		expect(date).toMatchObject({ setup: 'ask-streak', startDate: '2026-11-04' });
		expect(chooseStreak(asking('ask-streak'), false)).toMatchObject({
			setup: 'confirm',
			streak: false
		});
		expect(finishSetup(asking('confirm'))?.setup).toBe('done');
	});

	it('does nothing for an answer that comes at the wrong moment', () => {
		expect(chooseProgram(asking('ask-date'), 'standard')).toBeNull();
		expect(chooseProgram(asking('done'), 'standard')).toBeNull();
		expect(chooseStreak(asking('ask-program'), true)).toBeNull();
		expect(finishSetup(asking('done'))).toBeNull();
		expect(finishSetup(asking(undefined))).toBeNull();
	});

	it('only takes a surgery date that is a date', () => {
		for (const bad of ['', '04/11/2026', '2026-11-4', 'tomorrow']) {
			expect(chooseSurgeryDate(asking('ask-date'), bad), bad).toBeNull();
		}
	});

	it('leaves the settings it was given alone', () => {
		const before = asking('ask-program');
		chooseProgram(before, 'size5');
		expect(before.setup).toBe('ask-program');
	});
});
