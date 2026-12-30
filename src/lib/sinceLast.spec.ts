import { describe, expect, it } from 'vitest';
import { backAfterBreak, describeAgo, lastSessionEnd, sinceLastSession } from './sinceLast';
import type { LogEntry } from './types';

const MIN = 60_000;
const H = 60 * MIN;
const D = 24 * H;

const entry = (finishedAt: number, skipped = false): LogEntry => ({
	id: `e-${finishedAt}-${skipped}`,
	date: '2026-03-02',
	slot: 'morning',
	startedAt: finishedAt - 1000,
	finishedAt,
	skipped,
	steps: []
});

it('welcomes someone back after a week, ignoring skips and excluding first visits', () => {
	expect(backAfterBreak([], 10 * D)).toBe(false);
	expect(backAfterBreak([entry(D), entry(7 * D, true)], 8 * D)).toBe(true);
	expect(backAfterBreak([entry(D), entry(D + 1)], 8 * D)).toBe(false);
});

describe('describeAgo', () => {
	it('says just now for the first minute', () => {
		expect(describeAgo(0)).toBe('just now');
		expect(describeAgo(59_999)).toBe('just now');
	});

	it('counts minutes in the first hour', () => {
		expect(describeAgo(MIN)).toBe('1 min ago');
		expect(describeAgo(59 * MIN + 59_000)).toBe('59 min ago');
	});

	it('counts hours and minutes in the first day, and leaves out minutes that are none', () => {
		expect(describeAgo(H)).toBe('1 h ago');
		expect(describeAgo(3 * H + 20 * MIN)).toBe('3 h 20 min ago');
		expect(describeAgo(23 * H + 59 * MIN)).toBe('23 h 59 min ago');
	});

	it('counts days, with the hours for the first week', () => {
		expect(describeAgo(D)).toBe('1 day ago');
		expect(describeAgo(D + 4 * H)).toBe('1 day 4 h ago');
		expect(describeAgo(3 * D + 30 * MIN)).toBe('3 days ago');
		expect(describeAgo(6 * D + 23 * H)).toBe('6 days 23 h ago');
		expect(describeAgo(9 * D + 5 * H)).toBe('9 days ago');
	});
});

describe('the last session', () => {
	it('is the one that finished last, however the list is ordered', () => {
		expect(lastSessionEnd([entry(1000), entry(5000), entry(3000)])).toBe(5000);
	});

	it('does not count a skipped session, or an entry that never finished', () => {
		expect(lastSessionEnd([entry(9000, true), entry(2000), entry(0)])).toBe(2000);
		expect(lastSessionEnd([entry(9000, true)])).toBeNull();
		expect(lastSessionEnd([])).toBeNull();
	});
});

describe('sinceLastSession', () => {
	it('says nothing before the first session', () => {
		expect(sinceLastSession([], 10_000)).toBeNull();
	});

	it('says how long ago, and never a time in the future', () => {
		expect(sinceLastSession([entry(1_000_000)], 1_000_000 + 3 * H)?.ago).toBe('3 h ago');
		expect(sinceLastSession([entry(1_000_000)], 500_000)?.ago).toBe('just now');
	});

	it('calls it recent for the first two hours only', () => {
		const recent = (after: number) =>
			sinceLastSession([entry(1_000_000)], 1_000_000 + after)?.recent;
		expect(recent(0)).toBe(true);
		expect(recent(2 * H - 1)).toBe(true);
		expect(recent(2 * H)).toBe(false);
		expect(recent(9 * H)).toBe(false);
	});
});
