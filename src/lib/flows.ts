/**
 * The map of the app: which screens (scenarios) there are, where they sit on the map, and what you tap
 * to get from one to the next. The flow viewer (`/dev/flows`) draws it; the tests keep it honest.
 *
 * A node is a scenario, because a screen is only meaningful in a state ("the timer, time to switch").
 * An edge is what the person does, in words they would use.
 */
export interface FlowNode {
	/** The scenario this node shows (`scenarios.ts`). */
	scenario: string;
	/** Where it sits: columns go right, rows go down. */
	col: number;
	row: number;
}

export interface FlowEdge {
	from: string;
	to: string;
	/** What the person does to get there. */
	label: string;
	/** Nobody taps anything: time passes, or the schedule moves on. */
	passes?: true;
}

export interface FlowLane {
	row: number;
	title: string;
}

export const LANES: readonly FlowLane[] = [
	{ row: 0, title: 'First run' },
	{ row: 1, title: 'Today' },
	{ row: 2, title: 'A session' },
	{ row: 3, title: 'Settings' },
	{ row: 4, title: 'Everything else' },
	{ row: 5, title: 'The website' }
];

export const NODES: readonly FlowNode[] = [
	{ scenario: 'first-run', col: 0, row: 0 },
	{ scenario: 'setup-program', col: 1, row: 0 },
	{ scenario: 'setup-dilators', col: 2, row: 0 },
	{ scenario: 'setup-streak', col: 3, row: 0 },
	{ scenario: 'setup-sound', col: 4, row: 0 },
	{ scenario: 'setup-confirm', col: 5, row: 0 },
	{ scenario: 'setup-confirm-before-surgery', col: 6, row: 0 },
	{ scenario: 'compatibility', col: 7, row: 0 },

	{ scenario: 'today-before-surgery', col: 0, row: 1 },
	{ scenario: 'today-rest', col: 1, row: 1 },
	{ scenario: 'today-due', col: 2, row: 1 },
	{ scenario: 'today-overdue', col: 3, row: 1 },
	{ scenario: 'today-streak-saved', col: 14, row: 1 },
	{ scenario: 'today-nicknames', col: 15, row: 1 },
	{ scenario: 'today-done', col: 4, row: 1 },
	{ scenario: 'today-new-dilator', col: 5, row: 1 },
	{ scenario: 'today-milestone', col: 6, row: 1 },
	{ scenario: 'today-late-night', col: 7, row: 1 },
	{ scenario: 'today-three-sessions', col: 8, row: 1 },
	{ scenario: 'today-day-off', col: 9, row: 1 },
	{ scenario: 'today-soon-again', col: 10, row: 1 },
	{ scenario: 'today-complete', col: 11, row: 1 },
	{ scenario: 'today-announcements', col: 12, row: 1 },
	{ scenario: 'today-announcements-urgent', col: 13, row: 1 },

	{ scenario: 'timer-start', col: 1, row: 2 },
	{ scenario: 'timer-running', col: 2, row: 2 },
	{ scenario: 'timer-paused', col: 3, row: 2 },
	{ scenario: 'timer-switch', col: 4, row: 2 },
	{ scenario: 'timer-switch-nudged', col: 5, row: 2 },
	{ scenario: 'timer-last', col: 6, row: 2 },
	{ scenario: 'timer-finished', col: 7, row: 2 },
	{ scenario: 'history-session-running', col: 8, row: 2 },
	{ scenario: 'timer-switch-counting-up', col: 9, row: 2 },
	{ scenario: 'timer-switch-no-clock', col: 10, row: 2 },
	{ scenario: 'timer-finished-checkin', col: 11, row: 2 },
	{ scenario: 'timer-early', col: 12, row: 2 },
	{ scenario: 'timer-return', col: 13, row: 2 },

	{ scenario: 'settings', col: 0, row: 3 },
	{ scenario: 'settings-schedule', col: 1, row: 3 },
	{ scenario: 'settings-alerts', col: 2, row: 3 },
	{ scenario: 'settings-session', col: 8, row: 3 },
	{ scenario: 'settings-swapping', col: 9, row: 3 },
	{ scenario: 'settings-announcements', col: 10, row: 3 },
	{ scenario: 'settings-checkin', col: 11, row: 3 },
	{ scenario: 'settings-data', col: 3, row: 3 },
	{ scenario: 'settings-encouragement', col: 4, row: 3 },
	{ scenario: 'settings-about', col: 5, row: 3 },
	{ scenario: 'settings-schedule-mixed', col: 6, row: 3 },
	{ scenario: 'settings-about-mixed', col: 7, row: 3 },

	{ scenario: 'custom', col: 0, row: 4 },
	{ scenario: 'history', col: 1, row: 4 },
	{ scenario: 'stats', col: 2, row: 4 },
	{ scenario: 'privacy', col: 3, row: 4 },
	{ scenario: 'terms', col: 5, row: 4 },
	{ scenario: 'year', col: 4, row: 4 },
	{ scenario: 'history-checkin', col: 6, row: 4 },
	{ scenario: 'stats-checkin', col: 7, row: 4 },
	{ scenario: 'history-calendar', col: 8, row: 4 },

	{ scenario: 'site-home', col: 0, row: 5 },
	{ scenario: 'site-get', col: 1, row: 5 },
	{ scenario: 'site-testers', col: 6, row: 5 },
	{ scenario: 'site-move', col: 7, row: 5 },
	{ scenario: 'site-whats-new', col: 8, row: 5 },
	{ scenario: 'site-home-returning', col: 2, row: 5 },
	{ scenario: 'site-support', col: 3, row: 5 },
	{ scenario: 'site-privacy', col: 4, row: 5 },
	{ scenario: 'site-terms', col: 5, row: 5 }
];

export const EDGES: readonly FlowEdge[] = [
	// first run
	{ from: 'site-home', to: 'site-get', label: 'Get the app' },
	{ from: 'site-get', to: 'first-run', label: 'Use the web version' },
	{ from: 'site-get', to: 'compatibility', label: 'Open with an outdated WebView' },
	{ from: 'compatibility', to: 'first-run', label: 'Update and try again' },
	{ from: 'site-get', to: 'site-testers', label: 'Join the Google Play test' },
	{ from: 'today-announcements', to: 'site-testers', label: 'Learn more' },
	{
		from: 'site-home',
		to: 'site-home-returning',
		label: 'Come back later, having used the web version'
	},
	{ from: 'site-home-returning', to: 'today-due', label: 'Open the web version' },
	{ from: 'today-due', to: 'site-home-returning', label: 'Back to dilation.site' },
	{ from: 'settings-announcements', to: 'site-home-returning', label: 'Back to dilation.site' },
	{ from: 'site-home-returning', to: 'site-move', label: 'Open the old address with saved data' },
	{ from: 'site-move', to: 'today-due', label: 'Move to dilation.site' },
	{ from: 'site-home', to: 'site-support', label: 'Support' },
	{ from: 'site-home', to: 'site-privacy', label: 'Privacy (in the footer)' },
	{ from: 'site-home', to: 'site-terms', label: 'Terms (in the footer)' },
	{ from: 'site-home', to: 'site-whats-new', label: "What's new (in the footer)" },
	{ from: 'settings-announcements', to: 'site-whats-new', label: 'Learn more' },
	{ from: 'first-run', to: 'setup-program', label: 'Set the surgery date' },
	{ from: 'setup-program', to: 'setup-dilators', label: 'Pick a program' },
	{ from: 'setup-dilators', to: 'setup-streak', label: 'Say which dilators you have' },
	{ from: 'setup-streak', to: 'setup-sound', label: 'Streak yes or no' },
	{ from: 'setup-sound', to: 'setup-confirm', label: 'Continue after the sound check' },
	{ from: 'setup-sound', to: 'setup-confirm-before-surgery', label: 'Surgery is still ahead' },
	{ from: 'setup-confirm', to: 'today-due', label: 'Yes, that looks right ✓' },
	{ from: 'setup-confirm', to: 'settings-schedule', label: 'No, take me to my schedule' },
	{
		from: 'setup-confirm-before-surgery',
		to: 'today-before-surgery',
		label: 'Yes, that looks right ✓'
	},

	// today
	{ from: 'today-due', to: 'timer-start', label: 'Start morning session' },
	{ from: 'today-due', to: 'today-nicknames', label: 'Give dilators nicknames', passes: true },
	{
		from: 'today-due',
		to: 'today-streak-saved',
		label: 'A day is missed, with a streak saver in hand',
		passes: true
	},
	{ from: 'today-overdue', to: 'timer-start', label: 'Start' },
	{ from: 'today-done', to: 'timer-start', label: 'Start evening session' },
	{ from: 'today-late-night', to: 'timer-start', label: 'Start late-night session' },
	{ from: 'today-due', to: 'custom', label: 'Custom session' },
	{ from: 'today-rest', to: 'custom', label: 'Do a custom session anyway' },
	{ from: 'today-new-dilator', to: 'today-due', label: 'Okay, here we go ♡' },
	{ from: 'today-milestone', to: 'today-due', label: 'Dismiss the message ✕' },
	{ from: 'today-due', to: 'history', label: 'History tab' },
	{ from: 'today-due', to: 'settings', label: 'Settings tab' },
	{
		from: 'today-due',
		to: 'today-announcements',
		label: 'A new announcement arrives',
		passes: true
	},
	{
		from: 'today-due',
		to: 'today-announcements-urgent',
		label: 'An important notice arrives',
		passes: true
	},
	{ from: 'settings', to: 'settings-announcements', label: 'About the App' },

	// time passing on Today
	{ from: 'today-before-surgery', to: 'today-rest', label: 'Days pass', passes: true },
	{
		from: 'today-rest',
		to: 'today-new-dilator',
		label: 'Weeks pass: a new dilator joins',
		passes: true
	},
	{ from: 'today-due', to: 'today-overdue', label: 'The morning goes by', passes: true },
	{
		from: 'today-done',
		to: 'today-day-off',
		label: 'A day off, in a phase with days off',
		passes: true
	},
	{ from: 'today-due', to: 'today-milestone', label: 'A month goes by', passes: true },
	{
		from: 'today-overdue',
		to: 'today-late-night',
		label: 'Midnight comes and the evening was missed',
		passes: true
	},

	// a session
	{ from: 'timer-start', to: 'timer-running', label: 'Go!' },
	{ from: 'timer-start', to: 'today-due', label: 'Stop → Discard session' },
	{ from: 'timer-running', to: 'today-due', label: 'Stop → Discard session' },
	{ from: 'timer-start', to: 'timer-return', label: 'Go after a week away' },
	{ from: 'timer-return', to: 'timer-running', label: 'After the first minute' },
	{ from: 'timer-running', to: 'timer-early', label: 'Stop and save before halfway' },
	{ from: 'timer-paused', to: 'timer-early', label: 'Stop and save before halfway' },
	{ from: 'timer-switch', to: 'timer-early', label: 'Stop and save before halfway' },
	{ from: 'timer-early', to: 'today-done', label: 'Done ♡' },
	{ from: 'timer-running', to: 'timer-paused', label: 'Pause' },
	{
		from: 'timer-running',
		to: 'history-session-running',
		label: 'Tap the top row, then History'
	},
	{ from: 'history-session-running', to: 'timer-running', label: 'Back to session' },
	{ from: 'timer-paused', to: 'timer-running', label: 'Continue' },
	{ from: 'timer-running', to: 'timer-switch', label: 'A timer ends, more to come' },
	{
		from: 'timer-switch',
		to: 'timer-switch-nudged',
		label: 'Wait past the switch window',
		passes: true
	},
	{ from: 'timer-switch', to: 'timer-running', label: 'I switched ✓' },
	{ from: 'timer-switch-nudged', to: 'timer-running', label: 'I switched ✓' },
	{
		from: 'timer-switch',
		to: 'timer-switch-counting-up',
		label: 'Top row → Turn off the countdown between swaps'
	},
	{
		from: 'settings-swapping',
		to: 'timer-switch-counting-up',
		label: 'Turn off the countdown between swaps'
	},
	{ from: 'timer-switch-counting-up', to: 'timer-running', label: 'I switched ✓' },
	{
		from: 'timer-switch-counting-up',
		to: 'timer-switch-no-clock',
		label: 'Also turn off the swap timer (top row or Settings → Swapping)',
		passes: true
	},
	{ from: 'timer-switch-no-clock', to: 'timer-running', label: 'I switched ✓' },
	{ from: 'timer-running', to: 'timer-last', label: 'On to the last dilator' },
	{ from: 'timer-last', to: 'timer-finished', label: 'The last timer ends' },
	{ from: 'timer-finished', to: 'today-done', label: 'Yay! (tap it away)' },
	{ from: 'timer-finished', to: 'today-complete', label: 'Finish the last session of the day' },
	{ from: 'today-complete', to: 'timer-start', label: 'Start an extra session' },
	{ from: 'timer-finished', to: 'stats', label: 'More statistics' },

	// settings
	{ from: 'settings', to: 'settings-schedule', label: 'Your schedule' },
	{ from: 'settings', to: 'settings-session', label: 'Session start & finish' },
	{ from: 'settings', to: 'settings-swapping', label: 'Swapping' },
	{ from: 'settings', to: 'settings-checkin', label: 'Check-in' },
	{ from: 'today-due', to: 'settings-data', label: 'A small heads-up about error reports' },
	{ from: 'today-due', to: 'settings-checkin', label: 'Want to note how sessions feel?' },
	{
		from: 'settings-checkin',
		to: 'timer-finished-checkin',
		label: 'Turn it on, then finish a session'
	},
	{ from: 'timer-finished-checkin', to: 'today-done', label: 'Yay! (with how it felt)' },
	{ from: 'timer-finished-checkin', to: 'history-checkin', label: 'Look back in History' },
	{ from: 'history-checkin', to: 'stats-checkin', label: 'Statistics' },
	{ from: 'settings', to: 'settings-alerts', label: 'Sound & alerts' },
	{ from: 'settings', to: 'settings-data', label: 'Your data' },
	{ from: 'settings', to: 'settings-encouragement', label: 'Encouragement' },
	{ from: 'settings', to: 'settings-about', label: 'Your recovery' },
	{ from: 'settings', to: 'privacy', label: 'Privacy' },
	{ from: 'settings', to: 'terms', label: 'Terms' },
	{
		from: 'settings-about',
		to: 'settings-about-mixed',
		label: 'Add some of a set, or swap and remove one'
	},
	{
		from: 'settings-about',
		to: 'settings-schedule-mixed',
		label: 'Add a set, then mix dilators in the schedule'
	},
	{ from: 'settings-data', to: 'site-get', label: 'Get the iPhone or Android app' },
	{
		from: 'settings-schedule',
		to: 'today-three-sessions',
		label: 'Choose three times a day for a phase'
	},

	{
		from: 'today-three-sessions',
		to: 'today-soon-again',
		label: 'The next session is less than two hours after the last one',
		passes: true
	},

	// everything else
	{ from: 'custom', to: 'timer-start', label: 'Start' },
	{ from: 'custom', to: 'today-due', label: '‹ back' },
	{ from: 'history', to: 'stats', label: 'Statistics' },
	{ from: 'history', to: 'history-calendar', label: 'Calendar' },
	{ from: 'history-calendar', to: 'history', label: 'List' },
	{ from: 'stats', to: 'history', label: '‹ back' },
	{ from: 'history', to: 'year', label: 'Your 2026 in Bunny/Kitty Stretches' },
	{
		from: 'today-due',
		to: 'year',
		label: 'Your 2026 in Bunny/Kitty Stretches (a card in December and January)'
	},
	{ from: 'year', to: 'history', label: '‹ back' }
];
