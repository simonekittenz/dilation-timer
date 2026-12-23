export interface ReleaseItem {
	title?: string;
	text: string;
}
export interface ReleaseNotes {
	version: string;
	date: string;
	items: ReleaseItem[];
}
export function parseNotes(markdown: string): ReleaseItem[];
export function buildReleases(root: string, previous?: ReleaseNotes[]): ReleaseNotes[];
