import { getContext, setContext, untrack } from 'svelte';
import { dayNumber } from './dates';
import { stepsInUse } from './dilators';
import { defaultMessages } from './messages';
import { phaseForDay, phaseProgress } from './schedule';
import { buildSettings, messagesToText, type MessageText } from './settingsDraft';
import { store } from './store.svelte';
import type { Phase, Settings } from './types';

/**
 * The Settings form, shared by all the Settings pages. It lives in the Settings layout, so moving between
 * the pages keeps what is on screen, and every change is validated and stored straight away.
 */
/** How long "Saved ✓" stays on screen after a change. */
export const SAVED_SHOWN_MS = 3000;

/** The first-run questions that come before the surgery date is known. */
const ASKING_FOR_DATE: ReadonlySet<string> = new Set(['ask-program', 'ask-dilators', 'ask-date']);

export class SettingsForm {
	draft = $state<Settings>($state.snapshot(store.settings));
	messageText = $state<MessageText>(messagesToText(store.settings.messages));
	/**
	 * 'idle': nothing has been changed (so nothing is said). 'saved': a change was just saved, shown for a few
	 * seconds. 'waiting': a field is half filled in, so the change is not saved yet.
	 */
	status = $state<'idle' | 'saved' | 'waiting'>('idle');
	#first = true;
	#fade: ReturnType<typeof setTimeout> | undefined;

	inUse = $derived(stepsInUse(this.draft));
	/** Until the surgery date has been chosen, startDate is only a placeholder that must not be shown. */
	hasDate = $derived(!ASKING_FOR_DATE.has(this.draft.setup ?? 'done'));
	day = $derived(this.hasDate ? dayNumber(this.draft.startDate, store.today) : 0);
	currentPhase = $derived(phaseForDay(this.draft.phases, this.day));

	/** A phase that is behind you. */
	isPast = (phase: Phase): boolean =>
		this.hasDate && phaseProgress(this.draft.phases, phase, this.day) === 'past';
	/** The phases from now on: what a change to the whole schedule should touch, so finished days stay as they were. */
	fromNow = (phase: Phase): boolean => !this.isPast(phase);

	/** Saves every change. Call it once, while the layout is being set up. */
	autosave() {
		$effect(() => {
			const next = buildSettings($state.snapshot(this.draft), $state.snapshot(this.messageText));
			if (this.#first) {
				this.#first = false;
				return;
			}
			clearTimeout(this.#fade);
			if (!next) {
				this.status = 'waiting';
				return;
			}
			// untrack: saving reads the store's settings, which would make this effect re-trigger itself.
			untrack(() => store.updateSettings(next));
			this.status = 'saved';
			this.#fade = setTimeout(() => (this.status = 'idle'), SAVED_SHOWN_MS);
		});
	}

	/** Takes over settings that a sync brought from another phone, so what is on screen is never older than what is stored. */
	followSync() {
		let seen = store.settingsRevision;
		$effect(() => {
			const revision = store.settingsRevision;
			if (revision === seen) return;
			seen = revision;
			untrack(() => this.reload());
		});
	}

	/** Picking the first surgery date here counts as answering the Today screen's question. */
	setStartDate(value: string) {
		if (ASKING_FOR_DATE.has(this.draft.setup ?? 'done')) {
			if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
			this.draft.setup = 'confirm';
		}
		this.draft.startDate = value;
	}

	resetMessages() {
		Object.assign(this.messageText, messagesToText(defaultMessages()));
	}

	/** Takes over what the store holds now (after a backup was restored). Updates in place. */
	reload() {
		const next = $state.snapshot(store.settings) as unknown as Record<string, unknown>;
		const draft = this.draft as unknown as Record<string, unknown>;
		for (const key of Object.keys(draft)) if (!(key in next)) delete draft[key];
		Object.assign(draft, next);
		Object.assign(this.messageText, messagesToText(store.settings.messages));
	}
}

const KEY = Symbol('settings-form');

export function provideSettingsForm(): SettingsForm {
	const form = new SettingsForm();
	form.autosave();
	form.followSync();
	setContext(KEY, form);
	return form;
}

export function useSettingsForm(): SettingsForm {
	return getContext<SettingsForm>(KEY);
}
