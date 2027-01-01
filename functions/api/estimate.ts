/**
 * Cloudflare Pages Function: POST /api/estimate
 *
 * Delivery is OFF unless ESTIMATE_DELIVERY_ENABLED is exactly "true".
 * Even when the flag is set, this handler does not send email.
 * TODO-JOEL: after Joel approves a destination, wire Cloudflare Email Routing
 * (or another approved transport). Do not add a recipient until then.
 */

const ALLOWED_SERVICES = new Set([
  "Custom app",
  "AI & automation",
  "Azure / cloud",
  "Integration",
  "IT consulting",
  "Not sure yet",
]);

const ALLOWED_BUDGETS = new Set([
  "",
  "Under $5k",
  "$5k–15k",
  "$15k–50k",
  "$50k+",
  "Not sure",
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type EstimateEnv = {
  ESTIMATE_DELIVERY_ENABLED?: string;
};

type EstimatePayload = {
  services: string[];
  description: string;
  budget: string;
  name: string;
  email: string;
  company: string;
  website: string;
};

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function wantsJson(request: Request): boolean {
  const accept = request.headers.get("accept") ?? "";
  return accept.split(",").some((part) => part.trim().toLowerCase().startsWith("application/json"));
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function htmlPage(status: number, title: string, message: string, backLabel = "Back to the estimate form"): Response {
  const page = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)} · Heystack</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #050507; color: #edebf5; font-family: sans-serif; }
      main { max-width: 36rem; padding: 32px 24px; }
      h1 { font-size: 2rem; line-height: 1.15; }
      a { color: #7df9ff; }
    </style>
  </head>
  <body>
    <main>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(message)}</p>
      <p><a href="/#estimate">${escapeHtml(backLabel)}</a></p>
    </main>
  </body>
</html>`;
  return new Response(page, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function reply(
  request: Request,
  status: number,
  body: Record<string, unknown>,
  title: string,
  message: string,
  backLabel?: string,
): Response {
  return wantsJson(request) ? json(status, body) : htmlPage(status, title, message, backLabel);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asServices(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => asString(item)).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

async function readPayload(request: Request): Promise<EstimatePayload | null> {
  const contentType = request.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("application/json")) {
      const data = (await request.json()) as Record<string, unknown>;
      return {
        services: asServices(data.services),
        description: asString(data.description),
        budget: asString(data.budget),
        name: asString(data.name),
        email: asString(data.email),
        company: asString(data.company),
        website: asString(data.website),
      };
    }

    const form = await request.formData();
    return {
      services: form.getAll("services").map((item) => asString(item)).filter(Boolean),
      description: asString(form.get("description")),
      budget: asString(form.get("budget")),
      name: asString(form.get("name")),
      email: asString(form.get("email")),
      company: asString(form.get("company")),
      website: asString(form.get("website")),
    };
  } catch {
    return null;
  }
}

export function validateEstimate(payload: EstimatePayload): string | null {
  if (payload.website) {
    return "Rejected.";
  }
  if (payload.services.length === 0) {
    return "Pick at least one service, or choose “Not sure yet”.";
  }
  if (payload.services.some((service) => !ALLOWED_SERVICES.has(service))) {
    return "One of the selected services is not recognized.";
  }
  if (payload.services.includes("Not sure yet") && payload.services.length > 1) {
    return "“Not sure yet” cannot be combined with other services.";
  }
  if (payload.description.length < 10) {
    return "Please describe the project in a sentence or two.";
  }
  if (payload.description.length > 4000) {
    return "Please shorten the project description.";
  }
  if (!ALLOWED_BUDGETS.has(payload.budget)) {
    return "Please choose a listed budget range, or leave it blank.";
  }
  if (payload.name.length < 1 || payload.name.length > 120) {
    return "Please enter your name.";
  }
  if (!EMAIL_RE.test(payload.email) || payload.email.length > 254) {
    return "Please enter a work email we can reply to.";
  }
  if (payload.company.length > 160) {
    return "Please shorten the company name.";
  }
  return null;
}

export async function handleEstimate(
  request: Request,
  env: EstimateEnv = {},
): Promise<Response> {
  if (request.method !== "POST") {
    return reply(request, 405, { ok: false, error: "Method not allowed." }, "That didn't go through.", "Method not allowed.");
  }

  if (env.ESTIMATE_DELIVERY_ENABLED !== "true") {
    return reply(
      request,
      503,
      { ok: false, error: "Estimates are opening soon. This request was not received." },
      "Estimates opening soon",
      "Estimates are opening soon. This request was not received.",
      "Back to Heystack",
    );
  }

  const payload = await readPayload(request);
  if (!payload) {
    return reply(request, 400, { ok: false, error: "Could not read the request." }, "That didn't go through.", "Could not read the request.");
  }

  if (payload.website) {
    return reply(request, 400, { ok: false, error: "Rejected." }, "That didn't go through.", "Rejected.");
  }

  const error = validateEstimate(payload);
  if (error) {
    return reply(request, 400, { ok: false, error }, "That didn't go through.", error);
  }

  // Delivery is enabled, but no destination is wired. Accept the request and do not send.
  // TODO-JOEL: Cloudflare Email Routing after destination approval.

  return reply(
    request,
    202,
    {
      ok: true,
      accepted: true,
      delivery: "disabled",
    },
    "Found it. Your request is in.",
    "We'll reply with questions or a first estimate.",
  );
}

export const onRequestPost = async (context: {
  request: Request;
  env: EstimateEnv;
}): Promise<Response> => handleEstimate(context.request, context.env);
