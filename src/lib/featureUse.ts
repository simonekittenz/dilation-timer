import type { Settings } from './types';

type Choice = 'on' | 'off';

/** The few settings that say which optional features someone uses. Only on or off ever leaves the phone, never what was chosen. */
export type FeatureSettings = Pick<
	Settings,
	| 'checkin'
	| 'reminders'
	| 'smartTimer'
	| 'swapCountdown'
	| 'showSwapTimer'
	| 'keepGoingOnLast'
	| 'startScreen'
	| 'celebrations'
	| 'streak'
	| 'lockScreenTimer'
	| 'ringLikeAlarm'
	| 'soundPack'
	| 'swapOverrides'
>;

const choice = (on: boolean): Choice => (on ? 'on' : 'off');

/** Whether the saved sync details (see syncMeta.ts) name a place. Anything unreadable counts as off. */
export function isSyncing(raw: string | null): boolean {
	try {
		const meta: unknown = JSON.parse(raw ?? 'null');
		return typeof meta === 'object' && meta !== null && 'provider' in meta && !!meta.provider;
	} catch {
		return false;
	}
}

/**
 * `Feature.<name>` is `on` or `off`, for TelemetryDeck to count people who use each optional feature. Settings the app
 * only has on one platform are left out of the other.
 */
export function featuresInUse(
	settings: FeatureSettings,
	where: { platform: 'ios' | 'android'; syncing: boolean }
): Record<string, Choice> {
	const flags: Record<string, Choice> = {
		'Feature.checkin': choice(settings.checkin?.on === true),
		'Feature.reminders': choice(settings.reminders?.enabled === true),
		'Feature.sync': choice(where.syncing),
		'Feature.smartTimer': choice(settings.smartTimer !== false),
		'Feature.swapCountdown': choice(settings.swapCountdown !== false),
		'Feature.swapClock': choice(settings.showSwapTimer !== false),
		'Feature.keepGoingOnLast': choice(settings.keepGoingOnLast === true),
		'Feature.startScreen': choice(settings.startScreen !== false),
		'Feature.celebrations': choice(settings.celebrations !== false),
		'Feature.streak': choice(settings.streak !== false),
		'Feature.ownSwapTimes': choice(Object.keys(settings.swapOverrides ?? {}).length > 0)
	};
	if (where.platform === 'android') {
		flags['Feature.lockScreenTimer'] = choice(settings.lockScreenTimer !== false);
		flags['Feature.ringLikeAlarm'] = choice(settings.ringLikeAlarm !== false);
	} else {
		flags['Feature.soundPack'] = choice(settings.soundPack !== undefined);
	}
	return flags;
}
