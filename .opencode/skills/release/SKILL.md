---
name: Release
description: Prepare or publish a Dilation timer release for the website, Android on GitHub, the Google Play bundle, or iPhone on TestFlight and the App Store.
---

## Before a release

Work from the repository root. Read the **Releasing** section of `README.md` for the current workflow. Commit each logical change separately. A request to commit, draft notes, or prepare a release is local work: stop before pushing, tagging, publishing, or uploading. A push to `main` deploys the website.

1. Check the branch, working tree, and outgoing commits. Confirm the intended channels if unclear, especially if publishing Android would also deploy unreviewed web changes.
2. For a native release, compare the latest published GitHub release with `src/lib/appRelease.json`. Review the changes since that tag. Write `docs/release-notes/<version>.md` for the intended version before building, grouping changes by what people will notice. Run `npm run releases` and commit the notes together with `static/site/releases.json` (the website's What's new page and the app's What's new tab read it).
3. Dependencies: run `npm run deps:check`. Merge or review the open Dependabot pull requests (`gh pr list --label dependencies`, each one has had CI run), or update within ranges with `npm update` and commit the lockfile alone. Any security finding in what ships (`npm audit --omit=dev`) must be fixed or the user must accept it knowingly. Take a major version, and anything from `@capacitor/*`, only when the user agrees: run `npm run cap:sync`, `npm run ios:check` and `npm run apk:debug` for it and commit that separately. Report what is left outdated and why, don't leave it silently out of the release.
4. Run `npm run format:check`, `npm run lint`, `npm run knip`, `npm run boundaries`, `npm run secrets`, `npm run check`, `npm run coverage`, `npm run scenarios:check`, `npm run build` and `npm run size` (the same steps as CI). Resolve failures before shipping. For native releases follow the device checks in `docs/native-apps.md` and report which versions were actually tested.

## After every push

A push to `main` starts CI, and also deploys the website. Don't trust it blindly: find the run with `gh run list --limit 3`, then `gh run watch <id> --exit-status`. Wait for it to pass before `npm run apk:publish`, an iPhone upload, or telling the user it shipped. If it fails, read it with `gh run view <id> --log-failed` and fix it before going on.

## Ship the requested channels

- **Website only:** push the intended commits to `main` and verify the production site. No native version bump is needed.
- **New native version:** run `npm run apk` first, including for a new iPhone version. It signs and checks the APK and sets the shared version. Verify the resulting version matches the release notes. Review and commit `android/app/build.gradle` and `src/lib/appRelease.json` together. Keep the APK and signing material out of Git.
- **Android:** push the release commit to `main`, then run `npm run apk:publish` from that commit. The script creates the GitHub release and attaches `Dilation-timer.apk`. Verify the tag, attachment, and the website’s `/downloads/Dilation-timer.apk` link.
- **iPhone:** run `npm run ios:testflight` to upload the build. It includes the paid sound packs by itself (`VITE_SOUND_PACKS=1`, from `native-sounds/` on this Mac) and stops if they are missing: never ship an iPhone build without them, and never set `VITE_SOUND_PACKS=0` unless the user asks. Mention the packs in the release notes. Verify the version and build in App Store Connect. For an App Store submission, follow section 7 of `docs/app-store.md`: select the processed build, use the release notes for “What’s New”, and submit for review. A TestFlight-only request stops before submission.
- **Google Play (test track):** after the release commit is pushed, run `npm run aab`. It reuses the version (the Play code is the website's code plus one) and writes `android/app/build/outputs/signing/Dilation-timer-play.aab`, signed with the upload key. Copy it to `~/Desktop/Play-Store-assets/Dilation-Timer-<version>-<code>.aab` and tell the user the path: uploading in the Play Console is theirs (`docs/play-store.md`). Always do this when the request is for all platforms, Android or Play.
- **All platforms** means all of: website (push), Android on GitHub (`apk:publish`), iPhone (`ios:testflight`, with sound packs) and the Play bundle (`aab`, copied to the Desktop). Checklist before reporting done: tag and APK on GitHub, site live, iPhone build uploaded, `.aab` on the Desktop.
- **What's New for the App Store:** whenever the iPhone app is part of a release, end your report with a ready-to-paste text in one code block. Make it from `docs/release-notes/<version>.md`: plain text only (the App Store shows no Markdown: no `**`, no `-`), a short line first, then one `•` bullet per feature in the same words people will see, well under the 4000 character limit. Never leave it out, and never make the user ask for it.

Report the version, release commit, and verified status of each requested channel, and the "What's New" text when iPhone is one of them. If a step fails or an upload is still processing, identify the pending step and check what already exists before retrying.
