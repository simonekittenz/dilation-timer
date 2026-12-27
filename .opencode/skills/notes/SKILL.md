---
name: Notes
description: Use when the user says they left, added or want you to check notes on the flow map (flows/notes). Read each note, do it, mark it done, check, and commit.
---

A note is a small file in `flows/notes/` written from the flow map (`/dev/flows`): the words, the scenario, the element and the Svelte file and line. Open ones wait there; a note that is done is deleted.

## Do

1. `npm run notes -- --shots` lists the open notes and draws a picture of each (`flows/notes/<id>.png`). Read the picture and the note's JSON. The source file and line show where it is written.
2. Do what each note asks. Ask one batched question, with options, only when a note really could mean different things (a typo like "double different" is not one: pick the likeliest reading and say so). Notes are written in a hurry, so keep their wording and tone.
3. Look at the result in a browser before saying it is done: `?scenario=<id>` on the user's dev server (port 5273), puppeteer-core from the project root, screenshots in the OpenCode temp folder. Read a screenshot in a later tool call than the one that makes it.
4. Update what the change touches. A new screen needs a scenario (`src/lib/scenarios.ts`), a node and arrow on the map (`src/lib/flows.ts`) and a tap check (`src/lib/tapChecks.ts`). A moved or renamed control needs the tap checks that use it fixed.
5. Delete each note you have done: its JSON and its picture in `flows/notes/` (`git rm` the JSON if it is in git). Do not just mark it done.
6. Follow the change-based checks in `AGENTS.md`. For visual or wording notes, pass the notes' scenario IDs together to `npm run scenarios:focus -- <id> [more ids]` instead of running the full suite. Include `--with-taps` and relevant starting scenarios when control labels or selectors change. Commit the code (and any tracked note deletions), one commit per separate change. Add paths by name, never `git add -A`: the user may have uncommitted edits of their own.
7. Do not push. Tell the user, per note, what changed, and anything you chose or could not do.

## Tap check gotchas

- A tap by words finds buttons and links (including their `aria-label`), not `<summary>`: use `{ css: '… summary' }`. Open a closed `<details>` first.
- `shows` and `gone` look at the page text, which leaves out closed `<details>` and input values.
- Each check starts from a scenario; they all run with `npm run scenarios:check` (`-- --taps` for only these).
