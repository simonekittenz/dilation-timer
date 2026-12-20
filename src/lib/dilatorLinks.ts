import type { Dilator, LogEntry } from './types';

type Step = LogEntry['steps'][number];

/**
 * Ties each step in the history to its dilator by the dilator's id, not by its name, so renaming a dilator (Dilator 0 to
 * Dilator #0) does not make the history think it was another one: every step is written with the dilator's current name.
 * A step from before ids were kept is linked by its name when exactly one dilator has that name, and left as it was when
 * none does (it was renamed in the past, or removed) or when two do (it cannot be told which).
 */
function aligned(
	step: Step,
	byId: Map<string, Dilator>,
	byName: Map<string, Dilator | null>
): Step {
	const dilator = step.dilatorId ? byId.get(step.dilatorId) : byName.get(step.label);
	if (!dilator || (step.dilatorId === dilator.id && step.label === dilator.name)) return step;
	return { ...step, dilatorId: dilator.id, label: dilator.name };
}

/** The same history with every step it can tie to a dilator tied, and the very same list when there is nothing to change. */
export function alignLog(log: LogEntry[], dilators: readonly Dilator[]): LogEntry[] {
	const byId = new Map(dilators.map((d) => [d.id, d]));
	const byName = new Map<string, Dilator | null>();
	for (const d of dilators) byName.set(d.name, byName.has(d.name) ? null : d);
	let changed = false;
	const next = log.map((entry) => {
		if (!Array.isArray(entry.steps)) return entry;
		const steps = entry.steps.map((step) => aligned(step, byId, byName));
		if (steps.every((step, i) => step === entry.steps[i])) return entry;
		changed = true;
		return { ...entry, steps };
	});
	return changed ? next : log;
}

/**
 * Things kept by a dilator's name (the swap times set by hand) follow the dilator when it is renamed: what was kept under the old
 * name moves to the new one, unless something is kept under the new name already. The very same object when nothing moved.
 */
export function renamedKeys<T>(
	kept: Record<string, T> | undefined,
	before: readonly Dilator[],
	after: readonly Dilator[]
): Record<string, T> | undefined {
	if (!kept) return kept;
	let next = kept;
	for (const now of after) {
		const was = before.find((d) => d.id === now.id)?.name;
		if (was === undefined || was === now.name || !(was in next) || now.name in next) continue;
		const { [was]: value, ...rest } = next;
		next = { ...rest, [now.name]: value as T };
	}
	return next;
}
