import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import { flowNotes } from './flowNotesPlugin.ts';

// `npm run build:native` sets this for the iOS/Android wrapper, which bundles its own files.
const native = process.env.VITE_NATIVE === '1';

export default defineConfig({
	// Both native WebViews load the client bundle. Don't let Vite's moving baseline drop iOS 16.0.
	build: { target: ['ios16', 'safari16', 'chrome111', 'edge111', 'firefox114'] },
	plugins: [
		flowNotes(),
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter({ fallback: '200.html' }),
			paths: { relative: false },
			// Web only: an installed copy checks for new deployments. A native app updates through
			// its store instead, and has no use for the offline cache either.
			version: { pollInterval: native ? 0 : 60_000 },
			serviceWorker: { register: !native }
		})
	],
	server: { port: 5273 },
	preview: { port: 4273 },
	test: {
		include: ['src/**/*.spec.ts'],
		coverage: {
			provider: 'v8',
			// the app's logic: everything in src/lib that is plain TypeScript, tested or not
			include: ['src/lib/**/*.ts'],
			exclude: ['**/*.spec.ts', '**/*.d.ts', 'src/lib/dev/**', 'src/lib/scenarioMode.ts'],
			reporter: ['text-summary', 'json-summary'],
			// Floors, not goals: the numbers today, rounded down. A change that leaves more of the code untested
			// than before fails; one that tests more can raise them (`npm run coverage` prints the current ones).
			thresholds: {
				statements: 78,
				branches: 81,
				functions: 80,
				lines: 79,
				// The logic that needs neither a browser nor a phone is nearly all tested, and stays that way.
				// (The store, the alarm, notifications and the other files left out here can only run in an app.)
				'src/lib/!(store.svelte|settingsForm.svelte|dialog.svelte|stickyHead|files|analytics|welcome|updates.svelte|platform|alarm|notifications|nativeAudio|deviceHelp|sessionNotice|icloud|googleAndroid).ts':
					{ statements: 97, branches: 94, functions: 98, lines: 98 }
			}
		}
	}
});
