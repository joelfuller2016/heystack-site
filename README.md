# Heystack splash site

Marketing site for [heystack.studio](https://heystack.studio). Built with Astro (static output). Hero filaments and the estimate form are the only interactive pieces.

## Develop

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Preview

```bash
npm run build
npm run preview
```

Then open http://127.0.0.1:4321/

Cloudflare Pages Functions in `functions/` are not served by `astro preview`. The estimate form still runs; a POST from preview returns the failure card because `/api/estimate` is missing. A real 202 needs Pages Functions (or `wrangler pages dev dist` locally). Delivery stays off. `/api/events` is the same: preview has no stub, Pages does.

## Tests and gates

```bash
npx playwright install chromium
npm test
npm run test:axe
npm run lighthouse
```

## Estimate API

`POST /api/estimate` validates the payload, rejects the honeypot, and returns **202** JSON. It does not send email.

- `ESTIMATE_DELIVERY_ENABLED` unset: delivery stays off.
- Even if the flag is set, no recipient is wired.

TODO-JOEL: after Joel approves a destination, add Cloudflare Email Routing (or another approved transport). Do not put a live address in this repo until then.

`POST /api/events` is a first-party stub that returns 204.

## TODO-JOEL

- Confirm the reply-time promise (“Reply within 1 business day”).
- Confirm budget ranges on the estimate form.
- Confirm public inboxes (`quotes@heystack.studio`, `hello@heystack.studio`).
- Add real case studies. The case-studies section is a marked placeholder. No clients, stats, or testimonials are invented.
- Approve the estimate delivery destination, then wire Cloudflare Email Routing.
- Confirm KanbanFlow wording if the public description should change.

## Design notes

Built from `design-source/mockup-c-pull.html` and the Pull art, not the Figma export. Estimate flow follows the HTML mockup plus the lantern prototype logic, with progressive enhancement and a 202-only confirmation.
