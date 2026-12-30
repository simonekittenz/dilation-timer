/**
 * Things a person does in the app, and what they should see afterwards: open a scenario, tap these in order,
 * and look at the page. They run in a real browser (`npm run scenarios:check`), because the store that
 * ties the screens together only works there. They are what makes it safe to move the store's decisions
 * into plain functions: the same taps must keep giving the same result.
 */

/**
 * A button or link by (part of) the words on it or its label, or by a selector for when the words change. With
 * `value`, the thing found is a field, and that is typed into it instead of tapping. With `text`, it is the first
 * thing matching the selector that has those words, which is how to aim at one section of a long page.
 */
export type Tap = string | { css: string; value?: string; text?: string };

export interface TapCheck {
	name: string;
	/** Where to start (`scenarios.ts`). */
	scenario: string;
	taps: Tap[];
	/** Words that must be on the page afterwards. */
	shows: string;
	/** Words that must be gone. */
	gone?: string;
}

const INTRO_SECOND_BUTTON: Tap = {
	css: '[data-testid="new-dilator"] .buttons button:nth-of-type(2)'
};
const SETUP_BACK: Tap = { css: 'button[aria-label="Back"]' };

export const TAP_CHECKS: readonly TapCheck[] = [
	{
		name: 'find requirements without loading the timer',
		scenario: 'compatibility',
		taps: [{ css: 'details summary' }],
		shows: 'WebView 111'
	},
	{
		name: 'dismiss an announcement and find it again in Settings',
		scenario: 'today-announcements',
		taps: [{ css: '[data-testid="dismiss-news"]' }, 'Settings', 'About the App'],
		shows: 'Want to test the Android app?'
	},
	{
		name: 'check for updates from the first Settings item',
		scenario: 'settings',
		taps: [{ css: '.menu a:first-child' }, 'Check for updates'],
		shows: "You're up to date"
	},
	{
		name: 'an important announcement appears only once',
		scenario: 'today-announcements-urgent',
		taps: ['History', 'Today'],
		shows: 'Start morning session',
		gone: 'Want to test the Android app?'
	},
	{
		name: 'read release notes separately from announcements',
		scenario: 'settings-announcements',
		taps: [{ css: '[data-testid="news-releases"]' }],
		shows: 'One Start button on Today',
		gone: 'Want to test the Android app?'
	},
	// Today says how long ago the last session was
	{
		name: 'Today says how long ago the last session was, above the start button',
		scenario: 'today-due',
		taps: [{ css: '[data-testid="year-card"] .close' }],
		shows: 'Last session 11 h'
	},
	{
		name: 'the quiet start button still works right after a session',
		scenario: 'today-soon-again',
		taps: [{ css: '.routine button.ghost', text: 'Start afternoon session' }],
		shows: "Let's get started"
	},
	{
		name: 'select a later session without starting it',
		scenario: 'today-due',
		taps: [{ css: 'button[data-slot="evening"]' }],
		shows: 'Start evening session',
		gone: 'Start morning session'
	},
	{
		name: 'skip the selected session and go back to the first open one',
		scenario: 'today-due',
		taps: [
			{ css: 'button[data-slot="evening"]' },
			{ css: '.slots li:last-child button', text: 'Skip' }
		],
		shows: 'Start morning session',
		gone: 'Start evening session'
	},
	{
		name: 'undo a skip to bring the morning session back',
		scenario: 'today-due',
		taps: ['Skip', 'Undo'],
		shows: 'Start morning session'
	},
	{
		name: 'start an extra session after finishing the schedule',
		scenario: 'today-complete',
		taps: ['Start an extra session'],
		shows: "Let's get started"
	},

	// starting a session
	{
		name: "start today's session",
		scenario: 'today-due',
		taps: ['Start morning session'],
		shows: "Let's get started"
	},
	{
		name: 'start the late-night session',
		scenario: 'today-late-night',
		taps: ['Start late-night session'],
		shows: "Let's get started"
	},
	{
		name: 'start a custom session',
		scenario: 'custom',
		taps: ['Next →', 'Start'],
		shows: "Let's get started"
	},

	// running it
	{
		name: 'session overview explains the dilation timer',
		scenario: 'timer-running',
		taps: [{ css: 'button.top' }],
		shows: 'Keep this dilator in while I count down.',
		gone: 'Countdown between swaps'
	},
	{
		name: 'session overview keeps advanced swap controls in More swap settings',
		scenario: 'timer-switch',
		taps: [{ css: 'button.top' }],
		shows: 'More swap settings',
		gone: 'Detailed swap settings'
	},
	{
		name: 'session overview opens the full swap settings',
		scenario: 'timer-switch',
		taps: [{ css: 'button.top' }, 'More swap settings'],
		shows: 'Detailed swap settings',
		gone: 'Which swaps count?'
	},
	{
		name: 'session overview can skip future preparation screens without starting this timer',
		scenario: 'timer-start',
		taps: [{ css: 'button.top' }, { css: '[aria-label="Preparation screen"]' }, 'Close'],
		shows: 'The dilation timer only starts when you press Go.',
		gone: 'Next dilator'
	},
	{
		name: 'session overview remembers to skip the preparation screen next time',
		scenario: 'today-due',
		taps: [
			'Start morning session',
			{ css: 'button.top' },
			{ css: '[aria-label="Preparation screen"]' },
			'Close',
			'Stop',
			'Discard session',
			'Start morning session'
		],
		shows: 'Next dilator',
		gone: 'Go!'
	},
	{
		name: 'session overview can hide the preparation timer and keep Go available',
		scenario: 'timer-start',
		taps: [{ css: 'button.top' }, { css: '[aria-label="Show preparation timer"]' }, 'Close'],
		shows: 'Go!',
		gone: 'Reset'
	},
	{
		name: 'session overview can stop nudging during a swap',
		scenario: 'timer-switch-nudged',
		taps: [{ css: 'button.top' }, { css: '[aria-label="Countdown between swaps"]' }, 'Close'],
		shows: 'Swapping for',
		gone: 'Chill out'
	},
	{
		name: 'session overview can hide the swap clock without starting the next timer',
		scenario: 'timer-switch-counting-up',
		taps: [{ css: 'button.top' }, { css: '[aria-label="Swap timer"]' }, 'Close'],
		shows: 'Take your time ♡',
		gone: 'Swapping for'
	},
	{
		name: 'Go! starts the first timer',
		scenario: 'timer-start',
		taps: ['Go!'],
		shows: 'Next dilator',
		gone: 'Go!'
	},
	{ name: 'pause', scenario: 'timer-running', taps: ['Pause'], shows: 'Continue' },
	{
		name: 'a running timer says the top row opens the overview and the menu',
		scenario: 'timer-running',
		taps: [{ css: '[data-testid="menu-hint"]' }],
		shows: 'Tap the top row for your overview'
	},
	{
		name: 'opening the overview takes the hint away for good',
		scenario: 'timer-running',
		taps: [{ css: 'button.top' }, 'Close'],
		shows: 'Pause + 1 min',
		gone: 'Tap the top row for your overview'
	},
	{
		name: 'look at History from the overview, and the strip says a session is running',
		scenario: 'timer-running',
		taps: [{ css: 'button.top' }, 'History'],
		shows: 'Back to session'
	},
	{
		name: 'back to the session from the strip',
		scenario: 'history-session-running',
		taps: ['Back to session'],
		shows: 'Pause + 1 min'
	},
	{
		name: 'pause and continue',
		scenario: 'timer-running',
		taps: ['Pause', 'Continue'],
		shows: 'Next dilator',
		gone: 'Continue'
	},
	{
		name: 'skip to the next dilator',
		scenario: 'timer-running',
		taps: ['Next dilator'],
		shows: 'Time to switch',
		gone: 'Next dilator'
	},
	{
		name: 'the switch screen says how much wider the next dilator is',
		scenario: 'timer-switch',
		taps: [{ css: '[data-testid="size"]' }],
		shows: '26 mm (+3 mm)'
	},
	{
		name: 'I switched starts the next timer',
		scenario: 'timer-switch',
		taps: ['I switched'],
		shows: 'Next dilator',
		gone: 'Time to switch'
	},
	{
		name: 'Finish now ends the session',
		scenario: 'timer-last',
		taps: ['Finish now'],
		shows: 'All done, you did it!'
	},
	{
		name: 'Yay files the session away',
		scenario: 'timer-finished',
		taps: ['Yay!'],
		shows: 'Morning Done'
	},

	{
		name: 'say how a session felt on the end screen, and it is filed with the session',
		scenario: 'timer-finished-checkin',
		taps: [{ css: '[aria-label="Pain or discomfort 3"]' }, 'Yay!'],
		shows: 'Morning Done',
		gone: 'How did it go?'
	},
	{
		name: 'chill out gives a fresh switch window',
		scenario: 'timer-switch-nudged',
		taps: ['Chill out'],
		shows: "No rush to swap, I'll nudge you louder in"
	},
	{
		name: 'with the countdown off, the switch screen only counts up and has nothing to postpone',
		scenario: 'timer-switch-counting-up',
		taps: [{ css: '[data-testid="swap-timer"]' }],
		shows: 'Swapping for',
		gone: '+ 1 min'
	},
	{
		name: 'with the countdown off, I switched still starts the next timer',
		scenario: 'timer-switch-counting-up',
		taps: ['I switched'],
		shows: 'Next dilator',
		gone: 'Swapping for'
	},
	{
		name: 'with the swap timer off as well, the switch screen shows no clock, only a kind word',
		scenario: 'timer-switch-no-clock',
		taps: [{ css: '[data-testid="no-swap-timer"]' }],
		shows: 'Take your time',
		gone: 'Swapping for'
	},
	{
		name: 'with no clock either, I switched still starts the next timer',
		scenario: 'timer-switch-no-clock',
		taps: ['I switched'],
		shows: 'Next dilator',
		gone: 'Take your time'
	},
	{
		name: 'turn the swap timer off too, once the countdown is off',
		scenario: 'settings-swapping',
		taps: [
			{ css: '[role="switch"][aria-label*="countdown" i]' },
			{ css: '[aria-label="Swap timer"]' }
		],
		shows: 'No clock while you swap'
	},
	{
		name: 'turn off the countdown between swaps in Settings, and the settings that belong to it go',
		scenario: 'settings-swapping',
		taps: [{ css: '[role="switch"][aria-label*="countdown" i]' }],
		shows: 'I just time the swap',
		gone: 'Detailed swap settings'
	},
	{
		name: 'detailed swap settings still allow editing individual times',
		scenario: 'settings-swapping',
		taps: [
			{ css: '[data-testid="swap-details"] > summary' },
			{ css: '[data-testid="smart-row"] summary' },
			{ css: '[data-testid="smart-row"] input', value: '2.5' },
			'Use this'
		],
		shows: 'Back to learning'
	},
	{
		name: 'detailed swap settings keep extra time available without smart timing',
		scenario: 'settings-swapping',
		taps: [
			{ css: '[aria-label="Smart timer"]' },
			{ css: '[data-testid="swap-details"] > summary' }
		],
		shows: 'Extra time for a new dilator',
		gone: 'Which swaps count?'
	},
	{
		name: 'a minute more before the nudge',
		scenario: 'timer-switch',
		taps: ['Add one minute'],
		shows: 'First time with this size. Take your time ♡ 03:'
	},
	{
		name: 'one more minute on the timer',
		scenario: 'timer-running',
		taps: ['Add one minute'],
		shows: '07:'
	},
	{
		name: 'stop before Go without offering to log preparation as dilation',
		scenario: 'timer-start',
		taps: ['Stop'],
		shows: 'Discard session',
		gone: 'Stop and save'
	},
	{
		name: 'stop and save a partial session, skipping the remaining dilators',
		scenario: 'timer-running',
		taps: ['Stop', 'Stop and save', 'Done ♡'],
		shows: 'Morning Done',
		gone: 'Next dilator'
	},
	{
		name: 'a short finish has a quiet goodbye',
		scenario: 'timer-early',
		taps: ['Done ♡'],
		shows: 'Morning Done'
	},
	{
		name: 'a first session back can end gently too',
		scenario: 'timer-return',
		taps: ['Stop', 'Stop and save'],
		shows: 'Thank you for showing up',
		gone: 'Yay!'
	},
	{
		name: 'stop and save a paused timer with its actual time',
		scenario: 'timer-paused',
		taps: ['Stop', 'Stop and save'],
		shows: 'With the dilators 8 min',
		gone: 'Next dilator'
	},
	{
		name: 'stop between dilators without starting the next timer',
		scenario: 'timer-switch',
		taps: ['Stop', 'Stop and save'],
		shows: 'With the dilators 15 min',
		gone: 'I switched'
	},
	{
		name: 'stop and discard the session',
		scenario: 'timer-running',
		taps: ['Stop', 'Discard session'],
		shows: "Today's routine",
		gone: 'Next dilator'
	},
	{
		name: 'stop the session, then keep going',
		scenario: 'timer-running',
		taps: ['Stop', 'Keep going'],
		shows: 'Next dilator',
		gone: 'Stop this session?'
	},

	// the first run
	{
		name: 'finish setup the day before surgery and see the countdown',
		scenario: 'first-run',
		taps: [
			{ css: 'input[type="date"]', value: '2026-12-17' },
			'Continue',
			'WIH standard',
			'Continue',
			'Yes, show my streak',
			'Continue',
			'Yes, that looks right'
		],
		shows: 'Surgery tomorrow',
		gone: 'No routine covers today'
	},
	{
		name: 'pick a program',
		scenario: 'setup-program',
		taps: ['WIH standard'],
		shows: 'Which dilators do you have?'
	},
	{
		name: 'pick a schedule that is not listed',
		scenario: 'setup-program',
		taps: ['Something else'],
		shows: 'Which dilators do you have?'
	},
	{
		name: 'look at a program before choosing it',
		scenario: 'setup-program',
		taps: [{ css: 'details.preview summary' }],
		shows: 'Days 1 to 7'
	},
	{
		name: 'back from the dilators to the programs',
		scenario: 'setup-dilators',
		taps: [SETUP_BACK],
		shows: 'Which schedule would you like?'
	},
	{
		name: 'back from the program to the date',
		scenario: 'setup-program',
		taps: [SETUP_BACK],
		shows: 'When is your surgery?'
	},
	{
		name: 'back from the streak to the dilators',
		scenario: 'setup-streak',
		taps: [SETUP_BACK],
		shows: 'Which dilators do you have?'
	},
	{
		name: 'back from the plan to the sound check',
		scenario: 'setup-confirm',
		taps: [SETUP_BACK],
		shows: 'Sound check'
	},
	{
		name: 'back from the sound check to the streak',
		scenario: 'setup-sound',
		taps: [SETUP_BACK],
		shows: 'Would you like a streak?'
	},
	{
		name: 'keep the WIH dilators',
		scenario: 'setup-dilators',
		taps: ['Continue'],
		shows: 'Would you like a streak?'
	},
	{
		name: 'have only Soul Source: see what takes the place of the WIH dilators, and carry on',
		scenario: 'setup-dilators',
		taps: [
			{ css: 'input[aria-label="Soul Source"]' },
			{ css: 'input[aria-label="WIH"]' },
			'Continue'
		],
		shows: 'Would you like a streak?'
	},
	{
		name: 'unticking the last set stops you carrying on',
		scenario: 'setup-dilators',
		taps: [{ css: 'input[aria-label="WIH"]' }],
		shows: 'Tick at least one set'
	},
	{
		name: 'give the surgery date',
		scenario: 'first-run',
		taps: [{ css: 'input[type="date"]', value: '2026-11-04' }, 'Continue'],
		shows: 'Which schedule would you like?'
	},
	{
		name: 'say yes to the streak',
		scenario: 'setup-streak',
		taps: ['Yes, show my streak'],
		shows: 'Sound check',
		gone: 'Restore purchases'
	},
	{
		name: 'sound check plays the alarm without opening the shop',
		scenario: 'setup-sound',
		taps: ['Test sound'],
		shows: 'Did you hear it?',
		gone: 'Get Meow'
	},
	{
		name: 'sound check keeps a muted volume when going back from the plan',
		scenario: 'setup-sound',
		taps: [{ css: '[aria-label="Alarm volume"]', value: '0' }, 'Continue', SETUP_BACK],
		shows: 'Sounds are off'
	},
	{
		name: 'sound check only shows packs after opening more sound options',
		scenario: 'setup-sound',
		taps: [{ css: '[data-testid="more-sound-options"] summary' }],
		shows: 'Restore purchases'
	},
	{
		name: 'sound check leads to the plan without requiring a purchase',
		scenario: 'setup-sound',
		taps: ['Continue'],
		shows: 'Does this look right?'
	},
	{
		name: 'confirm the plan',
		scenario: 'setup-confirm',
		taps: ['Yes, that looks right'],
		shows: "Today's routine",
		gone: 'Does this look right?'
	},

	// the new dilator
	{
		name: 'a new dilator: okay, here we go',
		scenario: 'today-new-dilator',
		taps: ['Okay, here we go'],
		shows: "Today's routine",
		gone: 'New dilator appears!'
	},
	{
		name: 'a new dilator: not sure',
		scenario: 'today-new-dilator',
		taps: [INTRO_SECOND_BUTTON],
		shows: 'Push back 1 day'
	},
	{
		name: 'a new dilator: push the phase back a day',
		scenario: 'today-new-dilator',
		taps: [INTRO_SECOND_BUTTON, 'Push back 1 day'],
		shows: 'Pushed back 1 day',
		gone: 'New dilator appears!'
	},

	// History
	{
		name: 'calendar can change months and return to today without opening a session',
		scenario: 'history-calendar',
		taps: [
			'Previous month',
			{ css: '[data-date="2026-11-28"]' },
			'Jump to today',
			{ css: '[aria-current="date"][aria-pressed="true"]' }
		],
		shows: 'Calendar',
		gone: 'Pain or discomfort:'
	},
	{
		name: 'calendar can edit a check-in through Select',
		scenario: 'history-calendar',
		taps: ['Select', { css: '[data-testid="select-entry"]' }, 'Edit check-in'],
		shows: 'Save'
	},
	{
		name: 'open the calendar and inspect a session on a previous day',
		scenario: 'history',
		taps: [
			'Calendar',
			{ css: '[data-date="2026-12-15"]' },
			{ css: '[data-testid="calendar-session"]' }
		],
		shows: '20 s'
	},
	{
		name: 'open a calendar session to see its check-in',
		scenario: 'history-calendar',
		taps: [{ css: '[data-testid="calendar-session"]' }],
		shows: '1/10'
	},
	{
		name: 'add a forgotten session for the selected calendar date',
		scenario: 'history-calendar',
		taps: [
			{ css: '[data-date="2026-12-09"]' },
			{ css: '[data-testid="add-session"]' },
			{ css: '[data-testid="add-slot-morning"]' },
			{ css: '[data-testid="add-session-go"]' },
			{ css: '[data-date="2026-12-09"][aria-pressed="true"]' },
			{ css: '[data-testid="calendar-session"]' }
		],
		shows: 'added by hand'
	},
	{
		name: 'return to the list from the calendar',
		scenario: 'history-calendar',
		taps: ['List'],
		shows: '2026-12-15 · 2 sessions'
	},
	{
		name: 'show the time spent swapping under the next dilator',
		scenario: 'history',
		taps: [{ css: '[data-testid="swap-time"]', text: '20 s' }],
		shows: '15 s',
		gone: '(evening session)'
	},
	{
		name: 'put in a session that was done but never made it into the history',
		scenario: 'history',
		taps: ["I did one that isn't here", 'Morning', 'Add it'],
		shows: 'added by hand'
	},
	{
		name: 'add a check-in to a session in the history',
		scenario: 'history-checkin',
		taps: [
			'Select',
			{ css: '.entry + .entry [data-testid="select-entry"]' },
			'Add check-in',
			{ css: '[aria-label="Pain or discomfort 2"]' },
			{ css: '[data-testid="checkin-save"]' }
		],
		shows: '2/10'
	},
	{
		name: 'add a depth to a session in the history',
		scenario: 'history-checkin',
		taps: [
			'Select',
			{ css: '.entry + .entry [data-testid="select-entry"]' },
			'Add check-in',
			{ css: '[aria-label="More Depth"]' },
			{ css: '[aria-label="More Depth"]' },
			{ css: '[data-testid="checkin-save"]' }
		],
		shows: '7 in'
	},
	{
		name: 'edit an existing check-in from History selection',
		scenario: 'history-checkin',
		taps: ['Select', { css: '[data-testid="select-entry"]' }, 'Edit check-in'],
		shows: 'Save',
		gone: 'Delete (1)'
	},
	{
		name: 'look at the check-in trends over everything so far',
		scenario: 'stats-checkin',
		taps: [{ css: '[data-testid="checkin-range"] button', text: 'All' }],
		shows: 'Pain or discomfort'
	},
	{
		name: 'take a look at the check-in from the offer on Today',
		scenario: 'today-due',
		taps: [
			{ css: '[data-testid="diagnostics-notice"] button', text: 'Got it' },
			'Want to note how sessions feel?'
		],
		shows: 'Ask after each session'
	},
	{
		name: 'put the check-in offer away for good',
		scenario: 'today-due',
		taps: [
			{ css: '[data-testid="diagnostics-notice"] button', text: 'Got it' },
			{ css: '[data-testid="checkin-offer"] button' },
			'Settings',
			'Today'
		],
		shows: 'Morning',
		gone: 'Want to note how sessions feel?'
	},
	{
		name: 'read the heads-up about error reports on Today, then put it away',
		scenario: 'today-due',
		taps: [{ css: '[data-testid="diagnostics-notice"] button', text: 'Got it' }],
		shows: 'Want to note how sessions feel?',
		gone: 'A small heads-up'
	},
	{
		name: 'turn off sharing error reports in Your data',
		scenario: 'settings-data',
		taps: [{ css: '[role="switch"][data-testid="diagnostics-toggle"]' }],
		shows: 'Off. Nothing is sent.'
	},
	{
		name: 'open the check-in settings',
		scenario: 'settings',
		taps: ['Check-in'],
		shows: 'Ask after each session'
	},
	{
		name: 'turn off the check-in and hide its questions',
		scenario: 'settings-checkin',
		taps: [{ css: '[role="switch"][aria-label="Ask after each session"]' }],
		shows: 'Off. Nothing is asked',
		gone: 'YOUR QUESTIONS'
	},
	{
		name: 'delete a single selected session from History',
		scenario: 'history',
		taps: ['Select', { css: '[data-testid="select-entry"]' }, 'Delete', 'Yes, delete'],
		shows: '2026-12-15 · 1 session',
		gone: '2026-12-15 · 2 sessions'
	},
	{
		name: 'delete both selected sessions and keep the previous day intact',
		scenario: 'history',
		taps: [
			'Select',
			{ css: '[data-testid="select-entry"]' },
			{ css: '.entry + .entry [data-testid="select-entry"]' },
			'Delete',
			'Yes, delete'
		],
		shows: '2026-12-14 · 2 sessions',
		gone: '2026-12-15'
	},
	{
		name: 'back out of deleting a session and keep its check-in',
		scenario: 'history-checkin',
		taps: ['Select', { css: '[data-testid="select-entry"]' }, 'Delete', 'Keep', 'Cancel'],
		shows: '2026-12-15 · 2 sessions',
		gone: 'Yes, delete'
	},

	{
		name: 'look back on the year from History',
		scenario: 'history',
		taps: ['Your 2026 in Bunny Stretches'],
		shows: 'a lot of looking after yourself'
	},
	{
		name: 'look back on the year from the card on Today, and the card is gone afterwards',
		scenario: 'today-due',
		taps: ['Your 2026 in Bunny Stretches', '‹', 'Today'],
		shows: 'Morning',
		gone: 'Look back on your year'
	},
	{
		name: 'put the year card away',
		scenario: 'today-due',
		taps: [{ css: '[data-testid="year-card"] .close' }],
		shows: 'Morning',
		gone: 'Look back on your year'
	},

	// animations
	{
		name: 'choose fewer animations, and the screen says what it means',
		scenario: 'settings-encouragement',
		taps: ['Fewer animations'],
		shows: 'Nothing sways, sparkles or slides'
	},

	// the sound packs
	{
		name: 'find support in About the App without opening the purchase options',
		scenario: 'settings',
		taps: ['About the App'],
		shows: 'Support the app',
		gone: 'Restore purchases'
	},
	{
		name: 'explore the optional sound packs in About the App',
		scenario: 'settings-announcements',
		taps: [{ css: '[data-testid="support-packs"] summary' }],
		shows: 'Get Meow'
	},
	{
		name: 'buy one sound pack: only the other one is offered after that',
		scenario: 'settings-alerts',
		taps: ['Get Cute noises'],
		shows: 'it is yours now',
		gone: 'Get Both packs'
	},
	{
		name: 'a locked sound pack says how to unlock it',
		scenario: 'settings-alerts',
		taps: [{ css: '[data-testid="sound-packs"] [role="radio"]', text: 'Meow' }],
		shows: 'Meow is locked'
	},
	{
		name: 'buy both packs in one go',
		scenario: 'settings-alerts',
		taps: ['Get Both packs'],
		shows: 'it is yours now',
		gone: 'Get Meow'
	},

	{
		name: 'open the terms of use from Settings',
		scenario: 'settings',
		taps: ['Terms'],
		shows: 'It is not medical advice'
	},
	{
		name: 'open Session start & finish from Settings',
		scenario: 'settings',
		taps: ['Session start & finish'],
		shows: 'Show preparation timer'
	},
	{
		name: 'turning off preparation hides only the nested timer setting',
		scenario: 'settings-session',
		taps: [{ css: '[role="switch"][aria-label$="preparation screen" i]' }],
		shows: 'last dilator',
		gone: 'Show preparation timer'
	},
	{
		name: 'hiding the preparation timer still lets the user prepare before Go',
		scenario: 'settings-session',
		taps: [
			{ css: '[role="switch"][aria-label="Show preparation timer"]' },
			'Today',
			'Start morning session'
		],
		shows: 'Go!',
		gone: 'Reset'
	},
	{
		name: 'open Swapping from Settings',
		scenario: 'settings',
		taps: ['Swapping'],
		shows: 'Detailed swap settings',
		gone: 'Extra time for a new dilator'
	},
	{
		name: 'open Sound & alerts from Settings',
		scenario: 'settings',
		taps: ['Sound & alerts'],
		shows: 'Alarm sound'
	},
	{
		name: 'open the privacy page from Settings',
		scenario: 'settings',
		taps: ['Privacy'],
		shows: 'The short version'
	},

	// the website
	{
		name: 'return to the website from Today',
		scenario: 'today-due',
		taps: ['Back to dilation.site'],
		shows: 'Open the web version'
	},
	{
		name: 'return to the website from About the App',
		scenario: 'settings-announcements',
		taps: ['Back to dilation.site'],
		shows: 'Open the web version'
	},
	{
		name: 'find the backup fallback when moving from the old site',
		scenario: 'site-move',
		taps: [{ css: 'main details summary' }],
		shows: 'Restore backup'
	},
	{
		name: 'the main Android button opens the Google Play test instructions',
		scenario: 'site-get',
		taps: [{ css: '#android a.btn', text: 'Join the Google Play test' }],
		shows: 'Test Dilation Timer on Android'
	},
	{
		name: 'get the app from the front page',
		scenario: 'site-home',
		taps: [{ css: '[data-testid="get-app"]' }],
		shows: 'Download the app for the best experience'
	},
	{
		name: 'use the web version from the get-the-app page, and land on the first questions',
		scenario: 'site-get',
		taps: ['Use the web version'],
		shows: 'When is your surgery?'
	},
	{
		name: 'go straight back to the app from the front page when you already use it',
		scenario: 'site-home-returning',
		taps: [{ css: '[data-testid="open-app"]' }],
		shows: 'Morning Up next'
	},
	{
		name: "open what's new from the footer of the website",
		scenario: 'site-home',
		taps: [{ css: 'footer a', text: "What's new" }],
		shows: 'Version 2.1'
	},
	{
		name: 'find the email contacts from the home page feedback link',
		scenario: 'site-home',
		taps: [{ css: '[data-testid="community"] a[href="/support"]' }],
		shows: 'features@dilation.site'
	},
	{
		name: 'open an answer on the support page',
		scenario: 'site-support',
		taps: [{ css: 'summary', text: 'new phone' }],
		shows: 'turn on "Sync between your phones"'
	},
	{
		name: 'open the privacy page from the footer of the website',
		scenario: 'site-home',
		taps: [{ css: 'footer a', text: 'Privacy' }],
		shows: 'The short version'
	},

	// the schedule
	{
		name: 'choose three times a day for the current phase, and see it on Today',
		scenario: 'settings-schedule',
		taps: [
			{ css: '#current-phase [data-testid="phase-routine-open"]' },
			{ css: '#current-phase button', text: 'Three times a day' },
			{ css: '#current-phase dialog button', text: 'Done' },
			'Today'
		],
		shows: 'Afternoon'
	},

	{
		name: 'add the Soul Source set to your dilators',
		scenario: 'settings-about',
		taps: [
			{ css: '[data-testid="dilator-sets"] > summary' },
			{ css: '[data-set="soul-source"] summary' },
			{ css: 'input[aria-label="Select all of Soul Source"]' },
			{ css: '[data-set="soul-source"] button[aria-label^="Add selected"]' }
		],
		shows: 'All of Soul Source is in your list',
		gone: 'Select all'
	},
	{
		name: 'add just some of a set',
		scenario: 'settings-about',
		taps: [
			{ css: '[data-testid="dilator-sets"] > summary' },
			{ css: '[data-set="soul-source"] summary' },
			{ css: 'input[aria-label="SS 1"]' },
			{ css: '[data-set="soul-source"] button[aria-label^="Add selected"]' }
		],
		shows: 'Added 1 dilator from Soul Source.',
		gone: 'SS 1 · 29 mm'
	},
	{
		name: 'removing a set the schedule uses asks what takes the place of its dilators',
		scenario: 'settings-about-mixed',
		taps: [
			{ css: '[data-testid="dilator-sets"] > summary' },
			{ css: '[data-set="wih"] summary' },
			'Remove WIH'
		],
		shows: 'Your schedule still uses these'
	},
	{
		name: 'swap and remove a set, and the new dilators are in the schedule',
		scenario: 'settings-about-mixed',
		taps: [
			{ css: '[data-testid="dilator-sets"] > summary' },
			{ css: '[data-set="wih"] summary' },
			'Remove WIH',
			'Swap and remove WIH'
		],
		shows: 'and removed WIH.'
	},
	{
		name: 'removing the only set has nothing to swap to, and says so',
		scenario: 'settings-about',
		taps: [
			{ css: '[data-testid="dilator-sets"] > summary' },
			{ css: '[data-set="wih"] summary' },
			'Remove WIH'
		],
		shows: 'Nothing else in your list'
	},
	{
		name: 'remove a set you do not use',
		scenario: 'settings-about',
		taps: [
			{ css: '[data-testid="dilator-sets"] > summary' },
			{ css: '[data-set="b-arm"] summary' },
			{ css: 'input[aria-label="Select all of B-Arm"]' },
			{ css: '[data-set="b-arm"] button[aria-label^="Add selected"]' },
			'Remove B-Arm'
		],
		shows: 'Removed B-Arm.',
		gone: 'B-Arm set'
	},
	{
		name: 'swap the dilators for the nearest Soul Source ones, and see them on Today',
		scenario: 'settings-schedule',
		taps: [
			{ css: '[data-testid="dilator-tools"] summary' },
			'Match sizes to Soul Source',
			'Swap in',
			'Today'
		],
		shows: 'SS 1',
		gone: 'Dilator 3'
	},
	{
		name: 'add a 28 mm dilator of your own before Dilator 3, and see it on Today',
		scenario: 'settings-schedule-mixed',
		taps: [
			{ css: '[data-testid="dilator-tools"] summary' },
			{ css: '[data-testid="add-dilator-select"]', value: 'mine-28' },
			{ css: '[data-testid="add-next-to-select"]', value: 'd3' },
			{ css: 'select[aria-label="Before or after"]', value: 'before' },
			'Add to',
			'Today'
		],
		shows: 'Mine 28'
	},
	{
		name: 'add SS 4 after the biggest dilator in a phase, which nothing in between could do',
		scenario: 'settings-schedule-mixed',
		taps: [
			{ css: '[data-testid="dilator-tools"] summary' },
			{ css: '[data-testid="add-dilator-select"]', value: 'ss-4' },
			{ css: '[data-testid="add-next-to-select"]', value: 'd4' },
			'Add to'
		],
		shows: 'Added SS 4 after Dilator 4'
	},

	// days off
	{
		name: 'a day off says there is no session today, and when the next one is',
		scenario: 'today-day-off',
		taps: [{ css: '[data-testid="day-off"] a' }],
		shows: 'Custom session'
	},
	{
		name: 'choose every other day for a phase, and it says so',
		scenario: 'settings-schedule',
		taps: [
			{ css: '#current-phase [data-testid="phase-routine-open"]' },
			{ css: '#current-phase [data-testid="phase-days"] button', text: 'Every other day' }
		],
		shows: 'Starts on the first day of this phase.'
	},
	{
		name: 'choose days of the week for a phase, and add Tuesday',
		scenario: 'settings-schedule',
		taps: [
			{ css: '#current-phase [data-testid="phase-routine-open"]' },
			{ css: '#current-phase [data-testid="phase-days"] button', text: 'Chosen days' },
			{ css: '#current-phase [aria-label="Chosen days"] button', text: 'Tue' }
		],
		shows: '4 times a week (Mon, Tue, Wed, Fri)'
	},

	{
		name: 'on a new phone, ask to bring the history over, and be told when there is nothing yet',
		scenario: 'first-run',
		taps: ['Bring my history and schedule'],
		shows: "didn't find a history from another phone"
	},

	// syncing between phones (only the development server has a place to sync to so far)
	{
		name: 'turn on syncing between phones',
		scenario: 'settings-data',
		taps: ['Turn on sync with'],
		shows: 'Everything is up to date',
		gone: 'I never see it'
	},
	{
		name: 'turn syncing off again',
		scenario: 'settings-data',
		taps: ['Turn on sync with', 'Turn off'],
		shows: 'I never see it',
		gone: 'Sync now'
	},

	// sound packs
	{
		name: 'choose a sound pack you have, and the screen says which',
		scenario: 'settings-alerts',
		taps: ['Get Meow', { css: '[data-testid="sound-packs"] [role="radio"]', text: 'Meow' }],
		shows: 'A cat who would like you to switch'
	},
	{
		name: 'go back to the default sounds',
		scenario: 'settings-alerts',
		taps: [
			'Get Meow',
			{ css: '[data-testid="sound-packs"] [role="radio"]', text: 'Meow' },
			{ css: '[data-testid="sound-packs"] [role="radio"]', text: 'Default' }
		],
		shows: "Default: the app's own sounds",
		gone: 'A cat who would like you to switch'
	},

	// building your own schedule
	{
		name: 'make a phase a month longer',
		scenario: 'settings-schedule',
		taps: [{ css: '#current-phase button', text: '+ 1 month' }],
		shows: '37 days'
	},
	{
		name: 'copy a phase after itself, to change',
		scenario: 'settings-schedule',
		taps: [{ css: '#current-phase button', text: 'Copy after it' }],
		shows: 'Week 6 (copy)'
	},

	// Today
	{ name: 'skip a session', scenario: 'today-due', taps: ['Skip'], shows: 'Morning Skipped' },
	{
		name: 'dismiss the milestone',
		scenario: 'today-milestone',
		taps: ['Dismiss'],
		shows: "Today's routine",
		gone: 'One month since your surgery'
	}
];
