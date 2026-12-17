/** Everything the app keeps in `localStorage`, by name. */
export const STORAGE_KEYS = {
	/** Settings, history and a session that is running. */
	store: 'dilation-timer:v1',
	milestonesSeen: 'dilation-timer:milestones-seen',
	introsSeen: 'dilation-timer:dilator-intros-seen',
	/** Small one-time hints that have been shown. */
	hintsSeen: 'dilation-timer:hints-seen',
	/** Which option was picked on the start page. */
	welcome: 'dilation-timer:welcome'
} as const;
