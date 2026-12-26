// Which files may import which. `npm run boundaries` checks it (and CI, and the pre-push hook).
// The rules describe how the app is built today, so a change that crosses one of these lines is a decision
// somebody makes on purpose (by changing this file), not something that happens by accident.

const SPEC = '\\.spec\\.ts$';

// The development tools: the flow map, the scenarios, and what they need. They are reached from two places only,
// both by `import()` behind `import.meta.env.DEV`, so none of it is in the real builds.
const DEV_TOOLS = '^src/lib/(dev/|scenarios\\.ts$|scenarioMode\\.ts$|flows\\.ts$)';
const DEV_ENTRANCES = '^src/(hooks\\.client\\.ts$|routes/dev/)';

// The only modules that talk to the phone through Capacitor. The rest ask these.
const PLATFORM_EDGE =
	'^src/lib/(deviceHelp|deviceMetrics|files|googleNative|nativeAudio|icloud|notifications|purchases|sessionNotice)\\.ts$';

// The website (front page, get the app, support, privacy, terms) and the app (everything under /app) are two separate
// frames. The website knows only a few shared modules, so a visit to it loads none of the app, and the other way round.
const SITE = '^src/(routes/\\(site\\)/|lib/site/)';
const APP_ONLY = '^src/(lib/store\\.svelte\\.ts$|lib/[^/]+\\.svelte$|routes/app/)';

// Plain TypeScript: the app's logic. (`.svelte.ts` files are Svelte's own kind, and may know about the store.)
const LOGIC = '^src/.+\\.ts$';
const NOT_LOGIC = '\\.svelte\\.ts$|\\.spec\\.ts$';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
	forbidden: [
		{
			name: 'no-circular',
			severity: 'error',
			comment:
				'Files that import each other in a circle are really one file, and break in odd orders.',
			from: {},
			to: { circular: true }
		},
		{
			name: 'no-unresolved-imports',
			severity: 'error',
			comment: 'An import that points at nothing.',
			from: {},
			to: { couldNotResolve: true }
		},
		{
			name: 'dev-tools-stay-out-of-the-app',
			severity: 'error',
			comment:
				'The flow map and the scenarios are only for development: nothing the app runs may import them.',
			from: { path: '^src', pathNot: [DEV_TOOLS, DEV_ENTRANCES, SPEC] },
			to: { path: DEV_TOOLS }
		},
		{
			name: 'dev-tools-only-by-import-call',
			severity: 'error',
			comment:
				'The two places that open the dev tools must use `import()`, so they are left out of the real builds.',
			from: { path: DEV_ENTRANCES },
			to: { path: DEV_TOOLS, dynamic: false }
		},
		{
			name: 'dev-libraries-stay-out-of-the-app',
			severity: 'error',
			comment: 'The graph library and the test and build tools are not for the app itself.',
			from: { path: '^src', pathNot: [DEV_TOOLS, DEV_ENTRANCES, SPEC] },
			to: { path: 'node_modules/(@xyflow|vitest|vite|puppeteer-core)/' }
		},
		{
			name: 'the-app-does-not-import-tests',
			severity: 'error',
			comment: 'A spec file is not part of the app.',
			from: { path: '^src', pathNot: SPEC },
			to: { path: SPEC }
		},
		{
			name: 'logic-does-not-know-the-store',
			severity: 'error',
			comment:
				'Plain logic takes what it needs as arguments. Only components and `.svelte.ts` files read the store.',
			from: { path: LOGIC, pathNot: NOT_LOGIC },
			to: { path: '^src/lib/store\\.svelte\\.ts$' }
		},
		{
			name: 'logic-does-not-know-sveltekit',
			severity: 'error',
			comment:
				'Plain logic in src/lib does not import SvelteKit ($app/...): that is for components and routes.',
			from: { path: '^src/lib/.+\\.ts$', pathNot: NOT_LOGIC },
			to: { path: 'node_modules/@sveltejs/kit/' }
		},
		{
			name: 'only-the-platform-edge-uses-capacitor',
			severity: 'error',
			comment:
				'Capacitor plugins are used in the few modules that wrap the phone. Everything else asks one of them.',
			from: { path: '^src', pathNot: [PLATFORM_EDGE, SPEC] },
			to: { path: 'node_modules/@capacitor/' }
		},
		{
			name: 'the-website-stays-out-of-the-app',
			severity: 'error',
			comment:
				'The website must not load the store or any screen of the app: it stays small, and nothing on it can change how the app behaves.',
			from: { path: SITE },
			to: { path: APP_ONLY }
		},
		{
			name: 'the-app-stays-out-of-the-website',
			severity: 'error',
			comment:
				"The pieces of the website (header, footer, phone pictures) are the website's own. Shared text, like the privacy page, lives in src/lib/legal.",
			from: { path: '^src', pathNot: [SITE, SPEC] },
			to: { path: '^src/(lib/site/|routes/\\(site\\)/)' }
		},
		{
			name: 'lib-does-not-know-routes',
			severity: 'error',
			comment: 'src/lib is used by the pages, not the other way round.',
			from: { path: '^src/lib/' },
			to: { path: '^src/routes/' }
		}
	],
	options: {
		// where SvelteKit's `$app/...` and `./$types` imports point, which is not written down anywhere else
		tsConfig: { fileName: 'tsconfig.depcruise.json' },
		// the npm packages are looked at as far as their name, which is all the rules need
		doNotFollow: { path: 'node_modules' },
		exclude: { path: '^\\.svelte-kit/' },
		// how the packages are found: Svelte-aware ones publish under a `svelte` condition
		enhancedResolveOptions: {
			exportsFields: ['exports'],
			conditionNames: ['import', 'require', 'node', 'browser', 'svelte', 'default', 'types']
		}
	}
};
