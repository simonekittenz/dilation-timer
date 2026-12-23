import { afterEach, expect, it, vi } from 'vitest';
import { createBackup } from './backup';
import { defaultSettings } from './defaults';
import { startMove, type MoveView } from './move';
import { idleSave, planMove } from './movePlan';
import { legacyTarget, NEW_SITE, OLD_SITE } from './moveRoute';
import { STORAGE_KEYS as keys } from './storageKeys';
import { saveTextFile } from './files';

vi.mock('./files', () => ({ saveTextFile: vi.fn() }));

const settings = defaultSettings(new Date(2026, 0, 1));
const entry = (id: string) => ({
	id,
	date: '2026-01-02',
	slot: null,
	startedAt: 10,
	finishedAt: 30,
	steps: []
});
const backup = JSON.stringify(createBackup(settings, ['one', 'two', 'deleted'].map(entry)));
const original = JSON.stringify({
	settings: { ...settings, volume: 15 },
	log: [entry('two'), entry('local')],
	active: null
});

function browser(origin: string, raw: string | null) {
	vi.useFakeTimers();
	const data = new Map<string, string>();
	if (raw !== null) data.set(keys.store, raw);
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => data.get(key) ?? null,
		setItem: (key: string, value: string) => data.set(key, value)
	});
	vi.stubGlobal('location', new URL(origin + '/app/history?a=1#test'));
	const peer = { postMessage: vi.fn() };
	const tab = new EventTarget();
	vi.stubGlobal('window', Object.assign(tab, { top: tab, opener: peer, open: vi.fn(() => peer) }));
	const message = (from: string, payload: unknown, source: unknown = peer) =>
		tab.dispatchEvent(Object.assign(new Event('message'), { origin: from, data: payload, source }));
	const show = vi.fn<(view: MoveView) => void>();
	return { peer, message, show, data };
}
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

it('moves visitors without a save, but protects existing and unreadable saves and lets timers finish', () => {
	const { data } = browser(OLD_SITE, null);
	expect(legacyTarget()).toBe(NEW_SITE + '/app/history?a=1#test');
	data.set(keys.store, original);
	expect(legacyTarget()).toBe('/move');
	data.set(keys.store, 'corrupt');
	expect(legacyTarget()).toBe('/move');
	location.pathname = '/move';
	expect(legacyTarget()).toBeNull();
	data.delete(keys.store);
	expect(legacyTarget()).toBe(NEW_SITE + '/app');
	data.set(keys.store, JSON.stringify({ settings, active: { steps: [] } }));
	expect(legacyTarget()).toBe('/app');
	location.pathname = '/app';
	expect(legacyTarget()).toBeNull();
	vi.stubGlobal('location', new URL(NEW_SITE));
	expect(legacyTarget()).toBeNull();
});

it('requires confirmation, retains destination settings and skips known and deleted IDs even on retry', () => {
	const { data, peer, show, message } = browser(NEW_SITE, original);
	data.set(keys.sync, JSON.stringify({ deleted: { deleted: 100 } }));
	const move = startMove(show);
	expect(peer.postMessage).toHaveBeenCalledWith('move:ready', OLD_SITE);
	message(OLD_SITE, null);
	message(OLD_SITE, { backup }, {});
	message(NEW_SITE, { backup });
	expect(show).toHaveBeenCalledTimes(1);
	message(OLD_SITE, { backup });
	expect(show).toHaveBeenLastCalledWith({ stage: 'conflict', added: 1, existing: 2 });
	expect(data.get(keys.store)).toBe(original);
	move.accept();
	const saved = idleSave(data.get(keys.store)!);
	expect(saved.settings.volume).toBe(15);
	expect(saved.log.map((e) => e.id).sort()).toEqual(['local', 'one', 'two']);
	expect(peer.postMessage).toHaveBeenLastCalledWith('move:saved', OLD_SITE);
	const again = planMove(backup, localStorage);
	expect(again.added).toBe(0);
	again.commit();
	move.destroy();
});

it('blocks damaged backups, active destinations and changes during the confirmation dialog', () => {
	const { data } = browser(NEW_SITE, original);
	expect(() => planMove('bad', localStorage)).toThrow();
	expect(() => idleSave('bad')).toThrow();
	const move = planMove(backup, localStorage);
	data.set(keys.store, JSON.stringify({ settings, active: { steps: [] } }));
	expect(() => move.commit()).toThrow(/another tab/);
	expect(() => planMove(backup, localStorage)).toThrow(/Finish/);
});

it('sends the backup only to the tab opened on purpose and only once', () => {
	const { data, peer, show, message } = browser(OLD_SITE, original);
	const move = startMove(show);
	move.send();
	message(OLD_SITE, 'move:ready');
	message(NEW_SITE, 'move:ready', {});
	message(NEW_SITE, 'move:saved');
	expect(peer.postMessage).not.toHaveBeenCalled();
	expect(data.has(keys.moved)).toBe(false);
	message(NEW_SITE, 'move:ready');
	message(NEW_SITE, 'move:ready');
	expect(peer.postMessage).toHaveBeenCalledTimes(1);
	expect(peer.postMessage).toHaveBeenCalledWith({ backup: expect.any(String) }, NEW_SITE);
	message(NEW_SITE, 'move:saved');
	expect(data.get(keys.moved)).toBe('yes');
	expect(data.get(keys.store)).toBe(original);
	expect(show).toHaveBeenLastCalledWith(expect.objectContaining({ migrated: true }));
	move.destroy();
});

it('confirms a new save only after reading it back', () => {
	const { data, peer, show, message } = browser(NEW_SITE, null);
	startMove(show);
	message(OLD_SITE, { backup });
	expect(idleSave(data.get(keys.store)!).log).toHaveLength(3);
	expect(show).toHaveBeenLastCalledWith({ stage: 'success', added: 3 });
	data.clear();
	vi.spyOn(localStorage, 'setItem').mockImplementation(() => {});
	startMove(show);
	message(OLD_SITE, { backup });
	expect(peer.postMessage).toHaveBeenLastCalledWith('move:failed', OLD_SITE);
	expect(show).toHaveBeenLastCalledWith(expect.objectContaining({ stage: 'error' }));
});

it('offers a normal backup if popups are blocked, and a raw recovery file for a damaged save', () => {
	const { data, show } = browser(OLD_SITE, original);
	vi.spyOn(window, 'open').mockReturnValue(null);
	const move = startMove(show);
	move.send();
	expect(show).toHaveBeenLastCalledWith(
		expect.objectContaining({ stage: 'source', error: expect.any(String) })
	);
	void move.download();
	expect(saveTextFile).toHaveBeenCalledWith(
		expect.stringMatching(/backup/),
		expect.stringContaining('"volume":15')
	);
	data.set(keys.store, 'broken');
	void move.download();
	expect(saveTextFile).toHaveBeenLastCalledWith('dilation-timer-recovery.json', 'broken');
	move.destroy();
});

it('expires both ends of a stalled handoff and refuses a late transfer', () => {
	const { peer, show, message } = browser(OLD_SITE, original);
	const move = startMove(show);
	move.send();
	vi.advanceTimersByTime(31000);
	message(NEW_SITE, 'move:ready');
	expect(peer.postMessage).not.toHaveBeenCalled();
	expect(show).toHaveBeenLastCalledWith(
		expect.objectContaining({ waiting: false, error: expect.any(String) })
	);
	vi.stubGlobal('location', new URL(NEW_SITE));
	startMove(show);
	vi.advanceTimersByTime(31000);
	expect(show).toHaveBeenLastCalledWith(expect.objectContaining({ stage: 'error' }));
});
