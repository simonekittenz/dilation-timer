import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SOUND_NAMES } from './sounds';

// The iOS and Android code can't be compiled on every machine (it needs Xcode / Android Studio),
// so these tests check that all the places that must agree about names and paths still agree.
const root = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

const swift = read('ios/App/App/AudioDuckingPlugin.swift');
const java = read(
	'android/app/src/main/java/com/simonekittenz/dilationtimer/AudioDuckingPlugin.java'
);
const js = read('src/lib/nativeAudio.ts');

const METHODS = ['play', 'loop', 'stop'];

describe('native audio plugin wiring', () => {
	it('JavaScript, Swift and Java agree on the plugin name', () => {
		expect(js).toContain("registerPlugin<AudioDuckingPlugin>('AudioDucking')");
		expect(swift).toContain('public let jsName = "AudioDucking"');
		expect(java).toContain('@CapacitorPlugin(name = "AudioDucking")');
	});

	it('every method the JavaScript calls exists on both platforms', () => {
		for (const m of METHODS) {
			expect(js, `JS calls ${m}`).toMatch(new RegExp(`p\\.${m}\\(`));
			expect(swift, `Swift lists ${m}`).toContain(`CAPPluginMethod(name: "${m}"`);
			expect(swift, `Swift implements ${m}`).toContain(`@objc func ${m}(_ call: CAPPluginCall)`);
			expect(java, `Java implements ${m}`).toMatch(
				new RegExp(`@PluginMethod\\s+public void ${m}\\(PluginCall call\\)`)
			);
		}
	});

	it('both platforms read the sound files from where the web build puts them', () => {
		expect(swift).toContain('subdirectory: "public/sounds"');
		expect(swift).toContain('withExtension: "wav"');
		expect(java).toContain('"public/sounds/" + sound + ".wav"');
	});

	it('both platforms only accept simple sound names, and all our names qualify', () => {
		expect(swift).toContain('"^[a-z0-9-]+$"');
		expect(java).toContain('"^[a-z0-9-]+$"');
		for (const name of SOUND_NAMES) expect(name).toMatch(/^[a-z0-9-]+$/);
	});

	it('both platforms duck other audio and hand it back', () => {
		expect(swift).toContain('.duckOthers');
		expect(swift).toContain('.notifyOthersOnDeactivation');
		expect(java).toContain('AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK');
		expect(java).toContain('abandonAudioFocus');
	});
});

describe('the plugin is registered in the app shells', () => {
	it('iOS: the view controller registers it and the app uses that view controller', () => {
		expect(read('ios/App/App/MyViewController.swift')).toContain(
			'registerPluginInstance(AudioDuckingPlugin())'
		);
		// Capacitor 9 starts the app from SwiftUI: the App struct shows CapacitorView, which makes the
		// view controller. A plain CAPBridgeViewController there would silently lose our plugins.
		expect(read('ios/App/App/CapacitorView.swift')).toContain('MyViewController()');
		expect(read('ios/App/App/CapacitorView.swift')).not.toContain('CAPBridgeViewController()');
		expect(read('ios/App/App/App.swift')).toContain('CapacitorView()');
		expect(existsSync(new URL('ios/App/App/Base.lproj/Main.storyboard', root))).toBe(false);
	});

	it('iOS: the Xcode project compiles the native plugins', () => {
		const project = read('ios/App/App.xcodeproj/project.pbxproj');
		for (const file of [
			'MyViewController.swift',
			'AudioDuckingPlugin.swift',
			'PurchasesPlugin.swift',
			'ICloudSyncPlugin.swift',
			'GoogleAuthPlugin.swift',
			'DeviceMetricsPlugin.swift'
		]) {
			const lines = project.split('\n').filter((l) => l.includes(file));
			// file reference, build file, group listing, and the compile step
			expect(lines, file).toHaveLength(4);
			expect(lines.some((l) => l.includes('PBXFileReference'))).toBe(true);
			expect(lines.some((l) => l.includes('PBXBuildFile'))).toBe(true);
			expect(lines.some((l) => l.includes('in Sources */,'))).toBe(true);
		}
	});

	it('Android: MainActivity registers it before the bridge starts', () => {
		const activity = read(
			'android/app/src/main/java/com/simonekittenz/dilationtimer/MainActivity.java'
		);
		const register = activity.indexOf('registerPlugin(AudioDuckingPlugin.class)');
		expect(register).toBeGreaterThan(-1);
		expect(register).toBeLessThan(activity.indexOf('super.onCreate'));
	});
});

describe('device details for counts', () => {
	it('registers the same read-only bridge on both phones', () => {
		const android = 'android/app/src/main/java/com/simonekittenz/dilationtimer/';
		const ios = read('ios/App/App/DeviceMetricsPlugin.swift');
		const androidPlugin = read(`${android}DeviceMetricsPlugin.java`);
		expect(read('src/lib/deviceMetrics.ts')).toContain(
			"registerPlugin<DeviceMetricsPlugin>('DeviceMetrics')"
		);
		expect(read('ios/App/App/MyViewController.swift')).toContain(
			'registerPluginInstance(DeviceMetricsPlugin())'
		);
		expect(read(`${android}MainActivity.java`)).toContain(
			'registerPlugin(DeviceMetricsPlugin.class)'
		);
		expect(ios).toContain('CAPPluginMethod(name: "info"');
		expect(androidPlugin).toMatch(/@PluginMethod\s+public void info\(PluginCall call\)/);
		for (const key of ['manufacturer', 'brand', 'model', 'systemVersion', 'version', 'build']) {
			expect(ios).toContain(`"${key}"`);
			expect(androidPlugin).toContain(`"${key}"`);
		}
	});
});

describe('app identity', () => {
	it('the same app id is used by Capacitor, iOS and Android', () => {
		const id = /appId: '([^']+)'/.exec(read('capacitor.config.ts'))![1];
		expect(read('ios/App/App.xcodeproj/project.pbxproj')).toContain(
			`PRODUCT_BUNDLE_IDENTIFIER = ${id};`
		);
		expect(read('android/app/build.gradle')).toContain(`applicationId "${id}"`);
		expect(read('android/app/build.gradle')).toContain(`namespace = "${id}"`);
	});

	it('the native apps load the native web build and ship the pink icon', () => {
		expect(read('capacitor.config.ts')).toContain("webDir: 'build'");
		expect(
			existsSync(new URL('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', root))
		).toBe(true);
		expect(
			existsSync(new URL('android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png', root))
		).toBe(true);
	});
});

describe('the purchases plugin (sound packs)', () => {
	const purchasesSwift = read('ios/App/App/PurchasesPlugin.swift');
	const purchasesJs = read('src/lib/purchases.ts');
	const offers = read('src/lib/packOffers.ts');

	it('JavaScript and Swift agree on the plugin name, and the view controller registers it', () => {
		expect(purchasesJs).toContain("registerPlugin<PurchasesPlugin>('Purchases')");
		expect(purchasesSwift).toContain('public let jsName = "Purchases"');
		expect(read('ios/App/App/MyViewController.swift')).toContain(
			'registerPluginInstance(PurchasesPlugin())'
		);
	});

	it('every method the JavaScript calls exists in Swift', () => {
		for (const m of ['products', 'owned', 'buy', 'restore']) {
			expect(purchasesJs, `JS calls ${m}`).toMatch(new RegExp(`p\\.${m}\\(`));
			expect(purchasesSwift, `Swift lists ${m}`).toContain(`CAPPluginMethod(name: "${m}"`);
			expect(purchasesSwift, `Swift implements ${m}`).toContain(
				`@objc func ${m}(_ call: CAPPluginCall)`
			);
		}
	});

	it('the product ids are the ones made in App Store Connect', () => {
		for (const id of ['pack.cute', 'pack.meow', 'pack.both'])
			expect(offers).toContain(`com.simonekittenz.dilationtimer.${id}`);
	});

	it('only the iPhone app has it: Android has no purchases', () => {
		expect(
			existsSync(
				new URL(
					'android/app/src/main/java/com/simonekittenz/dilationtimer/PurchasesPlugin.java',
					root
				)
			)
		).toBe(false);
	});
});

describe('the iCloud sync plugin', () => {
	const icloudSwift = read('ios/App/App/ICloudSyncPlugin.swift');
	const icloudJs = read('src/lib/icloud.ts');

	it('JavaScript and Swift agree on the plugin name, and the view controller registers it', () => {
		expect(icloudJs).toContain("registerPlugin<ICloudPlugin>('ICloudSync')");
		expect(icloudSwift).toContain('public let jsName = "ICloudSync"');
		expect(read('ios/App/App/MyViewController.swift')).toContain(
			'registerPluginInstance(ICloudSyncPlugin())'
		);
	});

	it('every method the JavaScript calls exists in Swift', () => {
		for (const m of ['problem', 'list', 'write', 'listRecords', 'writeRecord']) {
			expect(icloudJs, `JS calls ${m}`).toMatch(new RegExp(`plugin\\.${m}\\(`));
			expect(icloudSwift, `Swift lists ${m}`).toContain(`CAPPluginMethod(name: "${m}"`);
			expect(icloudSwift, `Swift implements ${m}`).toContain(
				`@objc func ${m}(_ call: CAPPluginCall)`
			);
		}
	});

	it('follows the rules for iCloud documents: coordinated reads and writes, a metadata query, conflicts settled', () => {
		for (const needed of [
			'NSFileCoordinator()',
			'coordinate(readingItemAt',
			'coordinate(writingItemAt',
			'NSMetadataQuery()',
			'startDownloadingUbiquitousItem',
			'unresolvedConflictVersionsOfItem',
			'removeOtherVersionsOfItem'
		]) {
			expect(icloudSwift, needed).toContain(needed);
		}
	});

	it('the app has the iCloud entitlements for the container the code uses, and the project points at them', () => {
		const entitlements = read('ios/App/App/App.entitlements');
		for (const key of [
			'com.apple.developer.icloud-container-identifiers',
			'com.apple.developer.icloud-services',
			'com.apple.developer.ubiquity-container-identifiers'
		]) {
			expect(entitlements, key).toContain(key);
		}
		expect(entitlements).toContain('iCloud.com.simonekittenz.dilationtimer');
		expect(entitlements).toContain('<string>CloudDocuments</string>');
		expect(entitlements).toContain('<string>CloudKit</string>');
		const project = read('ios/App/App.xcodeproj/project.pbxproj');
		expect(project.match(/CODE_SIGN_ENTITLEMENTS = App\/App\.entitlements;/g)).toHaveLength(2);
	});

	it('only the iPhone has it: Android has no iCloud', () => {
		expect(
			existsSync(
				new URL(
					'android/app/src/main/java/com/simonekittenz/dilationtimer/ICloudSyncPlugin.java',
					root
				)
			)
		).toBe(false);
	});
});

describe('the Google sign-in plugin (Android)', () => {
	const javaFile = read(
		'android/app/src/main/java/com/simonekittenz/dilationtimer/GoogleAuthPlugin.java'
	);
	const jsFile = read('src/lib/googleNative.ts');

	it('JavaScript and Java agree on the plugin name and the method, and the activity registers it', () => {
		expect(jsFile).toContain("registerPlugin<GoogleAuthPlugin>('GoogleAuth')");
		expect(javaFile).toContain('@CapacitorPlugin(name = "GoogleAuth"');
		expect(jsFile).toMatch(/plugin\.token\(/);
		expect(javaFile).toMatch(/public void token\(PluginCall call\)/);
		expect(
			read('android/app/src/main/java/com/simonekittenz/dilationtimer/MainActivity.java')
		).toContain('registerPlugin(GoogleAuthPlugin.class)');
	});

	it('JavaScript understands every error code the plugin gives', () => {
		for (const code of ['NEEDS_SIGN_IN', 'NO_PLAY_SERVICES', 'CANCELLED']) {
			expect(javaFile, code).toContain(`"${code}"`);
			expect(jsFile, code).toContain(`'${code}'`);
		}
	});

	it('asks only for the app’s own folder in Drive, never the rest of it', () => {
		expect(javaFile).toContain('https://www.googleapis.com/auth/drive.appdata');
		expect(javaFile).not.toMatch(/auth\/drive[^.]/);
		expect(read('src/lib/drive.ts')).toContain("'https://www.googleapis.com/auth/drive.appdata'");
	});

	it('shows Google’s screen only when the person asked for it', () => {
		expect(javaFile).toMatch(/!interactive[\s\S]*NEEDS_SIGN_IN/);
	});

	it('uses Play services on Android and a system session for the same scope on iPhone', () => {
		expect(read('android/app/build.gradle')).toContain('com.google.android.gms:play-services-auth');
		const googleSwift = read('ios/App/App/GoogleAuthPlugin.swift');
		expect(googleSwift).toContain('ASWebAuthenticationSession');
		expect(googleSwift).toContain('https://www.googleapis.com/auth/drive.appdata');
		expect(read('ios/App/App/MyViewController.swift')).toContain(
			'registerPluginInstance(GoogleAuthPlugin())'
		);
	});
});
