// What is out of date, what has a known security problem, and which update pull requests are waiting.
//   npm run deps:check
// It only reports: updating is a decision (see "Dependencies" in the release skill). Run it before a release.
import { spawnSync } from 'node:child_process';

const root = new URL('..', import.meta.url).pathname;
function show(title, cmd, args) {
	console.log(`\n== ${title}`);
	const result = spawnSync(cmd, args, { cwd: root, encoding: 'utf8' });
	if (result.error) return console.log(`(${cmd} is not available: ${result.error.message})`);
	const text = (result.stdout + result.stderr).trim();
	console.log(text || '(nothing)');
}

show('Outdated (Wanted = inside the allowed range, Latest = newest published)', 'npm', [
	'outdated'
]);
show('Security problems in what ships in the app', 'npm', ['audit', '--omit=dev']);
show('Security problems in build tools', 'npm', ['audit']);
show('Open update pull requests', 'gh', ['pr', 'list', '--label', 'dependencies']);
