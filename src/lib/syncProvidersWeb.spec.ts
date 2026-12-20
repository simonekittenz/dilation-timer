import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./googleConfig', () => ({ GOOGLE_WEB_CLIENT_ID: 'web-client' }));

afterEach(() => vi.unstubAllGlobals());

describe('Google Drive on the website, once it has a client id', () => {
	it('is offered there, and a quiet sync never opens a sign-in window', async () => {
		vi.stubGlobal('window', {});
		const { availableProviders } = await import('./syncProviders');
		const { NeedsSignIn } = await import('./syncEngine');
		const drive = availableProviders().find((p) => p.id === 'gdrive');
		expect(drive?.label).toBe('Google Drive');
		await expect(drive?.list()).rejects.toBeInstanceOf(NeedsSignIn);
	});
});
