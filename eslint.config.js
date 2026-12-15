import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';

// Files that already use raw timers. They are the only ones allowed to: a new file that needs a timer
// should go through one of these owners, or be added here on purpose, with a reason in the commit.
const TIMER_OWNERS = [
	'src/lib/alarm.ts',
	'src/lib/files.ts',
	'src/lib/holdRepeat.ts',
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
	'src/routes/+layout.svelte',
	'src/routes/custom/+page.svelte'
];

export default defineConfig(
	{ ignores: ['android/', 'assets/', 'build/', 'ios/', '.svelte-kit/', 'static/'] },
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
			'no-restricted-syntax': [
				'error',
				{
					selector: "CallExpression[callee.name='$effect']",
					message:
						'Prefer `$derived` or an event handler. Add this file to EFFECT_OWNERS in eslint.config.js only if it really is a side effect.'
				}
			]
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: { parserOptions: { parser: ts.parser } }
	},
	{ files: TIMER_OWNERS, rules: { 'no-restricted-globals': 'off' } },
	{ files: EFFECT_OWNERS, rules: { 'no-restricted-syntax': 'off' } },
	{
		files: ['**/*.spec.ts', 'scripts/**'],
		rules: { 'no-restricted-globals': 'off', 'no-restricted-syntax': 'off' }
	}
);
