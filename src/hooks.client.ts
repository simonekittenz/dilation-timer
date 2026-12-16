/**
 * `?scenario=<id>` opens the app in one of the named states from `scenarios.ts`, for looking at. It
 * only exists in development: the check below is removed from the real builds along with the import.
 */
export async function init(): Promise<void> {
	if (!import.meta.env.DEV) return;
	const id = new URLSearchParams(location.search).get('scenario');
	if (!id) return;
	const { enterScenario } = await import('#lib/scenarioMode.ts');
	if (!enterScenario(id)) console.warn(`There is no scenario called "${id}".`);
}
