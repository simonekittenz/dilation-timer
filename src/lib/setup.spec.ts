import { describe, expect, it } from 'vitest';
import { defaultSettings, programPhases } from './defaults';
import { migrateSettings } from './migrate';
import { buildSettings, messagesToText } from './settingsDraft';
import { DILATOR_SETS } from './dilatorSets';
import { dilatorsUsed } from './dilatorSwap';
import {
	chooseDilators,
	chooseProgram,
	chooseStreak,
	chooseSurgeryDate,
	finishSetup,
	finishSoundCheck,
	goBack,
	isSettingUp,
	planDilators,
	summarizeWeek
} from './setup';
import type { Settings, SetupStage } from './types';

const settingsFor = (surgery: string) => ({ ...defaultSettings(), startDate: surgery });

describe('a brand-new install does not assume a surgery date', () => {
	it('asks for the surgery date first', () => {
		expect(defaultSettings().setup).toBe('ask-date');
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
		expect(migrateSettings(undefined).setup).toBe('ask-date');
	});

	it('never assumes an old placeholder was chosen, but keeps a future date through reloads', () => {
		for (const setup of ['ask-program', 'ask-dilators'] as const) {
			const old = migrateSettings({ setup, startDate: '2026-01-01' });
			expect(old.setup).toBe('ask-date');
			const dated = chooseSurgeryDate(old, '2030-05-01')!;
			const saved = buildSettings(dated, messagesToText(dated.messages))!;
			expect(migrateSettings(saved)).toMatchObject({
				setup: 'ask-program',
				startDate: '2030-05-01'
			});
		}
		const oldDate = migrateSettings({ setup: 'ask-date', setupProgram: 'size5' });
		expect(chooseSurgeryDate(oldDate, '2030-05-01')?.setup).toBe('ask-streak');
	});

	it('survives the Settings form (autosave must not lose or finish it)', () => {
		for (const stage of [
			'ask-program',
			'ask-date',
			'ask-streak',
			'ask-sound',
			'confirm',
			'done'
		] as const) {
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

const set = (id: string) => {
	const found = DILATOR_SETS.find((s) => s.id === id);
	if (!found) throw new Error(`no set ${id}`);
	return found;
};
const wih = set('wih');
const dilatorQuestion = (): Settings => ({
	...defaultSettings(),
	phases: programPhases('size5'),
	setup: 'ask-dilators'
});
const names = (settings: Settings, ids: Iterable<string>) =>
	[...ids].map((id) => settings.dilators.find((d) => d.id === id)?.name ?? id);

describe('the first-run question about dilators', () => {
	it('has nothing to change for someone with the WIH dilators', () => {
		const plan = planDilators(dilatorQuestion(), [wih]);
		expect(plan.leaving).toEqual([]);
		expect(plan.swap).toEqual({});
		const out = chooseDilators(dilatorQuestion(), [wih], {});
		expect(out?.dilators).toEqual(dilatorQuestion().dilators);
		expect(out?.phases).toEqual(dilatorQuestion().phases);
	});

	it('proposes the nearest Soul Source dilator for each WIH one, and their smallest for the one with no near size', () => {
		const plan = planDilators(dilatorQuestion(), [set('soul-source')]);
		const named = Object.fromEntries(
			Object.entries(plan.swap).map(([from, to]) => [
				names(dilatorQuestion(), [from])[0],
				plan.options.find((o) => o.id === to)?.name
			])
		);
		expect(named).toEqual({
			'Dilator 0': 'SS P1',
			'Dilator 1': 'SS P1',
			'Dilator 2': 'SS P2',
			'Dilator 3': 'SS 1',
			'Dilator 4': 'SS 2',
			'Dilator 5': 'SS 3'
		});
		expect(plan.leaving.map((d) => d.name)).toEqual([
			'Dilator 0',
			'Dilator 1',
			'Dilator 2',
			'Dilator 3',
			'Dilator 4',
			'Dilator 5'
		]);
		expect(plan.options.map((d) => d.name)).toEqual([
			'SS P1',
			'SS P2',
			'SS 1',
			'SS 2',
			'SS 3',
			'SS 4'
		]);
	});

	it('lines B-Arm up with WIH too, 17 mm being the one left for the smallest', () => {
		const plan = planDilators(dilatorQuestion(), [set('b-arm')]);
		const to = (name: string) => {
			const from = dilatorQuestion().dilators.find((d) => d.name === name);
			return plan.options.find((o) => o.id === plan.swap[from?.id ?? ''])?.name;
		};
		expect([to('Dilator 0'), to('Dilator 1'), to('Dilator 2'), to('Dilator 3')]).toEqual([
			'B-Arm 1',
			'B-Arm 0',
			'B-Arm 2',
			'B-Arm 3'
		]);
	});

	it('gives them only their own dilators: the schedule uses none of WIH, and WIH is dropped from the list', () => {
		const start = dilatorQuestion();
		const plan = planDilators(start, [set('soul-source')]);
		const out = chooseDilators(start, [set('soul-source')], plan.swap);
		if (!out) throw new Error('not allowed');
		expect(out.setup).toBe('ask-streak');
		expect(out.dilators.map((d) => d.name)).toEqual([
			'SS P1',
			'SS P2',
			'SS 1',
			'SS 2',
			'SS 3',
			'SS 4'
		]);
		const ids = new Set(out.dilators.map((d) => d.id));
		for (const id of dilatorsUsed(out.phases, () => true).keys()) expect(ids).toContain(id);
	});

	it('keeps a WIH dilator they chose to keep, in the list and the schedule', () => {
		const start = dilatorQuestion();
		const { swap } = planDilators(start, [set('soul-source')]);
		const kept = Object.fromEntries(Object.entries(swap).filter(([from]) => from !== 'd0'));
		const out = chooseDilators(start, [set('soul-source')], kept);
		if (!out) throw new Error('not allowed');
		expect(out.dilators.map((d) => d.name)).toContain('Dilator 0');
		expect(out.dilators.map((d) => d.name)).not.toContain('Dilator 1');
		expect(dilatorsUsed(out.phases, () => true).has('d0')).toBe(true);
	});

	it('adds the other sets they have to the list, ready to mix in, and leaves the schedule alone', () => {
		const start = dilatorQuestion();
		const out = chooseDilators(start, [wih, set('soul-source'), set('b-arm')], {});
		if (!out) throw new Error('not allowed');
		expect(out.dilators).toHaveLength(18);
		expect(out.phases).toEqual(start.phases);
		expect(names(out, ['d0', 'ss-p1', 'barm-0'])).toEqual(['Dilator 0', 'SS P1', 'B-Arm 0']);
	});

	it('a schedule of your own only has to be moved to the one dilator it starts on', () => {
		const own = chooseProgram({ ...defaultSettings(), setup: 'ask-program' }, 'own');
		expect(own).toMatchObject({ setup: 'ask-dilators' });
		if (!own) throw new Error('not allowed');
		const plan = planDilators(own, [set('soul-source')]);
		expect(plan.leaving.map((d) => d.name)).toEqual(['Dilator 0']);
		const out = chooseDilators(own, [set('soul-source')], plan.swap);
		expect(out?.phases[0]?.steps).toEqual([{ dilatorId: 'ss-p1', minutes: 10 }]);
		expect(out?.dilators.map((d) => d.name)).toEqual([
			'SS P1',
			'SS P2',
			'SS 1',
			'SS 2',
			'SS 3',
			'SS 4'
		]);
	});

	it('does nothing at the wrong moment, or with no set ticked', () => {
		expect(chooseDilators({ ...dilatorQuestion(), setup: 'ask-date' }, [wih], {})).toBeNull();
		expect(chooseDilators({ ...dilatorQuestion(), setup: 'done' }, [wih], {})).toBeNull();
		expect(chooseDilators(dilatorQuestion(), [], {})).toBeNull();
	});
});

describe('going back in the first run', () => {
	const at = (setup: SetupStage): Settings => ({ ...defaultSettings(), setup });

	it('goes to the question before, keeping what was answered', () => {
		const dated = { ...at('ask-program'), startDate: '2026-11-04' };
		expect(goBack(dated)).toMatchObject({ setup: 'ask-date', startDate: '2026-11-04' });
		const sound = goBack({ ...at('confirm'), streak: false, volume: 35 });
		expect(sound).toMatchObject({ setup: 'ask-sound', volume: 35, streak: false });
		expect(goBack(sound!)).toMatchObject({ setup: 'ask-streak', volume: 35, streak: false });
		expect(goBack(at('ask-dilators'))?.setup).toBe('ask-program');
	});

	it('has nowhere to go from the first question, or once setup is over', () => {
		expect(goBack(at('ask-date'))).toBeNull();
		expect(goBack(at('done'))).toBeNull();
		expect(goBack({ ...defaultSettings(), setup: undefined })).toBeNull();
	});

	it('undoes the dilator answer, so the question can be answered again from the start', () => {
		const chosen = chooseProgram(at('ask-program'), 'size5');
		if (!chosen) throw new Error('not allowed');
		const soul = set('soul-source');
		const answered = chooseDilators(chosen, [soul], planDilators(chosen, [soul]).swap);
		if (!answered) throw new Error('not allowed');
		expect(answered.dilators.map((d) => d.name)).toContain('SS P1');
		const back = goBack(answered);
		expect(back?.setup).toBe('ask-dilators');
		expect(back?.dilators).toEqual(chosen.dilators);
		expect(back?.phases).toEqual(chosen.phases);
	});

	it('uses the program they picked, and the standard one if it is not known', () => {
		const own = chooseProgram(at('ask-program'), 'own');
		expect(own?.setupProgram).toBe('own');
		expect(goBack({ ...at('ask-streak'), setupProgram: 'own' })?.phases).toEqual(
			programPhases('own')
		);
		expect(goBack(at('ask-streak'))?.phases).toEqual(programPhases('standard'));
	});

	it('forgets the program once setup is finished', () => {
		expect(finishSetup({ ...at('confirm'), setupProgram: 'size5' })?.setupProgram).toBeUndefined();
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

	it('goes date, program, dilators, streak, sound check, then "does this look right?"', () => {
		const date = chooseSurgeryDate(defaultSettings(), '2026-11-04')!;
		expect(date).toMatchObject({ setup: 'ask-program', startDate: '2026-11-04' });
		const program = chooseProgram(date, 'size5');
		expect(program?.setup).toBe('ask-dilators');
		expect(program?.phases).toEqual(programPhases('size5'));
		const dilators = chooseDilators(program!, [wih], {})!;
		expect(dilators.setup).toBe('ask-streak');
		const sound = chooseStreak(dilators, false)!;
		expect(sound).toMatchObject({ setup: 'ask-sound', streak: false });
		const reloaded = migrateSettings({ ...sound, volume: 0 });
		expect(reloaded.setup).toBe('ask-sound');
		const plan = finishSoundCheck(reloaded)!;
		expect(plan).toMatchObject({ setup: 'confirm', volume: 0 });
		expect(finishSetup(plan)).toMatchObject({ setup: 'done', volume: 0, streak: false });
	});

	it('does nothing for an answer that comes at the wrong moment', () => {
		expect(chooseProgram(asking('ask-date'), 'standard')).toBeNull();
		expect(chooseProgram(asking('done'), 'standard')).toBeNull();
		expect(chooseStreak(asking('ask-program'), true)).toBeNull();
		expect(finishSoundCheck(asking('ask-streak'))).toBeNull();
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
