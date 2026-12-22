import { redirect } from '@sveltejs/kit';

/** The old address of the welcome page: it now lives at the front page, and this goes there (vercel.json does the same on the server). */
export const load = () => {
	redirect(308, '/');
};
