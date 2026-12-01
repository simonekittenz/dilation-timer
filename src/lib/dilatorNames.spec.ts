import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { who } from './backgroundAlerts';
import { dilatorLabel, displayName, shortLabel } from './dilators';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

describe('how a dilator with a nickname is written', () => {
	it('shortens "Dilator 3" to "#3", and leaves every other name alone', () => {
		expect(shortLabel('Dilator 3')).toBe('#3');
		expect(shortLabel('Dilator 12')).toBe('#12');
		expect(shortLabel('dilator 0')).toBe('#0');
		expect(shortLabel('#3')).toBe('#3');
		expect(shortLabel('Big red one')).toBe('Big red one');
		expect(shortLabel('Dilator Deluxe')).toBe('Dilator Deluxe');
	});

	it('puts the nickname after the short name, with no quotes and no brackets', () => {
		expect(displayName('Dilator 2', 'bigger boi')).toBe('#2 bigger boi');
		expect(displayName('Red', 'Sunny')).toBe('Red Sunny');
		// no nickname: the name as it is
		expect(displayName('Dilator 2')).toBe('Dilator 2');
		expect(displayName('Dilator 2', '')).toBe('Dilator 2');
	});

	it('reads the same on the lock screen, in alerts and in the lists', () => {
		const step = { label: 'Dilator 4', minutes: 5, color: '#fff', nickname: 'Big boi' };
		expect(who(step)).toBe('#4 Big boi');
		expect(who({ ...step, nickname: undefined })).toBe('Dilator 4');
		expect(dilatorLabel({ id: 'a', name: 'Dilator 4', nickname: 'Big boi', color: '#fff' })).toBe(
			'#4 Big boi'
		);
	});

	it('is shown on screen without quotes and without slanted letters', () => {
		const component = read('src/lib/DilatorName.svelte');
		expect(component).toContain('shortLabel(label)');
		// a real space between the two, so screen readers and copy and paste read "#1 Pip"
		expect(component).toContain('{\' \'}<span class="nick">');
		expect(component).not.toMatch(/[\u201C\u201D]/); // curly quotation marks
		expect(component).not.toContain('italic');
	});
});
