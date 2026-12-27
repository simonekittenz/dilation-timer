import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from './defaults';
import { historyMonth, readHistoryView, saveHistoryView } from './historyCalendar';
import type { LogEntry, Settings } from './types';

const settings: Settings = {
	...defaultSettings(),
	startDate: '2024-01-01',
	phases: [
		{
			id: 'p',
			label: 'Twice',
			fromDay: 1,
			toDay: null,
			slots: ['morning', 'evening'],
			steps: [{ dilatorId: 'd1', minutes: 5 }]
		}
	]
};

describe('History calendar', () => {
	it('starts on Monday, includes leap day and clamps the selected day across months', () => {
		const jan = historyMonth(settings, [], '2024-01-31', '2024-02-15');
		expect(jan).toMatchObject({ offset: 0, previous: '2023-12-31', next: '2024-02-29' });
		const feb = historyMonth(settings, [], jan.next, '2024-02-15');
		expect(feb.offset).toBe(3);
		expect(feb.days).toHaveLength(29);
		expect(feb.days.at(-1)).toMatchObject({ date: '2024-02-29', kind: 'pending', isToday: false });
		expect(feb.days.filter((d) => d.isToday).map((d) => d.date)).toEqual(['2024-02-15']);
		expect(feb.days.filter((d) => d.kind === 'missed')).toHaveLength(14);
	});

	it('counts late-night sessions on their assigned date, excluding skipped entries and swap time', () => {
		const late: LogEntry = {
			id: 'late',
			date: '2024-01-31',
			slot: 'evening',
			startedAt: Date.parse('2024-02-01T01:00:00Z'),
			finishedAt: Date.parse('2024-02-01T01:09:00Z'),
			steps: [
				{ label: 'A', plannedMinutes: 5, actualSeconds: 360 },
				{ label: 'B', plannedMinutes: 3, actualSeconds: 180, switchSeconds: 60 }
			]
		};
		const log: LogEntry[] = [
			late,
			{ ...late, id: 'added', slot: 'morning', added: true },
			{ ...late, id: 'partial', date: '2024-01-30' },
			{ ...late, id: 'skip', skipped: true, date: '2024-01-29', steps: [] },
			{ ...late, id: 'other', date: '2024-02-01' }
		];
		const month = historyMonth(settings, log, late.date, '2024-02-02');
		expect(month.days.slice(-3).map((d) => d.kind)).toEqual(['skipped', 'partial', 'done']);
		expect(month).toMatchObject({ sessions: 3, seconds: 1440, perfectDays: 1 });
	});

	it('keeps rest days distinct from upcoming sessions', () => {
		const weekly: Settings = {
			...settings,
			phases: settings.phases.map((p) => ({ ...p, days: { kind: 'weekdays', days: [0] } }))
		};
		const month = historyMonth(weekly, [], '2024-01-01', '2023-12-31');
		expect(month.days.slice(0, 2).map((d) => d.kind)).toEqual(['pending', 'rest']);
		expect(month).toMatchObject({ sessions: 0, seconds: 0, perfectDays: 0 });
	});
});

describe('History view preference', () => {
	afterEach(() => vi.unstubAllGlobals());
	it('defaults to List and remembers only the selected view', () => {
		const storage = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => storage.get(key),
			setItem: (key: string, value: string) => storage.set(key, value)
		});
		expect(readHistoryView()).toBe('list');
		saveHistoryView('calendar');
		expect(readHistoryView()).toBe('calendar');
		expect([...storage.values()]).toEqual(['calendar']);
		saveHistoryView('list');
		expect(readHistoryView()).toBe('list');
	});
	it('keeps working without storage', () => {
		vi.stubGlobal('localStorage', undefined);
		expect(() => saveHistoryView('calendar')).not.toThrow();
		expect(readHistoryView()).toBe('list');
	});
});
