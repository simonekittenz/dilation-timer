import { getScenario, storageEntries } from './scenarios';
import { previewNews } from './announcements';

/** A `localStorage` that lives only in this page: nothing the app saves leaves it, and nothing else can read it. */
class MemoryStorage implements Storage {
	#items: Map<string, string>;

	constructor(entries: Record<string, string>) {
		this.#items = new Map(Object.entries(entries));
	}

	get length() {
		return this.#items.size;
	}

	key(index: number) {
		return [...this.#items.keys()][index] ?? null;
	}

	getItem(key: string) {
		return this.#items.get(key) ?? null;
	}

	setItem(key: string, value: string) {
		this.#items.set(key, String(value));
	}

	removeItem(key: string) {
		this.#items.delete(key);
	}

	clear() {
		this.#items.clear();
	}
}

/**
 * Makes the clock start at `moment` and carry on from there, for `Date.now()` and `new Date()` alike.
 * A date made before this (by the browser itself) is not an `instanceof` the new `Date`; the app
 * never checks that.
 */
function startClockAt(moment: number) {
	const RealDate = Date;
	const offset = moment - RealDate.now();
	class ShiftedDate extends RealDate {
		constructor(...args: unknown[]) {
			super(...((args.length === 0 ? [RealDate.now() + offset] : args) as [number]));
		}
		static override now() {
			return RealDate.now() + offset;
		}
	}
	globalThis.Date = ShiftedDate as DateConstructor;
}

/**
 * Opens the app as one of the saved scenarios, for looking at (`?scenario=timer-switch`): in-memory
 * storage seeded from it, and the clock at its moment. Development only; the caller checks that.
 * Returns false when there is no such scenario.
 */
export function enterScenario(id: string): boolean {
	const scenario = getScenario(id);
	if (!scenario) return false;
	previewNews(
		id.includes('announcements')
			? [
					{
						id: 'test-group',
						kind: 'announcement',
						date: '2026-12-15',
						title: 'Want to test the Android app?',
						body: "Join the group with your Play Store account. I'll post the test link there when it's ready ♡\n\nOnce you opt in on Google Play, stay enrolled for 14 days and use Dilation Timer as usual. Let me know if anything feels off!",
						prompt: true,
						urgent: id.endsWith('urgent'),
						url: 'https://groups.google.com/g/dilation-timer-testers'
					},
					{
						id: 'release',
						kind: 'release',
						date: '2026-12-12',
						title: 'One Start button on Today',
						body: 'Tap a session to choose it, then press Start.',
						prompt: false,
						urgent: false
					}
				]
			: []
	);
	const storage = new MemoryStorage(storageEntries(scenario));
	Object.defineProperty(window, 'localStorage', { value: storage, configurable: true });
	startClockAt(scenario.now);
	// "Tap anywhere to turn the alarm sound on" is the browser's autoplay rule, not part of the state being shown
	const style = document.createElement('style');
	style.textContent = '.soundhint { display: none; }';
	document.head.append(style);
	return true;
}
