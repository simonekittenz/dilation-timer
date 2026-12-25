import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { providerById } from './syncProviders';

const user = { userRecordName: 'person' };
const apple = () => {
	const database = { performQuery: vi.fn(), saveRecords: vi.fn() };
	const kit = {
		privateCloudDatabase: database,
		setUpAuth: vi.fn().mockResolvedValue(user),
		whenUserSignsIn: vi.fn().mockResolvedValue(user)
	};
	const sdk = { configure: vi.fn(), getDefaultContainer: () => kit };
	const dialog = { setAttribute: vi.fn(), append: vi.fn(), showModal: vi.fn(), remove: vi.fn() };
	vi.stubGlobal('document', {
		createElement: (tag: string) => (tag === 'dialog' ? dialog : {}),
		body: { append: vi.fn() },
		head: { append: vi.fn() }
	});
	vi.stubGlobal('window', { CloudKit: sdk });
	return { kit, sdk, database, dialog, provider: providerById('icloud')! };
};

beforeEach(() => {
	vi.resetModules();
	vi.stubEnv('VITE_CLOUDKIT_API_TOKEN', 'example');
	vi.stubEnv('VITE_CLOUDKIT_ENVIRONMENT', 'development');
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

describe('private iCloud sync on the website', () => {
	it('loads Apple on demand, opens sign-in only on a tap, and removes the prompt', async () => {
		const { sdk, kit, dialog, provider } = apple();
		vi.stubGlobal('window', {});
		vi.mocked(document.head.append).mockImplementation(() => {
			vi.stubGlobal('window', { CloudKit: sdk });
			const tag = vi.mocked(document.head.append).mock.calls[0]?.[0] as HTMLScriptElement;
			tag.onload?.(new Event('load'));
		});
		kit.setUpAuth.mockResolvedValue(null);
		expect(document.head.append).not.toHaveBeenCalled();
		await expect(provider.list()).rejects.toThrow('Sign in again');
		expect(dialog.showModal).not.toHaveBeenCalled();
		expect(await provider.problem?.()).toBeNull();
		expect(dialog.showModal).toHaveBeenCalledOnce();
		expect(dialog.remove).toHaveBeenCalledOnce();
	});

	it('reads every page, then updates only this device using the matching change tag', async () => {
		const { database, provider, kit } = apple();
		const record = (name: string) => ({
			recordName: name,
			recordChangeTag: `${name}-v1`,
			fields: { payload: { value: { downloadURL: `https://example.org/${name}` } } }
		});
		database.performQuery
			.mockResolvedValueOnce({ records: [record('phone')], continuationMarker: 'next' })
			.mockResolvedValueOnce({ records: [record('web')] });
		vi.stubGlobal('fetch', (url: string) => Promise.resolve(new Response(url.split('/').pop())));
		expect(await provider.problem?.()).toBeNull();
		expect(await provider.list()).toEqual(['phone', 'web']);
		expect(database.performQuery).toHaveBeenLastCalledWith(
			{ recordType: 'TimerSync' },
			{ continuationMarker: 'next' }
		);
		database.saveRecords.mockResolvedValue({ records: [record('web')] });
		await provider.write('web', 'merged history');
		const written = database.saveRecords.mock.calls[0]?.[0];
		expect(written).toMatchObject({ recordName: 'web', recordChangeTag: 'web-v1' });
		expect(await written.fields.payload.value.text()).toBe('merged history');
		kit.setUpAuth.mockResolvedValue({ userRecordName: 'different' });
		await expect(provider.write('web', 'private')).rejects.toThrow('Sign in again');
		expect(database.saveRecords).toHaveBeenCalledOnce();
	});

	it('does not treat a failed query or download as an empty history', async () => {
		const { database, provider } = apple();
		database.performQuery.mockResolvedValueOnce({ hasErrors: true });
		await expect(provider.list()).rejects.toThrow('read');
		database.performQuery.mockResolvedValueOnce({
			records: [{ fields: { payload: { value: { downloadURL: 'https://example.org/file' } } } }]
		});
		vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status: 503 })));
		await expect(provider.list()).rejects.toThrow('download');
	});
});
