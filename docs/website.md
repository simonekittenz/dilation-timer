# The website

One site, two frames. **The website** (`src/routes/(site)`) is for people finding out about the app. **The app** (`src/routes/app`) is
the timer itself. They share the colours and the buttons (`src/app.css`) and nothing else: the website's text can be selected and
its page zooms like any web page, while the app does not select text or zoom on a double tap (`src/routes/app/app.css`, under
`.app-frame`). The website's pieces are in `src/lib/site`; neither side imports the other (`npm run boundaries`).

## Addresses

| Address                     | What it is                                                                                                                                                                                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dilation.site/`            | The front page: what it is, a screenshot or two, and one button (Get the app, or Open the web version for someone who already uses the web version)                                                            |
| `dilation.site/get`         | Get the app: the iPhone app, the Android app and the web version, each with one button, and the limits of the web version                                                                                      |
| `dilation.site/support`     | Support: report a problem or suggest a feature (GitHub issue forms in `.github/ISSUE_TEMPLATE`), and quick answers                                                                                             |
| `dilation.site/privacy`     | The privacy page (the store listings link to it). `dilation.site/terms` is the terms of use                                                                                                                    |
| `dilation.site/welcome`     | Goes to `dilation.site/` (the old address of the welcome page, kept so existing links keep working)                                                                                                            |
| `dilation.site/app`         | The app (Today). Under it: `/app/history`, `/app/history/stats`, `/app/history/year`, `/app/settings/…` (the app's own privacy and terms are `/app/settings/privacy` and `/app/settings/terms`), `/app/custom` |
| `www.dilation.site`         | Redirects to `dilation.site`                                                                                                                                                                                   |
| `dilation-timer.vercel.app` | The original address. It keeps serving the same site: people's history lives in their browser, tied to the address they used, so it must not stop working or redirect                                          |

- **Adding a page to the website:** a folder with a `+page.svelte` in `src/routes/(site)` (the brackets only group pages; they are not in
  the address), a link in `SiteHeader` or `SiteFooter`, a scenario (`site-…` in `src/lib/scenarios.ts`) and a place on the flow map.
- **The front page's pictures** (`static/site/*.webp`) are screenshots of the real app with made-up data: `npm run dev`, then
  `npm run site:images`. `npm run build:native` leaves them out of the phone apps, and also deletes the website's own scripts and styles
  (`scripts/prune-website.mjs`), so the apps carry only what `/app` needs. `npm run size` has a budget for the app and one for the front page.
- **Returning visitors with data** see "Open the web version" as the one button on the front page. The installed web app
  (`start_url` is `/app`), the Android app and the iPhone app (`server.appStartPath` is `/app` in `capacitor.config.ts`) open on
  `/app`. If one of them lands on `/` anyway, the front page sends it on to `/app` (`belongsInApp` in `src/lib/welcome.ts`).
- **Old addresses of the app** (`/history`, `/settings/…`, `/custom`, from before 21 December 2026) are redirected to `/app/…` by
  `vercel.json`, so bookmarks and home-screen shortcuts made before keep working.
- **Development:** `npm run dev` shows the website at `http://localhost:5273/` and the app at `/app`. Scenarios live under
  their own addresses too (`/app?scenario=timer-switch`, `/get?scenario=site-get`). Restart the dev server after routes are moved.
- **Your data is per address.** `dilation.site` and `dilation-timer.vercel.app` are different places to a browser, so someone who
  starts using the web version on one does not see their history on the other. Settings → Your data → Save backup, then Restore
  backup on the other address, moves it.

## Posting an announcement or What's new

Edit [`static/site/announcements.json`](../static/site/announcements.json), preview on `npm run dev` and run `npm run coverage` to check the file. Publish through the normal website deployment. Once people have a build with Announcements, new posts need only a website deployment. The app asks for the same public file on launch and on return after 30 minutes, or on Refresh in Settings → Announcements. The last good copy works offline. `build:native` drops `build/site`, including the feed.

Example **draft** for Android (replace the example link before posting):

```json
{
	"id": "android-test-1",
	"kind": "announcement",
	"date": "2026-12-22",
	"title": "Want to test the Android app?",
	"body": "Join the Google Play test, stay opted in for 14 days and use Dilation Timer as usual. Let me know if anything feels off ♡",
	"platform": "android",
	"url": "https://example.org/join",
	"prompt": true
}
```

- `kind`: `announcement` or `release` (What's new). Plain text; use `\n` for line breaks. Up to 100 posts, 100 characters per title and 3,000 per body.
- Omit `prompt` for Settings only. Set `prompt` to `true` for a quiet Today card, and add `"urgent": true` for an Important card. One at a time, important first, newest first within each group. No push notification or timer interruption.
- Keep the same `id` when correcting a post. Use a fresh one for a new prompt (1–80 lowercase letters, digits or hyphens). Seen IDs stay on that device, outside backups and sync.
- `date` is the first day shown. Optional `until` is the last day shown, including in Settings. Both use local dates, `YYYY-MM-DD`. Remove an entry to withdraw it after refresh. Dates and platform filters do not make the public file private.
- Optional `platform`: `android`, `ios` or `web` (the browser version on any device). Omit for everyone. Optional `url`: an HTTPS page for Learn more.

## Setting up dilation.site (21 December 2026)

The domain was bought at Namecheap and added to the Vercel project `dilation-timer` (`vercel domains add dilation.site
dilation-timer`, and the same for `www.dilation.site`). It works once Namecheap's DNS points at Vercel. In Namecheap → Domain List →
Manage → **Advanced DNS** (remove the parking records first: the "URL Redirect" and the `parkingpage.namecheap.com` CNAME):

| Type | Host  | Value         |
| ---- | ----- | ------------- |
| A    | `@`   | `76.76.21.21` |
| A    | `www` | `76.76.21.21` |

Vercel then issues the HTTPS certificates by itself (a few minutes once the DNS has spread). `vercel domains inspect dilation.site`
shows whether it is configured. An email address on the domain can be added later with Namecheap's email forwarding or iCloud+
custom domain, using MX records, without touching the site's records.
