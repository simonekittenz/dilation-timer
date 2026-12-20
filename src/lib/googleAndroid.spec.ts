import { afterEach, describe, expect, it } from 'vitest';
import { androidToken, setGoogleAuthForTests } from './googleAndroid';
import { NeedsSignIn, PlaceProblem } from './syncEngine';

afterEach(() => setGoogleAuthForTests(undefined));

const failing = (code: string) =>
	setGoogleAuthForTests({ token: () => Promise.reject(Object.assign(new Error('x'), { code })) });

describe('signing in to Google in the Android app', () => {
	it('gives the token, and says whether the person asked for it', async () => {
		const asked: boolean[] = [];
		setGoogleAuthForTests({
			token: ({ interactive }) => {
				asked.push(interactive);
				return Promise.resolve({ token: 'abc' });
			}
		});
		expect(await androidToken(false)).toBe('abc');
		expect(await androidToken(true)).toBe('abc');
		expect(asked).toEqual([false, true]);
	});

	it('needs a tap when Google wants the person to sign in again', async () => {
		failing('NEEDS_SIGN_IN');
		await expect(androidToken(false)).rejects.toBeInstanceOf(NeedsSignIn);
	});

	it('says in words when there is no Google Play services, or the sign-in was cancelled', async () => {
		failing('NO_PLAY_SERVICES');
		await expect(androidToken(true)).rejects.toThrow('Google Play services');
		failing('CANCELLED');
		await expect(androidToken(true)).rejects.toBeInstanceOf(PlaceProblem);
	});

	it('passes on anything else', async () => {
		failing('SOMETHING');
		await expect(androidToken(true)).rejects.toThrow('x');
	});
});
