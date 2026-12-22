/**
 * Which version code `npm run apk` should build.
 *
 * The version only needs to go up once per release, so a build whose version hasn't been published
 * yet reuses it. A new version is only made when the current one is already out.
 *
 * @param {{ current: number, published: number | null, keep?: boolean, bump?: boolean }} input
 *   `published` is the version code on origin/main, or null when that can't be found out.
 * @returns {{ code: number, why: string }}
 */
export function decideVersionCode({ current, published, keep = false, bump = false }) {
	if (keep) return { code: current, why: 'kept as asked' };
	// Starting at 2.1 the next code after each download is reserved for its Play update.
	const code = current + (current >= 31 ? 2 : 1);
	if (bump) return { code, why: 'raised as asked' };
	if (published === null)
		return { code, why: "couldn't tell what is published, so raised to be safe" };
	if (current > published)
		return { code: current, why: `version ${current} isn't published yet, so reused` };
	return { code, why: `version ${current} is already published, so raised` };
}

/**
 * The name people see for a version code. Codes 1 to 29 were "1.0" to "1.28"; code 30 is "2.0" and the numbers go on from there.
 *
 * @param {number} code
 * @returns {string}
 */
export function versionNameFor(code) {
	return code < 30 ? `1.${code - 1}` : `2.${Math.ceil((code - 30) / 2)}`;
}
