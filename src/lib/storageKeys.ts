/** Everything the app keeps in `localStorage`, by name. */
export const STORAGE_KEYS = {
	moved: 'dilation-timer:moved-to-site',
	news: 'dilation-timer:news',
	seenNews: 'dilation-timer:seen-news',
	/** Settings, history and a session that is running. */
	store: 'dilation-timer:v1',
	/** Just the view preference, never the date or session being viewed. */
	historyView: 'dilation-timer:history-view',
	milestonesSeen: 'dilation-timer:milestones-seen',
	introsSeen: 'dilation-timer:dilator-intros-seen',
	/** Small one-time hints that have been shown. */
	hintsSeen: 'dilation-timer:hints-seen',
	/** Syncing between phones: which place, this phone's name, and what has been deleted (see syncMeta.ts). */
	sync: 'dilation-timer:sync',
	/** A copy of everything from just before the last sync changed something here. */
	beforeSync: 'dilation-timer:before-sync',
	/** The pretend shared place used while developing (see syncProviders.ts). */
	devCloud: 'dilation-timer:dev-cloud',
	/** A random number for counting installs without knowing anyone (see telemetry.ts). Removed when sharing is turned off. */
	telemetryId: 'dilation-timer:telemetry-id',
	/** Which option was picked on the start page. */
	welcome: 'dilation-timer:welcome'
} as const;
