import { chromium } from "@playwright/test";
import { preview } from "astro";
import { mkdir } from "node:fs/promises";

await mkdir("docs/screenshots", { recursive: true });
const server = process.env.PREVIEW_URL ? undefined : await preview({
  server: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
const base = process.env.PREVIEW_URL ?? `http://127.0.0.1:${server.port}/`;
let browser;

async function shot(page, name, fullPage = false) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((animation) => animation.finished));
  });
  await page.screenshot({ path: `docs/screenshots/${name}.png`, fullPage });
}

async function scrollToSection(page, selector) {
  await page.locator(selector).evaluate((section) => section.scrollIntoView({ behavior: "instant", block: "start" }));
}

async function capture(viewport, prefix) {
  const page = await browser.newPage({ viewport });
  await page.goto(base, { waitUntil: "networkidle" });
  await page.locator("#hero.found").waitFor();
  await page.locator(".hero-art img").evaluate((img) => img.decode());
  await shot(page, `${prefix}-hero`);
  await scrollToSection(page, "#finds");
  await page.locator("#case.in").waitFor();
  await shot(page, `${prefix}-case`);
  await scrollToSection(page, "#hero");
  await page.locator("#sticky-cta").waitFor({ state: "hidden" });
  await shot(page, `${prefix}-full`, true);
  await scrollToSection(page, "#services");
  await shot(page, `${prefix}-services`);

  await scrollToSection(page, "#estimate");
  await page.locator("#sticky-cta").waitFor({ state: "hidden" });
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

try {
  browser = await chromium.launch();
  await capture({ width: 390, height: 844 }, "phone");
  await capture({ width: 768, height: 1024 }, "tablet");
  await capture({ width: 1440, height: 900 }, "desktop");
} finally {
  await Promise.all([browser?.close(), server?.stop()]);
}
