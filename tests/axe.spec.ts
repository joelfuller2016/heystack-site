import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("axe reports zero violations", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
});
