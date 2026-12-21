# The website

One site, three kinds of visitor: someone new, someone who already uses the web version, and the apps themselves.

## Addresses

| Address                     | What it is                                                                                                                                                            |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dilation.site/`            | The welcome page, for everyone: get the iPhone or Android app, or use the web version                                                                                 |
| `dilation.site/welcome`     | The same page (the old address, kept so existing links keep working)                                                                                                  |
| `dilation.site/app`         | The app (Today). Under it: `/app/history`, `/app/history/stats`, `/app/history/year`, `/app/settings/…`, `/app/custom`                                                |
| `dilation.site/privacy`     | The privacy page (the store listings link to it)                                                                                                                      |
| `www.dilation.site`         | Redirects to `dilation.site`                                                                                                                                          |
| `dilation-timer.vercel.app` | The original address. It keeps serving the same site: people's history lives in their browser, tied to the address they used, so it must not stop working or redirect |

- **Returning visitors with data** see the welcome page too, with a big "Open the app" button on top. The installed web app
  (`start_url` is `/app`), the Android app and the iPhone app (`server.appStartPath` is `/app` in `capacitor.config.ts`) open on
  `/app`. If one of them lands on `/` anyway, the welcome page sends it on to `/app` (`belongsInApp` in `src/lib/welcome.ts`).
- **Old addresses of the app** (`/history`, `/settings/…`, `/custom`, from before 21 December 2026) are redirected to `/app/…` by
  `vercel.json`, so bookmarks and home-screen shortcuts made before keep working.
- **Development:** `npm run dev` shows the welcome page at `http://localhost:5273/` and the app at `/app`. Scenarios live under
  `/app` too (`/app?scenario=timer-switch`). Restart the dev server after routes are moved.
- **Your data is per address.** `dilation.site` and `dilation-timer.vercel.app` are different places to a browser, so someone who
  starts using the web version on one does not see their history on the other. Settings → Your data → Save backup, then Restore
  backup on the other address, moves it.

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
