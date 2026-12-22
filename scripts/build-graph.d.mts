type Chunk = {
	file: string;
	imports?: string[];
	dynamicImports?: string[];
	css?: string[];
	isEntry?: boolean;
};
export function componentOf(nodeFile: string): string;
export function isWebsite(source: string): boolean;
export function isFrontPage(source: string): boolean;
export function filesFor(
	manifest: Record<string, Chunk>,
	sources: Record<string, string>,
	wanted: (source: string) => boolean
): Set<string>;
export function readBuild(root: string): {
	manifest: Record<string, Chunk>;
	sources: Record<string, string>;
};
