import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const base = process.env.PREVIEW_URL ?? "http://127.0.0.1:4321/";
await mkdir("docs/screenshots", { recursive: true });

const browser = await chromium.launch();

async function shot(page, name) {
  await page.screenshot({ path: `docs/screenshots/${name}.png`, fullPage: false });
}

async function capture(viewport, prefix) {
  const page = await browser.newPage({ viewport });
  await page.goto(base, { waitUntil: "networkidle" });
  await shot(page, `${prefix}-hero`);
  await page.locator("#services").scrollIntoViewIfNeeded();
  await shot(page, `${prefix}-services`);

  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const formOpen = (await page.locator("#estimate-form").count()) > 0;
  if (!formOpen) {
    await shot(page, `${prefix}-estimate`);
    await page.close();
    return;
  }
  await shot(page, `${prefix}-estimate-step1`);

  await page.getByRole("button", { name: "Next: your project" }).click();
  await shot(page, `${prefix}-estimate-error`);

  await page.getByRole("checkbox", { name: "Custom app" }).check();
  await page.getByRole("button", { name: "Next: your project" }).click();
  await shot(page, `${prefix}-estimate-step2`);

  await page.locator("#description").fill("We need a small internal dashboard that replaces a weekly spreadsheet.");
  await page.getByRole("button", { name: "Next: contact" }).click();
  await shot(page, `${prefix}-estimate-step3`);

  await page.route("**/api/estimate", async (route) => {
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, accepted: true }),
    });
  });
  await page.locator("#name").fill("Dana Rivera");
  await page.locator("#email").fill("dana@example.com");
  await page.getByRole("button", { name: "Send request" }).click();
  await page.getByRole("heading", { name: "Found it. Your request is in." }).waitFor();
  await shot(page, `${prefix}-estimate-confirmation`);
  await page.close();
}

await capture({ width: 1440, height: 900 }, "desktop");
await capture({ width: 390, height: 844 }, "phone");
await browser.close();
