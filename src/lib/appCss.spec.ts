import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const shared = readFileSync(new URL('../app.css', import.meta.url), 'utf8');
const app = readFileSync(new URL('../routes/app/app.css', import.meta.url), 'utf8');

describe('the app and the website have their own rules', () => {
	it('turns off double-tap zoom on everything in the app, so a missed tap on a phone does not zoom the page', () => {
		const rule = app.match(/^\.app-frame,\s*\.app-frame \* \{[^}]*\}/m)?.[0] ?? '';
		expect(rule).toContain('touch-action: manipulation');
	});

	it('leaves the rules that make a page behave like an app out of what the website shares', () => {
		expect(shared).not.toContain('touch-action');
		expect(shared).not.toContain('user-select');
		expect(shared).not.toContain('touch-callout');
	});
});
