import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { at } from './arrays';

const writeFile = vi.fn();
const share = vi.fn();
const save = vi.fn();

vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({ save }) }));

vi.mock('@capacitor/filesystem', () => ({
	Filesystem: { writeFile },
	Directory: { Cache: 'CACHE' },
	Encoding: { UTF8: 'utf8' }
}));
vi.mock('@capacitor/share', () => ({ Share: { share } }));

beforeEach(() => {
	vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => true } });
	writeFile.mockReset().mockResolvedValue({ uri: 'file:///cache/backup.json' });
	share.mockReset().mockResolvedValue({});
});

afterEach(() => vi.unstubAllGlobals());

describe('exporting sessions on a phone', () => {
	it('saves through the document picker and never shares, even after cancellation', async () => {
		const { exportCsv } = await import('./files');
		save.mockResolvedValueOnce({ saved: false }).mockResolvedValueOnce({ saved: true });
		expect(await exportCsv('sessions.csv', 'a,b', 'save')).toBe('cancelled');
		expect(await exportCsv('sessions.csv', 'a,b', 'save')).toBe('saved');
		expect(save).toHaveBeenCalledWith({ name: 'sessions.csv', text: 'a,b' });
		expect(share).not.toHaveBeenCalled();
	});

	it('opens the share sheet only when requested', async () => {
		const { exportCsv } = await import('./files');
		expect(await exportCsv('sessions.csv', 'a,b', 'share')).toBe('shared');
		expect(share).toHaveBeenCalledWith(expect.objectContaining({ title: 'sessions.csv' }));
	});
});

describe('saveTextFile in the app', () => {
	it('writes the file to the cache folder and opens the share sheet for it', async () => {
		const { saveTextFile } = await import('./files');
		expect(await saveTextFile('backup.json', '{"a":1}')).toBe('shared');
		expect(writeFile).toHaveBeenCalledWith({
			path: 'backup.json',
			data: '{"a":1}',
			directory: 'CACHE',
			encoding: 'utf8'
		});
		expect(at(share.mock.calls, 0)[0].files).toEqual(['file:///cache/backup.json']);
	});

	it('treats closing the share sheet as cancelling, not as an error', async () => {
		share.mockRejectedValue(new Error('Share canceled'));
		const { saveTextFile } = await import('./files');
		expect(await saveTextFile('backup.json', '{}')).toBe('cancelled');
	});

	it('lets real failures through so the page can tell the user', async () => {
		writeFile.mockRejectedValue(new Error('disk full'));
		const { saveTextFile } = await import('./files');
		await expect(saveTextFile('backup.json', '{}')).rejects.toThrow('disk full');
	});
});
