import { isNative } from '#lib/platform.ts';
import { NEW_SITE } from './moveRoute';

export type SaveResult = 'shared' | 'downloaded' | 'cancelled';

/** Share only the public home page, never the current screen or session. */
export async function shareApp(): Promise<'shared' | 'copied' | 'cancelled'> {
	const link = { title: 'Dilation timer', url: NEW_SITE };
	try {
		if (isNative()) {
			const { Share } = await import('@capacitor/share');
			await Share.share(link);
		} else if (navigator.share && navigator.canShare?.(link) !== false) {
			await navigator.share(link);
		} else {
			await navigator.clipboard.writeText(link.url);
			return 'copied';
		}
		return 'shared';
	} catch (e) {
		if (isCancel(e)) return 'cancelled';
		throw e;
	}
}

interface CsvPicker {
	save(options: { name: string; text: string }): Promise<{ saved: boolean }>;
}
let picker: CsvPicker | undefined;

export function canShareCsv(): boolean {
	return (
		isNative() ||
		(typeof navigator !== 'undefined' &&
			typeof navigator.share === 'function' &&
			navigator.canShare?.({ files: [new File(['a'], 'sessions.csv', { type: 'text/csv' })] }) ===
				true)
	);
}

export async function exportCsv(
	name: string,
	text: string,
	action: 'save' | 'share'
): Promise<SaveResult | 'saved'> {
	if (isNative()) {
		if (action === 'share') return saveTextFile(name, text, 'text/csv', 'Share your sessions');
		const { registerPlugin } = await import('@capacitor/core');
		picker ??= registerPlugin<CsvPicker>('SaveCsv');
		const { saved } = await picker.save({ name, text });
		return saved ? 'saved' : 'cancelled';
	}
	const file = new File([text], name, { type: 'text/csv' });
	if (action === 'save') return download(file);
	try {
		await navigator.share({ files: [file], title: name });
		return 'shared';
	} catch (e) {
		if (isCancel(e)) return 'cancelled';
		throw e;
	}
}

/**
 * Hands a text file to the user. In the phone app it opens the system share sheet (Google Drive,
 * Files, email...). In a browser it uses the share sheet where there is one and downloads otherwise.
 */
export async function saveTextFile(
	name: string,
	text: string,
	type = 'application/json',
	dialogTitle = 'Save your backup'
): Promise<SaveResult> {
	if (isNative()) {
		// The app's web view can neither share files nor download them, so go through the native
		// plugins: write the file to the cache folder, then share it from there.
		try {
			const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
				import('@capacitor/filesystem'),
				import('@capacitor/share')
			]);
			const { uri } = await Filesystem.writeFile({
				path: name,
				data: text,
				directory: Directory.Cache,
				encoding: Encoding.UTF8
			});
			await Share.share({ title: name, files: [uri], dialogTitle });
			return 'shared';
		} catch (e) {
			if (isCancel(e)) return 'cancelled';
			throw e;
		}
	}

	const file = new File([text], name, { type });
	const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
	if (nav.share && nav.canShare?.({ files: [file] })) {
		try {
			await nav.share({ files: [file], title: name });
			return 'shared';
		} catch (e) {
			if (isCancel(e)) return 'cancelled';
			// fall through to a normal download
		}
	}
	return download(file);
}

function download(file: File): 'downloaded' {
	const url = URL.createObjectURL(file);
	const a = document.createElement('a');
	a.href = url;
	a.download = file.name;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
	return 'downloaded';
}

function isCancel(e: unknown): boolean {
	if (e instanceof DOMException && e.name === 'AbortError') return true;
	return /cancel/i.test(e instanceof Error ? e.message : String(e));
}
