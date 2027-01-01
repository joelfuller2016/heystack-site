# Heystack

## Platform
web

## Product
Heystack (heystack.studio) is Joel's software, AI, and IT services company. This repository is the marketing splash site, not an app showcase.

## Audience
People looking for custom .NET and AI development, Azure cloud and DevOps, systems integrations (including HR/payroll such as Paylocity), or IT consulting. They should be able to request a free estimate in three short steps.

## Mechanism
Round 3, “The Case”. A sewing needle glints in gold hay and leads into a three-slot collector’s case. KanbanFlow is the first find, with a private board described on the page. The third slot leads to the estimate section.

## Constraints
- No invented clients, stats, or testimonials.
- Unconfirmed copy stays out of the UI. TODO-JOEL notes live in HTML comments and the README.
- Estimate delivery stays off until Joel approves a destination.
- First-party metrics only.

## Stack
Astro, static output, no UI framework. Vanilla TypeScript only where interaction is required. Cloudflare Pages Functions for `/api/estimate` and `/api/events`.

## Assumptions
The Round 3 brief and `heystack-the-case-prototype.html` guide the page. Contact emails, reply time, and budget ranges remain TODO-JOEL.
