import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function checkAxe(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

test("axe reports zero violations on the desktop home page", async ({ page }) => {
  await page.goto("/");
  await checkAxe(page);
});

test("axe reports zero violations with the phone menu open", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await checkAxe(page);
});

test("axe reports zero violations with the phone case disclosure expanded", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "How it works" }).click();
  await checkAxe(page);
});

test("axe reports zero violations on each open estimate step", async ({ page }) => {
  await page.goto("http://127.0.0.1:4323/#estimate");
  await checkAxe(page);
  await page.getByRole("checkbox", { name: "Integration" }).check();
  await page.getByRole("button", { name: "Next: your project" }).click();
  await checkAxe(page);
  await page.locator("#description").fill("We want our business systems to share one schedule.");
  await page.getByRole("button", { name: "Next: contact" }).click();
  await checkAxe(page);
});
