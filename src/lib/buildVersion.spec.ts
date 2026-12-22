import { describe, expect, it } from 'vitest';
import { decideVersionCode, versionNameFor } from '../../scripts/version.mjs';

describe('which version npm run apk builds', () => {
	it('raises the version once the current one has been published', () => {
		expect(decideVersionCode({ current: 2, published: 2 }).code).toBe(3);
	});

	it('reuses a version that has not been published yet, however many builds it takes', () => {
		expect(decideVersionCode({ current: 3, published: 2 }).code).toBe(3);
		expect(decideVersionCode({ current: 5, published: 2 }).code).toBe(5);
	});

	it('--keep never changes it and --bump always raises it', () => {
		expect(decideVersionCode({ current: 3, published: 3, keep: true }).code).toBe(3);
		expect(decideVersionCode({ current: 3, published: 2, bump: true }).code).toBe(4);
	});

	it('raises it to be safe when what is published cannot be found out', () => {
		const r = decideVersionCode({ current: 3, published: null });
		expect(r.code).toBe(4);
		expect(r.why).toMatch(/safe/);
	});

	it('says why', () => {
		expect(decideVersionCode({ current: 3, published: 2 }).why).toMatch(/isn't published yet/);
		expect(decideVersionCode({ current: 2, published: 2 }).why).toMatch(/already published/);
	});

	it('names the versions 1.0 to 1.28 and then 2.0, 2.1 and on', () => {
		expect(versionNameFor(1)).toBe('1.0');
		expect(versionNameFor(29)).toBe('1.28');
		expect(versionNameFor(30)).toBe('2.0');
		expect(versionNameFor(31)).toBe('2.1');
		expect(versionNameFor(32)).toBe('2.1');
		const next = decideVersionCode({ current: 31, published: 31 }).code;
		expect(next).toBe(33);
		expect(versionNameFor(next)).toBe('2.2');
		expect(versionNameFor(next + 1)).toBe('2.2');
	});
});
