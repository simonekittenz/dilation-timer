// Makes the sound packs for the iPhone app from the original sound files:
//   npm run packs:make
// soundpacks/<Pack> - <Sound>.m4a  (what the sound designer sent, any format afconvert can read)
//   becomes native-sounds/<pack>/<sound>.caf  (what the app plays; see docs/native-apps.md)
//
// Each sound is also made loud enough. Natural recordings are much quieter than the app's own synthesized alarms
// (about -7 dB loudness, against -15 to -27 dB for the first set of recordings) and have loud peaks over a quiet body, so
// simply turning them up would clip. So: a light compressor evens the sound out, a gain brings it to a target loudness, and a
// soft limiter keeps the peaks under -1 dBFS. The numbers it reached are printed, to see what it did.
//
// Needs macOS (afconvert). The folders are not in git (they are the paid sounds, see AGENTS.md).
import { spawnSync } from 'node:child_process';
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const from = join(root, 'soundpacks');
const to = join(root, 'native-sounds');

/** How the files are named when they arrive ("Meow - Swap Time.m4a"), and what they are called in the app. */
const PACK_NAMES = { 'cute noises': 'cute', meow: 'meow' };
const SOUND_NAMES = { start: 'start', 't-10': 't10', 'swap time': 'swap', finish: 'finish' };

/**
 * How loud each sound should be (dBFS, over the parts that are not silent). The app's own alarms are at about -7 and its
 * small happy sounds at about -13; a natural sound cannot go that high without squashing, so the alarms aim a little lower.
 */
const TARGET_DB = { start: -14, t10: -10, swap: -10, finish: -10 };
const CEILING_DB = -1;
const SILENCE_DB = -45;

const db = (v) => (v > 0 ? 20 * Math.log10(v) : -99);
const lin = (d) => 10 ** (d / 20);

function afconvert(args) {
	const r = spawnSync('afconvert', args, { encoding: 'utf8' });
	if (r.status !== 0) {
		console.error(`afconvert ${args.join(' ')} failed: ${r.stderr || r.error?.message}`);
		process.exit(1);
	}
}

/** Mono 32-bit float samples and the sample rate of a WAV file. */
function readWav(path) {
	const b = readFileSync(path);
	let at = 12;
	let rate = 48000;
	while (at + 8 <= b.length) {
		const id = b.toString('ascii', at, at + 4);
		const size = b.readUInt32LE(at + 4);
		if (id === 'fmt ') rate = b.readUInt32LE(at + 12);
		if (id === 'data') {
			const n = Math.floor(size / 4);
			const out = new Float32Array(n);
			for (let i = 0; i < n; i++) out[i] = b.readFloatLE(at + 8 + i * 4);
			return { samples: out, rate };
		}
		at += 8 + size + (size % 2);
	}
	throw new Error(`no audio in ${path}`);
}

function writeWav(path, samples, rate) {
	const data = Buffer.alloc(samples.length * 4);
	samples.forEach((v, i) => data.writeFloatLE(v, i * 4));
	const head = Buffer.alloc(44);
	head.write('RIFF', 0);
	head.writeUInt32LE(36 + data.length, 4);
	head.write('WAVEfmt ', 8);
	head.writeUInt32LE(16, 16);
	head.writeUInt16LE(3, 20); // 32-bit float
	head.writeUInt16LE(1, 22); // mono
	head.writeUInt32LE(rate, 24);
	head.writeUInt32LE(rate * 4, 28);
	head.writeUInt16LE(4, 32);
	head.writeUInt16LE(32, 34);
	head.write('data', 36);
	head.writeUInt32LE(data.length, 40);
	writeFileSync(path, Buffer.concat([head, data]));
}

/** Loudness over the parts that are not silent (RMS of 50 ms windows above -45 dBFS), and the highest peak. */
function measure(x, rate) {
	const win = Math.round(rate * 0.05);
	let sum = 0;
	let count = 0;
	let peak = 0;
	for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
	for (let i = 0; i + win <= x.length; i += win) {
		let e = 0;
		for (let k = i; k < i + win; k++) e += x[k] * x[k];
		const rms = Math.sqrt(e / win);
		if (db(rms) > SILENCE_DB) {
			sum += rms * rms;
			count++;
		}
	}
	return { rms: db(count ? Math.sqrt(sum / count) : 0), peak: db(peak) };
}

/** A light compressor: what is above the threshold is turned down by `ratio`, quickly. Evens out loud peaks over a quiet body. */
function compress(x, rate, { thresholdDb = -30, ratio = 3, attackMs = 2, releaseMs = 120 } = {}) {
	const attack = Math.exp(-1 / ((rate * attackMs) / 1000));
	const release = Math.exp(-1 / ((rate * releaseMs) / 1000));
	const out = new Float32Array(x.length);
	let env = 0;
	for (let i = 0; i < x.length; i++) {
		const v = Math.abs(x[i]);
		env = v > env ? attack * env + (1 - attack) * v : release * env + (1 - release) * v;
		const over = db(env) - thresholdDb;
		out[i] = x[i] * lin(over > 0 ? -over * (1 - 1 / ratio) : 0);
	}
	return out;
}

/** Keeps every peak under the ceiling by bending the loud ones smoothly, so a rare peak is rounded and does not crackle. */
function limit(x) {
	const ceiling = lin(CEILING_DB);
	const knee = ceiling * 0.78;
	return x.map((v) => {
		const a = Math.abs(v);
		if (a <= knee) return v;
		return Math.sign(v) * (knee + (ceiling - knee) * Math.tanh((a - knee) / (ceiling - knee)));
	});
}

/** The gain that brings the sound to its target loudness, as long as no more than 2% of it has to be bent by the limiter. */
function level(x, rate, targetDb) {
	const knee = lin(CEILING_DB) * 0.78;
	let best = { gain: 0, y: limit(x) };
	for (let g = 0; g <= 36; g += 0.5) {
		const scaled = x.map((v) => v * lin(g));
		const bent = scaled.reduce((n, v) => n + (Math.abs(v) > knee ? 1 : 0), 0) / x.length;
		if (bent > 0.02) break;
		best = { gain: g, y: limit(scaled) };
		if (measure(best.y, rate).rms >= targetDb) break;
	}
	return best;
}

if (!existsSync(from)) {
	console.error(
		'There is no soundpacks/ folder with the original sounds (see docs/native-apps.md).'
	);
	process.exit(1);
}
const work = mkdtempSync(join(tmpdir(), 'packs-'));
const files = readdirSync(from).filter((f) => f.toLowerCase().endsWith('.m4a'));
const done = [];
for (const file of files) {
	const [rawPack, rawSound] = file.replace(/\.m4a$/i, '').split(' - ');
	const pack = PACK_NAMES[(rawPack ?? '').trim().toLowerCase()];
	const sound = SOUND_NAMES[(rawSound ?? '').trim().toLowerCase()];
	if (!pack || !sound) {
		console.warn(
			`Skipped "${file}": expected "<Cute noises or Meow> - <Start, T-10, Swap time or Finish>.m4a"`
		);
		continue;
	}
	const raw = join(work, `${pack}-${sound}-raw.wav`);
	afconvert(['-f', 'WAVE', '-d', 'LEF32@48000', '-c', '1', join(from, file), raw]);
	const { samples, rate } = readWav(raw);
	const before = measure(samples, rate);
	const { gain, y } = level(compress(samples, rate), rate, TARGET_DB[sound]);
	const after = measure(y, rate);
	const leveled = join(work, `${pack}-${sound}.wav`);
	writeWav(leveled, y, rate);
	mkdirSync(join(to, pack), { recursive: true });
	afconvert(['-f', 'caff', '-d', 'ima4', leveled, join(to, pack, `${sound}.caf`)]);
	done.push({ name: `${pack}/${sound}`, before, after, gain });
}
rmSync(work, { recursive: true, force: true });

console.log('pack/sound     loudness (dB)          peak (dB)            gain');
for (const d of done.sort((a, b) => a.name.localeCompare(b.name))) {
	const f = (v) => v.toFixed(1).padStart(6);
	console.log(
		`${d.name.padEnd(14)} ${f(d.before.rms)} -> ${f(d.after.rms)}   ${f(d.before.peak)} -> ${f(d.after.peak)}   +${d.gain.toFixed(1)}`
	);
}
console.log(
	`\nMade ${done.length} sounds in native-sounds/. The app's own alarms are at about -7 dB, its small sounds about -13.`
);
