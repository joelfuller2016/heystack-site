import { expect, test } from "@playwright/test";
import { handleEstimate } from "../functions/api/estimate";

function formBody(): URLSearchParams {
  const body = new URLSearchParams();
  body.append("services", "Custom app");
  body.set("description", "We need a small internal dashboard that replaces a weekly spreadsheet.");
  body.set("name", "Dana Rivera");
  body.set("email", "dana@example.com");
  return body;
}

test("a plain form post returns an HTML confirmation", async () => {
  const response = await handleEstimate(
    new Request("https://heystack.studio/api/estimate", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "text/html",
      },
      body: formBody(),
    }),
  );
  expect(response.status).toBe(202);
  expect(response.headers.get("content-type")).toContain("text/html");
  const html = await response.text();
  expect(html).toContain("Found it. Your request is in.");
  expect(html).toContain('href="/#estimate"');
  expect(html).not.toContain("TODO-JOEL");
});

test("a plain form post returns an HTML error", async () => {
  const response = await handleEstimate(
    new Request("https://heystack.studio/api/estimate", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "text/html",
      },
      body: new URLSearchParams({ name: "Dana" }),
    }),
  );
  expect(response.status).toBe(400);
  expect(response.headers.get("content-type")).toContain("text/html");
  const html = await response.text();
  expect(html).toContain("That didn't go through.");
  expect(html).toContain('href="/#estimate"');
});

test("a JSON accept header still returns JSON", async () => {
  const response = await handleEstimate(
    new Request("https://heystack.studio/api/estimate", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        services: ["Custom app"],
        description: "We need a small internal dashboard that replaces a weekly spreadsheet.",
        name: "Dana Rivera",
        email: "dana@example.com",
      }),
    }),
  );
  expect(response.status).toBe(202);
  expect(response.headers.get("content-type")).toContain("application/json");
  await expect(response.json()).resolves.toMatchObject({ ok: true, accepted: true });
});
