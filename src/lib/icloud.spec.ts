import { afterEach, describe, expect, it } from 'vitest';
import { icloudProvider, mirroredICloud, setICloudForTests, type ICloudPlugin } from './icloud';

const fake = (over: Partial<ICloudPlugin> = {}): ICloudPlugin & { written: unknown[] } => {
	const written: unknown[] = [];
	return {
		written,
		problem: () => Promise.resolve({ problem: '' }),
		list: () => Promise.resolve({ files: ['one', 'two'] }),
		listRecords: () => Promise.resolve({ files: ['two', 'web'] }),
		writeRecord: async (o) => {
			written.push(o);
		},
		write: (o) => {
			written.push(o);
			return Promise.resolve();
		},
		...over
	};
};

afterEach(() => setICloudForTests(undefined));

describe('iCloud Drive as a place to sync to', () => {
	it('bridges older phones and the web without merging identical copies twice', async () => {
		const plugin = fake();
		setICloudForTests(plugin);
		expect(await mirroredICloud.list()).toEqual(['one', 'two', 'web']);
		await mirroredICloud.write('mine', 'history');
		expect(plugin.written).toEqual(Array(2).fill({ deviceId: 'mine', text: 'history' }));
	});
	it('is called iCloud Drive', () => {
		expect([icloudProvider.id, icloudProvider.label]).toEqual(['icloud', 'iCloud Drive']);
	});

	it('has nothing in the way when the plugin says so, and says what when it does not', async () => {
		setICloudForTests(fake());
		expect(await icloudProvider.problem?.()).toBeNull();
		setICloudForTests(fake({ problem: () => Promise.resolve({ problem: 'Sign in first' }) }));
		expect(await icloudProvider.problem?.()).toBe('Sign in first');
	});

	it('lists the text of the files', async () => {
		setICloudForTests(fake());
		expect(await icloudProvider.list()).toEqual(['one', 'two']);
	});

	it('writes this phone’s file by name', async () => {
		const plugin = fake();
		setICloudForTests(plugin);
		await icloudProvider.write('phone-1', 'text');
		expect(plugin.written).toEqual([{ deviceId: 'phone-1', text: 'text' }]);
	});

	it('passes on a failure, so the round can say that it could not reach iCloud', async () => {
		setICloudForTests(fake({ list: () => Promise.reject(new Error('NO_ICLOUD')) }));
		await expect(icloudProvider.list()).rejects.toThrow('NO_ICLOUD');
	});
});
