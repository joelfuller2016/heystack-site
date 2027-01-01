# Heystack splash site

Marketing site for [heystack.studio](https://heystack.studio). Built with Astro (static output). Hero filaments and the estimate form are the only interactive pieces.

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

`astro preview` does not serve Pages Functions. A form POST on that preview shows the failure card because `/api/estimate` is missing. `npm run preview:pages` uses `wrangler pages dev` and returns the local 202 stub. Delivery stays off.

## Cloudflare Pages (dashboard, no deploy from this repo)

Do not create a Cloudflare project from this agent, and do not run `wrangler pages deploy`.

When Joel is ready to connect hosting:

1. In the Cloudflare dashboard, open **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select this repository.
3. Set **Framework preset** to Astro (or None).
4. Set **Build command** to `npm run build`.
5. Set **Build output directory** to `dist`.
6. Leave the root directory as `/` so `functions/` is picked up automatically.
7. Leave `ESTIMATE_DELIVERY_ENABLED` unset, or set it to `false`. Do not add a mail destination yet.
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

`POST /api/estimate` validates the payload, rejects the honeypot, and returns **202**. A request whose `Accept` header asks for JSON gets JSON. A plain form post gets a simple HTML confirmation or error page with a link back to the form. It does not send email.

- `ESTIMATE_DELIVERY_ENABLED` unset or `false`: delivery stays off.
- Even if the flag is set, no recipient is wired.

TODO-JOEL: after Joel approves a destination, add Cloudflare Email Routing (or another approved transport). Do not put a live address in this repo until then.

`POST /api/events` is a first-party stub that returns 204.

## Metrics

Events are first-party `CustomEvent`s named `heystack:track`, and `sendBeacon` to `/api/events` when that endpoint is set.

- `hero_reveal` fires only for a visitor action: `{ via: "gesture" }` or `{ via: "toggle" }`. The idle partial reveal does not fire `hero_reveal`.
- `step_complete` fires once per step per page session. Back and Next on a step that already completed do not fire it again.

## TODO-JOEL

These notes stay out of the rendered page. HTML comments mark the same items in the source.

- Confirm the reply-time promise before showing “Reply within 1 business day”.
- Confirm budget ranges on the estimate form. The select stays, with a neutral label.
- Confirm public inboxes (`quotes@heystack.studio`, `hello@heystack.studio`) before showing them.
- Add real case studies, then set `PUBLIC_SHOW_CASE_STUDIES=true`. The section stays off by default. No clients, stats, or testimonials are invented.
- Approve the estimate delivery destination, then wire Cloudflare Email Routing.
- Confirm KanbanFlow wording if the public description should change.

## Design notes

Built from `design-source/mockup-c-pull.html` and the Pull art, not the Figma export. Estimate flow follows the HTML mockup plus the lantern prototype logic, with progressive enhancement and a 202-only confirmation.
