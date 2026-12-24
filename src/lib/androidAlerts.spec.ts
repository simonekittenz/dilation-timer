import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALARM_CHANNELS } from './notifications';

const root = new URL('../../', import.meta.url).pathname;
const read = (p: string) => readFileSync(root + p, 'utf8');
const java = (name: string) =>
	read(`android/app/src/main/java/com/simonekittenz/dilationtimer/${name}.java`);

describe('the Android alerts that ring like an alarm', () => {
	it('makes the alarm channels natively, with the alarm usage and the same ids as the web side', () => {
		const channels = java('AlarmChannels');
		for (const id of Object.values(ALARM_CHANNELS)) expect(channels).toContain(`"${id}"`);
		expect(channels).toContain('AudioAttributes.USAGE_ALARM');
		for (const sound of ['bg_ping', 'bg_nudge', 'bg_done'])
			expect(channels).toContain(`"${sound}"`);
		// made before the page starts, so the web side finds them there
		expect(java('MainActivity')).toContain('AlarmChannels.create(this)');
	});

	it('has the alert sounds the channels name', () => {
		for (const sound of ['bg_ping', 'bg_nudge', 'bg_done'])
			expect(existsSync(`${root}android/app/src/main/res/raw/${sound}.wav`)).toBe(true);
	});
});

describe('the alerts that Android 16 lets keep the alarm sound', () => {
	it("are posted by our own receiver with the category alarm, scheduled by the phone's alarm clock", () => {
		const receiver = java('AlertReceiver');
		expect(receiver).toContain('NotificationCompat.CATEGORY_ALARM');
		expect(java('AlarmAlertsPlugin')).toContain('setExactAndAllowWhileIdle');
		expect(java('AlarmAlertsPlugin')).toContain('@CapacitorPlugin(name = "AlarmAlerts")');
		expect(java('MainActivity')).toContain('registerPlugin(AlarmAlertsPlugin.class)');
		expect(read('android/app/src/main/AndroidManifest.xml')).toMatch(
			/<receiver android:name="\.AlertReceiver"[^>]*exported="false"/
		);
	});
});

describe('the Android Live Update', () => {
	const plugin = java('SessionNoticePlugin');

	it('shows your bunny or kitty, with the face for the moment', () => {
		for (const friend of ['bunny', 'kitty'])
			for (const face of ['happy', 'alert', 'done'])
				expect(
					existsSync(`${root}android/app/src/main/res/drawable-nodpi/mascot_${friend}_${face}.png`)
				).toBe(true);
		expect(plugin).toContain('setLargeIcon(friend)');
	});

	it('still asks to be a Live Update, which is also what puts it in the Samsung Now Bar', () => {
		expect(plugin).toContain('android.requestPromotedOngoing');
		expect(read('android/app/src/main/AndroidManifest.xml')).toContain(
			'POST_PROMOTED_NOTIFICATIONS'
		);
	});

	it("swaps in the words for after the countdown when it ends, by the phone's alarm clock", () => {
		expect(plugin).toContain('setExactAndAllowWhileIdle');
		expect(plugin).toContain('NoticeAfterReceiver.class');
		expect(read('android/app/src/main/AndroidManifest.xml')).toMatch(
			/<receiver android:name="\.NoticeAfterReceiver"[^>]*exported="false"/
		);
		const receiver = java('NoticeAfterReceiver');
		// the clock then counts up how long it has been, except for "all done"
		expect(receiver).toContain('"done".equals(mood) ? "none" : "up"');
		// coming back to the app takes the swap down with the notice
		expect(plugin.slice(plugin.indexOf('public void hide'))).toContain('cancelAfter(getContext())');
	});
});

describe('the small happy sounds in the apps', () => {
	it('are played by their own cue call on both platforms, without lowering other audio', () => {
		const android = java('AudioDuckingPlugin');
		const cue = android.slice(
			android.indexOf('private void playCue'),
			android.indexOf('private void cancelLoop')
		);
		expect(android).toContain('public void cue(PluginCall call)');
		// the media volume, like the app's other sounds: the system sounds volume is often off, and the vibrate switch mutes it
		expect(cue).toContain('USAGE_GAME');
		expect(cue).not.toContain('USAGE_ASSISTANCE_SONIFICATION');
		expect(cue).not.toContain('requestFocus');
		const ios = read('ios/App/App/AudioDuckingPlugin.swift');
		expect(ios).toContain('CAPPluginMethod(name: "cue", returnType: CAPPluginReturnPromise)');
		const swift = ios.slice(ios.indexOf('@objc func cue'), ios.indexOf('private func cancelLoop'));
		expect(swift).toContain('setCategory(.playback, mode: .default, options: [.mixWithOthers])');
		expect(swift).not.toContain('duckOthers');
	});

	it('are bundled in both apps (the sound files the web build ships)', () => {
		for (const name of ['start', 'go', 'switched'])
			expect(existsSync(`${root}static/sounds/${name}.wav`)).toBe(true);
	});
});
