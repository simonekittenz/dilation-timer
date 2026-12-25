import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from './scripts/lint/index.js';

// Files that already use raw timers. They are the only ones allowed to: a new file that needs a timer
// should go through one of these owners, or be added here on purpose, with a reason in the commit.
const TIMER_OWNERS = [
	'src/lib/alarm.ts',
	'src/lib/files.ts',
	'src/lib/holdRepeat.ts',
	'src/lib/move.ts', // expire a migration handshake if a browser blocks or closes the other tab
	'src/lib/notifications.ts',
	'src/lib/settingsForm.svelte.ts',
	'src/lib/store.svelte.ts',
	'src/lib/Timer.svelte',
	'src/lib/update.ts'
];

// Same idea for `$effect`: derive state with `$derived` first. These files already use it.
const EFFECT_OWNERS = [
	'src/lib/ConfirmDialog.svelte',
	'src/lib/SessionOverview.svelte',
	'src/lib/settingsForm.svelte.ts',
	'src/lib/Timer.svelte',
	'src/routes/app/+layout.svelte',
	'src/routes/app/custom/+page.svelte'
];

// Files that read the clock themselves (`Date.now()`, `new Date()`). Everything else is handed `now`, which is
// why the schedule, session and stats logic can be tested without faking time.
const CLOCK_READERS = [
	'src/lib/backup.ts',
	'src/lib/dates.ts',
	'src/lib/defaults.ts',
	'src/lib/googleWeb.ts',
	'src/lib/notifications.ts',
	'src/lib/stats.ts',
	'src/lib/store.svelte.ts',
	'src/lib/telemetry.ts',
	'src/lib/update.ts',
	'src/lib/updates.svelte.ts',
	'flowNotesPlugin.ts',
	'src/routes/app/settings/swapping/+page.svelte'
];

const NO_EFFECT = {
	selector: "CallExpression[callee.name='$effect']",
	message:
		'Prefer `$derived` or an event handler. Add this file to EFFECT_OWNERS in eslint.config.js only if it really is a side effect.'
};
const NO_CLOCK = [
	"CallExpression[callee.object.name='Date'][callee.property.name='now']",
	"NewExpression[callee.name='Date'][arguments.length=0]"
].map((selector) => ({
	selector,
	message:
		'Pass `now` in instead of reading the clock, so this can be tested without faking time. Add this file to CLOCK_READERS in eslint.config.js only if it really owns the clock.'
}));

// `no-restricted-syntax` can only be set as a whole, so each group of files gets the rules that apply to it
const both = EFFECT_OWNERS.filter((f) => CLOCK_READERS.includes(f));
const onlyEffects = EFFECT_OWNERS.filter((f) => !both.includes(f));
const onlyClock = CLOCK_READERS.filter((f) => !both.includes(f));

/**
 * @param {string[]} files
 * @param {{ selector: string; message: string }[]} selectors
 * @returns {import('eslint').Linter.Config}
 */
const restrict = (files, selectors) => ({
	files,
	rules: { 'no-restricted-syntax': selectors.length ? ['error', ...selectors] : 'off' }
});
const restrictedSyntaxGroups = [
	restrict(onlyEffects, NO_CLOCK),
	restrict(onlyClock, [NO_EFFECT]),
	restrict(both, [])
].filter((group) => group.files?.length);

export default defineConfig(
	{
		ignores: [
			'android/',
			'assets/',
			'build/',
			'coverage/',
			'ios/',
			'.svelte-kit/',
			'static/',
			'.opencode/chrome-profile/'
		]
	},
	js.configs.recommended,
	ts.configs.recommended,
	svelte.configs.recommended,
	svelte.configs.prettier,
	{
		// `eslint-disable` and `@ts-ignore` comments are not a way out: the allowlists above are
		linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
		languageOptions: {
			globals: { ...globals.browser, ...globals.node },
			parserOptions: { extraFileExtensions: ['.svelte'] }
		},
		rules: {
			'@typescript-eslint/ban-ts-comment': 'error',
			'@typescript-eslint/no-explicit-any': 'error',
			// `must(value, 'what')` says what was missing; a bare `!` just hopes it is there
			'@typescript-eslint/no-non-null-assertion': 'error',
			'@typescript-eslint/no-unused-vars': [
				'error',
				{ argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }
			],
			// the app is served from the root of its domain and has no base path to resolve against
			'svelte/no-navigation-without-resolve': 'off',
			// `{' '}` keeps a space that Svelte would otherwise collapse (DilatorName.svelte)
			'svelte/no-useless-mustaches': 'off',
			'no-restricted-globals': [
				'error',
				{
					name: 'setTimeout',
					message:
						'Raw timers leak and stack up when they are copied. Use the file that already owns this kind of timer, or add this file to TIMER_OWNERS in eslint.config.js on purpose.'
				},
				{
					name: 'setInterval',
					message:
						'Raw timers leak and stack up when they are copied. Use the file that already owns this kind of timer, or add this file to TIMER_OWNERS in eslint.config.js on purpose.'
				}
			],
			'no-restricted-syntax': ['error', NO_EFFECT, ...NO_CLOCK],
			'no-empty': 'error',
			eqeqeq: ['error', 'always', { null: 'ignore' }],
			'no-console': ['error', { allow: ['warn'] }],
			'no-var': 'error',
			'no-param-reassign': 'error',
			// a function with more than 15 branches is several functions that should have their own names
			complexity: ['error', 15],
			'max-depth': ['error', 4],
			'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
			'no-shadow': 'off',
			'@typescript-eslint/no-shadow': ['error', { allow: ['_'] }]
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: { parserOptions: { parser: ts.parser } }
	},
	{ files: TIMER_OWNERS, rules: { 'no-restricted-globals': 'off' } },
	...restrictedSyntaxGroups,
	{
		// these need type information, so they only run on the app's own code (the service worker has its own tsconfig)
		files: ['src/**/*.{ts,svelte}'],
		ignores: ['src/service-worker/**'],
		languageOptions: { parserOptions: { projectService: true } },
		rules: {
			// a promise nobody waits for or catches is how an alarm or a save silently never happens
			'@typescript-eslint/no-floating-promises': 'error',
			'@typescript-eslint/no-misused-promises': 'error',
			'@typescript-eslint/await-thenable': 'error',
			'@typescript-eslint/require-await': 'error',
			'@typescript-eslint/only-throw-error': 'error',
			'@typescript-eslint/switch-exhaustiveness-check': [
				'error',
				{ considerDefaultExhaustiveForUnions: true }
			]
		}
	},
	{
		files: ['**/*.spec.ts', 'scripts/**'],
		rules: { 'no-restricted-globals': 'off', 'no-restricted-syntax': 'off' }
	},
	{
		// command-line tools: printing is their job
		files: ['scripts/**'],
		rules: { 'no-console': 'off', '@typescript-eslint/no-shadow': 'off' }
	},
	{
		// a `describe` is long by nature, and a mocked async call has nothing to await
		files: ['**/*.spec.ts'],
		rules: {
			'max-lines-per-function': 'off',
			'@typescript-eslint/require-await': 'off',
			'@typescript-eslint/no-non-null-assertion': 'off'
		}
	}
);
