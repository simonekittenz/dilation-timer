import { backupFileName, createBackup } from './backup';
import { saveTextFile } from './files';
import { idleSave, planMove } from './movePlan';
import { isLegacy, NEW_SITE, OLD_SITE } from './moveRoute';
import { STORAGE_KEYS } from './storageKeys';

type Source = {
	stage: 'source';
	count: number;
	migrated: boolean;
	error?: string;
	waiting: boolean;
};
export type MoveView =
	| Source
	| { stage: 'waiting' }
	| { stage: 'conflict'; added: number; existing: number }
	| { stage: 'success'; added: number }
	| { stage: 'error'; message: string; canDownload: boolean };
type Show = (view: MoveView) => void;
const fallback = 'Couldn’t connect both tabs. Try again or use a backup from the old site.';
const key = STORAGE_KEYS.store;
const noop = () => {};

/** One peer per attempt. An origin alone is not enough: only reply to the window we opened, or its opener. */
function listen(
	peer: Window,
	origin: string,
	receive: (data: unknown) => void,
	expired: () => void
) {
	const message = (event: MessageEvent) => {
		if (event.origin === origin && event.source === peer) receive(event.data);
	};
	const timer = setTimeout(() => {
		stop();
		expired();
	}, 30_000);
	function stop() {
		clearTimeout(timer);
		window.removeEventListener('message', message);
	}
	window.addEventListener('message', message);
	return stop;
}

function sender(show: Show, preview: boolean) {
	let stop = noop;
	let backup = '';
	let original: string | null = null;
	let source: Source;
	function load() {
		try {
			original = localStorage.getItem(key);
			if (original === null) throw new Error();
			const saved = idleSave(original);
			backup = JSON.stringify(createBackup(saved.settings, saved.log));
			source = {
				stage: 'source',
				count: saved.log.filter((e) => !e.skipped).length,
				migrated: localStorage.getItem(STORAGE_KEYS.moved) === 'yes',
				waiting: false
			};
			show(source);
			return true;
		} catch {
			show({
				stage: 'error',
				canDownload: !!original,
				message:
					'Couldn’t read your history here. Check that you’re using the same browser and that your session has finished.'
			});
			return false;
		}
	}
	load();
	function fail() {
		stop();
		show({ ...source, error: fallback });
	}
	function send() {
		stop();
		if (!load()) return;
		const peer = preview ? null : window.open(`${NEW_SITE}/move`, '_blank');
		if (!peer) return fail();
		show({ ...source, waiting: true });
		let sent = false;
		stop = listen(
			peer,
			NEW_SITE,
			(data) => {
				if (data === 'move:ready' && !sent) {
					sent = true;
					peer.postMessage({ backup }, NEW_SITE);
				} else if (data === 'move:saved' && sent) {
					stop();
					try {
						localStorage.setItem(STORAGE_KEYS.moved, 'yes');
					} catch {
						/* The original stays available. */
					}
					show({ ...source, migrated: true });
				} else if (data === 'move:failed') fail();
			},
			fail
		);
	}
	return {
		send,
		download: async () => {
			stop();
			const ready = load();
			try {
				if (ready) await saveTextFile(backupFileName(), backup);
				else if (original) await saveTextFile('dilation-timer-recovery.json', original);
			} catch {
				show({
					stage: 'error',
					canDownload: true,
					message: 'Couldn’t save the file. Try again in this browser.'
				});
			}
		},
		accept: noop,
		destroy: () => stop()
	};
}

function receiver(show: Show) {
	const peer: Window | null = window.opener;
	let plan: ReturnType<typeof planMove> | undefined;
	let stop = noop;
	const fail = (message: string) => {
		stop();
		peer?.postMessage('move:failed', OLD_SITE);
		show({ stage: 'error', message, canDownload: false });
	};
	function accept() {
		if (!plan) return;
		try {
			plan.commit();
			show({ stage: 'success', added: plan.added });
			peer?.postMessage('move:saved', OLD_SITE);
		} catch (error) {
			fail(
				error instanceof Error && error.name === 'Error'
					? error.message
					: 'Couldn’t save the copy. Check your browser storage and try again.'
			);
		}
		plan = undefined;
	}
	function receive(data: unknown) {
		if (!data || typeof data !== 'object' || !('backup' in data) || typeof data.backup !== 'string')
			return;
		stop();
		try {
			plan = planMove(data.backup, localStorage);
			if (plan.conflict) show({ stage: 'conflict', existing: plan.existing, added: plan.added });
			else accept();
		} catch (error) {
			fail(
				error instanceof Error && error.name === 'Error'
					? error.message
					: 'Couldn’t read this backup. Your original is still on the old site.'
			);
		}
	}
	if (peer && location.origin === NEW_SITE && window.top === window) {
		show({ stage: 'waiting' });
		stop = listen(peer, OLD_SITE, receive, () => fail(fallback));
		peer.postMessage('move:ready', OLD_SITE);
	} else show({ stage: 'error', message: fallback, canDownload: false });
	return { accept, send: noop, download: noop, destroy: () => stop() };
}

export function startMove(show: Show) {
	const preview =
		import.meta.env.DEV && new URLSearchParams(location.search).get('scenario') === 'site-move';
	return preview || (isLegacy() && window.top === window) ? sender(show, preview) : receiver(show);
}
