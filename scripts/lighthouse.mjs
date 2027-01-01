import { mkdir, writeFile } from "node:fs/promises";
import { preview } from "astro";
import { chromium } from "@playwright/test";
import lighthouse, { startTimespan } from "lighthouse";
import puppeteer from "puppeteer-core";

const mobile = {
  formFactor: "mobile",
  screenEmulation: { mobile: true, width: 390, height: 844, deviceScaleFactor: 2, disabled: false },
};

function requiredMetric(value, name) {
  if (!Number.isFinite(value)) throw new Error(`Lighthouse did not measure ${name}`);
  return value;
}

async function measureInteractions(page) {
  // INP requires live input with applied throttling. A simulated navigation has no interactions.
  const trace = await startTimespan(page, {
    flags: { ...mobile, onlyAudits: ["interaction-to-next-paint"], throttlingMethod: "devtools" },
  });
  await page.tap("#menu-toggle");
  await page.waitForSelector('#menu-toggle[aria-expanded="true"]');
  await page.tap("#menu-toggle");
  await page.waitForSelector('#menu-toggle[aria-expanded="false"]');
  await page.tap("#kanbanflow-toggle");
  await page.waitForSelector('#kanbanflow-toggle[aria-expanded="true"]');
  await page.tap('[data-cta="case_slot03"]');
  await page.waitForFunction(() => location.hash === "#estimate");
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return (await trace.endTimespan()).lhr;
}

// Use an isolated local preview when running standalone, or audit an existing LH_URL.
const server = process.env.LH_URL ? undefined : await preview({
  server: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
const url = process.env.LH_URL ?? `http://127.0.0.1:${server.port}/`;
let browser;
try {
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || chromium.executablePath(),
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });
  const page = await browser.newPage();
  const { lhr } = await lighthouse(url, {
    ...mobile,
    output: "json",
    onlyCategories: ["performance", "accessibility"],
  }, undefined, page);
  await writeFile("lighthouse-report.json", JSON.stringify(lhr, null, 2));
  const interactions = await measureInteractions(page);
  await mkdir(".lighthouseci", { recursive: true });
  await writeFile(".lighthouseci/interactions.json", JSON.stringify(interactions, null, 2));

  const performance = 100 * requiredMetric(lhr.categories.performance?.score, "mobile performance");
  const accessibility = 100 * requiredMetric(lhr.categories.accessibility?.score, "accessibility");
  const lcpMs = requiredMetric(lhr.audits["largest-contentful-paint"]?.numericValue, "LCP");
  const cls = requiredMetric(lhr.audits["cumulative-layout-shift"]?.numericValue, "CLS");
  const tbtMs = requiredMetric(lhr.audits["total-blocking-time"]?.numericValue, "TBT");
  const labInpMs = requiredMetric(interactions.audits["interaction-to-next-paint"]?.numericValue, "lab INP");
  console.log(JSON.stringify({ performance, accessibility, lcpMs, cls, tbtMs, labInpMs }, null, 2));

  if (performance < 95 || lcpMs > 2500 || cls > 0.1 || labInpMs > 200) process.exitCode = 1;
} finally {
  await Promise.all([browser?.close(), server?.stop()]);
}
