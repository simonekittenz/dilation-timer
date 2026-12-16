import { describe, expect, it } from 'vitest';
import { getScenario } from './scenarios';
import { TAP_CHECKS } from './tapChecks';

describe('the list of things a person does', () => {
	it('starts every one from a scenario that exists, and says what should happen', () => {
		for (const check of TAP_CHECKS) {
			expect(getScenario(check.scenario), check.name).toBeDefined();
			expect(check.taps.length, check.name).toBeGreaterThan(0);
			expect(check.shows.trim(), check.name).not.toBe('');
		}
	});

	it('has its own name for each, so a failure says which', () => {
		const names = TAP_CHECKS.map((c) => c.name);
		expect(new Set(names).size).toBe(names.length);
	});

	it('does not expect something to be both there and gone', () => {
		for (const check of TAP_CHECKS) {
			if (check.gone) expect(check.shows, check.name).not.toContain(check.gone);
		}
	});
});
