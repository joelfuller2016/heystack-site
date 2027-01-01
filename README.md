# Heystack splash site

Marketing site for [heystack.studio](https://heystack.studio), built with Astro static output and vanilla TypeScript. The home page follows a sewing needle from a stack of gold hay into a three-slot collector’s case.

The repo is public. Never commit secrets, `.env` files, or `.dev.vars`. Copy `.env.example` only if you need a local flag file.

## Develop

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

Astro writes the static site to `dist/`. Pages Functions live in `functions/` at the repo root.

## Preview

Static preview (no Functions):

```bash
npm run build
npm run preview
```

Then open http://127.0.0.1:4321/

Pages preview, including `/api/estimate` and `/api/events`:

```bash
npm run preview:pages
```

Then open http://127.0.0.1:8788/

`astro preview` does not serve Pages Functions. A form POST on that preview shows the failure card because `/api/estimate` is missing. `npm run preview:pages` uses `wrangler pages dev`. With delivery off, `/api/estimate` returns 503 and does not accept the request.

## Cloudflare Pages (dashboard, no deploy from this repo)

Do not create a Cloudflare project from this agent, and do not run `wrangler pages deploy`.

When Joel is ready to connect hosting:

1. In the Cloudflare dashboard, open **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select this repository.
3. Set **Framework preset** to Astro (or None).
4. Set **Build command** to `npm run build`.
5. Set **Build output directory** to `dist`.
6. Leave the root directory as `/` so `functions/` is picked up automatically.
7. Leave `ESTIMATE_DELIVERY_ENABLED` unset, or set it to anything other than `true`. Leave `PUBLIC_ESTIMATES_OPEN` unset, or set it to `false`, so the public page shows “Estimates opening soon” and does not render the form. Do not add a mail destination yet.
8. After the first successful Pages build, attach `heystack.studio` in the Pages custom-domain settings.

`wrangler.toml` records `pages_build_output_dir = "./dist"` for local `wrangler pages dev`. Dashboard Git builds still use the output directory entered above.

## Tests and gates

```bash
npx playwright install --with-deps chromium
npm test
npm run test:axe
npm run lighthouse
```

## Estimate API

`POST /api/estimate` returns **503** unless `ESTIMATE_DELIVERY_ENABLED` is exactly `true`. The 503 body says estimates are opening soon and that the request was not received. JSON and HTML callers both get that status.

When delivery is `true`, the handler validates the payload, rejects the honeypot, and returns **202** for a valid request. A request whose `Accept` header asks for JSON gets JSON. A plain form post gets a simple HTML confirmation or error page with a link back to the form. It does not send email.

- `PUBLIC_ESTIMATES_OPEN` unset or not `true`: the built page shows the opening-soon section. The 3-step form is omitted.
- `PUBLIC_ESTIMATES_OPEN=true`: the current 3-step form is built into the page. Playwright runs those form tests against that build.
- Even if delivery is enabled, no recipient is wired.

TODO-JOEL: after Joel approves a destination, add Cloudflare Email Routing (or another approved transport). Do not put a live address in this repo until then.

`POST /api/events` is a first-party stub that returns 204.

## Search indexing

The production site is `https://heystack.studio/`. The canonical link, `og:url`, sitemap, and `robots.txt` use that host. The page itself is indexable: the repo does not add a `noindex` robots meta tag.

`public/_headers` is copied into the Pages output. Cloudflare Pages applies it only on the matching host:

```
https://:project.pages.dev/*
  X-Robots-Tag: noindex

https://:version.:project.pages.dev/*
  X-Robots-Tag: noindex
```

`:project` matches the Pages project hostname, and `:version` matches a deployment or branch hostname such as `abc123.heystack.pages.dev`. Those rules send `X-Robots-Tag: noindex` on `*.pages.dev` previews. They do not match `heystack.studio`, so the production host stays indexable.

## Metrics

Events are first-party `CustomEvent`s named `heystack:track`, and `sendBeacon` to `/api/events` when that endpoint is set.

- `hero_reveal` fires when the visitor activates “Replay the find”, with `via: "replay"`.
- `case_in_view` fires the first time the collector’s case enters the viewport, including with reduced motion.
- `kanbanflow_card_click` fires on each activation of “How it works”. Its `expanded` field records the resulting disclosure state.
- `estimate_click` fires on each estimate link activation. Its `source` is `hero`, `nav`, `case_slot03`, `footer`, or `sticky`. The existing `cta_click` event also records CTA location.
- `step_complete` fires once per step per page session. Back and Next on a step that already completed do not fire it again.

## TODO-JOEL

These notes stay out of the rendered page. HTML comments mark the same items in the source.

- Confirm the reply-time promise before showing “Reply within 1 business day”.
- Confirm budget ranges on the estimate form. The select stays, with a neutral label.
- Confirm public inboxes (`quotes@heystack.studio`, `hello@heystack.studio`) before showing them.
- Add a second find when there is a real project to show.
- Approve the estimate delivery destination, then wire Cloudflare Email Routing.
- Confirm KanbanFlow wording if the public description should change.

## Design notes

Round 3 follows `heystack-the-case-prototype.html` and the supplied needle photographs. The phone art uses a tighter crop to keep the entire image below both hero buttons. Reduced motion shows the lit hay and the placed needle immediately. The case describes KanbanFlow on the page because its board requires sign-in.

After `npm run build`, `npm run screenshots` captures the full page, hero, case, services and estimate at 390, 768 and 1440 pixels in `docs/screenshots/`. To capture another local build, set `PREVIEW_URL` to its preview address.
