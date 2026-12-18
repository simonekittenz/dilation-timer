import type { SoundName } from './sounds';
import type { SoundPackId } from './types';

/**
 * The sound packs: the same four sounds in a different voice. They are sold in the iPhone app, and the files are not in
 * this repository (see native-sounds/README.md). This file only says which pack sound plays for what, so it can be
 * tested without the files.
 */
export interface SoundPack {
	id: SoundPackId;
	label: string;
	blurb: string;
}

/** Who made the sounds, shown under the packs. */
export const PACK_CREDIT = 'Hio Uwu';

export const SOUND_PACKS: readonly SoundPack[] = [
	{ id: 'cute', label: 'Cute noises', blurb: 'Little squeaks and pops' },
	{ id: 'meow', label: 'Meow', blurb: 'A cat who would like you to switch' }
];

/** The four sounds every pack has, named for when they play. */
export const PACK_SOUNDS = ['start', 't10', 'swap', 'finish'] as const;
export type PackSound = (typeof PACK_SOUNDS)[number];

/** Which pack sound plays where the app plays each of its own sounds. */
const STANDS_IN: Record<SoundName, PackSound> = {
	start: 'start',
	go: 'start',
	switched: 'start',
	chime: 't10',
	nudge: 't10',
	'ping-single': 't10',
	ping: 'swap',
	fanfare: 'finish'
};

export const packSoundFor = (name: SoundName): PackSound => STANDS_IN[name];

/** The sounds on a locked-screen notification, which can only name one file each. */
export type NotificationKind = 'switch' | 'nudge' | 'done' | 'reminder';
const FOR_NOTIFICATION: Record<NotificationKind, PackSound> = {
	switch: 'swap',
	nudge: 't10',
	done: 'finish',
	reminder: 'start'
};

/** Where a pack's file is inside the iPhone app (an iPhone notification names its sound file this way). */
export const packFile = (pack: SoundPackId, sound: PackSound): string =>
	`public/packs/${pack}/${sound}.caf`;

export const packFileForNotification = (pack: SoundPackId, kind: NotificationKind): string =>
	packFile(pack, FOR_NOTIFICATION[kind]);

/** A saved pack id, or nothing for anything that is not one of ours. */
export function cleanSoundPack(raw: unknown): SoundPackId | undefined {
	return SOUND_PACKS.find((p) => p.id === raw)?.id;
}
