# Dilation timer

SvelteKit + Capacitor (web, Android, iPhone). README has the map of the code. Skills: `release`, `notes`.

## Rules

- Commit each logical change on its own, with a plain message. **Never push, merge, tag or release unless asked**: a push to `main` deploys the site.
- The user edits wording in the UI live. Leave their uncommitted edits alone, and `git add` paths by name.
- Never commit a key, token, password or signing file. Signing keys live outside the repo (`~/.dilation-timer-signing`). `.githooks/pre-commit` and CI run gitleaks (`brew install gitleaks`); an allowlist entry goes in `.gitleaks.toml` with a reason.
- Ask before taking a major dependency or anything from `@capacitor/*`.

## Code

- No `!` in source (lint): use `must(value, 'what')` or `at(list, i)`. Specs may.
- Logic lives in plain `.ts` modules that do not import the store. The store only orchestrates.
- Dev tools (flow map, scenarios, notes) reach the app only through dynamic imports (`npm run boundaries`).
- Styles that calm animations go under `:global(html.calm)`, never `@media (prefers-reduced-motion)`: the Settings switch (Movement) and the phone's own setting both set that class (`src/lib/motion.ts`).
- New screen: a scenario, a place on the flow map, and a tap check. A new shared control uses the existing look (e.g. the round ‹ back button).
- Copy is warm and short, in the app's pink, cute voice.

## Before committing

`npm run` each of `format:check`, `lint`, `knip`, `boundaries`, `secrets`, `check`, `coverage`, `scenarios:check`, then `build` and `size`. The size budgets were raised on purpose in December 2026 (JavaScript 165 KB, styles 18.5 KB, biggest file 26 KB, each about 10% above what it was; the last raises were for syncing between phones and, for the whole build, 1.3 MB when the website got more pages); raise them again only the same way, in the commit that needs it, with the reason. The pre-push hook and CI run the same.

## Gotchas

- macOS: `sed -i ''`. Tool calls in one block run at the same time, so never read a file in the block that makes it.
- `src/lib/properties.spec.ts` checks rules that must hold for any input (fast-check). A failure prints a small counterexample and a seed: replay it with `{ seed }` as the second argument of `test.prop`, then add an ordinary example test for it.
- The paid sound packs (`native-sounds/`, and the originals in `soundpacks/`) are **not in git** on purpose: this repo is public. They live on the Mac, are copied into the iPhone build by `scripts/add-packs.mjs`, and are left out of the website and Android builds. Never commit them. They are off in every build unless it is made with `VITE_SOUND_PACKS=1` (until the purchase exists, only for TestFlight); then `npm run ios:testflight` refuses to build without them.
- The user's dev server runs on 5273. `scenarios:check` starts its own on 5299.
