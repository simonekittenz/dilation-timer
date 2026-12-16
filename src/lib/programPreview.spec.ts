import { describe, expect, it } from 'vitest';
import { PROGRAMS, programPhases } from './defaults';
import { wihDilators } from './dilators';
import { previewProgram } from './programPreview';
import { at } from './arrays';

const rows = (id: 'standard' | 'size5' | 'own') => previewProgram(programPhases(id), wihDilators());

describe('looking at a program before choosing it', () => {
	it('has a row for each phase, in order', () => {
		for (const program of PROGRAMS) {
			expect(rows(program.id)).toHaveLength(programPhases(program.id).length);
		}
	});

	it('says a rest phase is a rest', () => {
		expect(at(rows('standard'), 0)).toEqual({
			label: 'Week 0 · Rest (no dilation yet)',
			days: 'Days 1 to 7',
			detail: 'Rest, no dilation'
		});
	});

	it('gives the sessions a day, how long each is, and the dilators with their minutes', () => {
		const week1 = rows('standard').find((r) => r.label === 'Week 1 · Day 1 (off packing)');
		expect(week1?.days).toBe('Day 8');
		expect(week1?.detail).toBe('1 session a day, 30 min each: Dilator 0 30 min');
		const week6 = rows('standard').find((r) => r.label === 'Week 6');
		expect(week6?.detail).toBe(
			'2 sessions a day, 75 min each: Dilator 0 5 min, Dilator 1 10 min, Dilator 2 10 min, Dilator 3 50 min'
		);
	});

	it('says "onwards" for a phase that never ends, and names a dilator it cannot find by its id', () => {
		const last = at(rows('own'), 0);
		expect(last).toEqual({
			label: 'My schedule',
			days: 'Day 1 onwards',
			detail: '1 session a day, 10 min each: Dilator 0 10 min'
		});
		const phases = programPhases('own');
		expect(previewProgram(phases, [])[0]?.detail).toContain('d0 10 min');
	});
});
