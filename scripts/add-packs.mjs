// Copies the sound packs into the built app: native-sounds/<pack>/<sound>.caf becomes build/packs/<pack>/<sound>.caf.
//   It runs at the end of `npm run build:native` (the iPhone and Android builds), never for the website.
//
// They are only added when the build is made with VITE_SOUND_PACKS=1, which `npm run ios:archive` and `ios:testflight` set by themselves.
// The packs are sold in the iPhone app and are not in this repository (they are in .gitignore): they live on the Mac that
// makes the iPhone build. Without the folder this does nothing, so the project still builds for everyone else.
// Android leaves them out of the app itself (`ignoreAssetsPattern` in android/app/build.gradle), and the iPhone build
// refuses to go on without them (scripts/build-ios.mjs).
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const from = join(root, 'native-sounds');
const to = join(root, 'build/packs');
const SOUNDS = ['start', 't10', 'swap', 'finish'];

rmSync(to, { recursive: true, force: true });
if (process.env.VITE_SOUND_PACKS !== '1') {
	console.log('Sound packs are switched off (VITE_SOUND_PACKS is not 1): building without them.');
	process.exit(0);
}
if (!existsSync(from)) {
	console.log('No native-sounds folder: building without sound packs.');
	process.exit(0);
}

const packs = readdirSync(from, { withFileTypes: true }).filter((e) => e.isDirectory());
for (const { name } of packs) {
	const missing = SOUNDS.filter((s) => !existsSync(join(from, name, `${s}.caf`)));
	if (missing.length > 0) {
		console.error(
			`The sound pack "${name}" is missing: ${missing.map((s) => `${s}.caf`).join(', ')}`
		);
		process.exit(1);
	}
	for (const sound of SOUNDS) {
		cpSync(join(from, name, `${sound}.caf`), join(to, name, `${sound}.caf`));
	}
}
console.log(
	`Added ${packs.length} sound pack${packs.length === 1 ? '' : 's'} to the build: ${packs.map((p) => p.name).join(', ')}`
);
