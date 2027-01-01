import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";

const url = process.env.LH_URL ?? "http://127.0.0.1:4321/";

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // preview is still starting
    }
    await wait(250);
  }
  throw new Error(`Preview server did not start at ${url}`);
}

let preview;
try {
  const existing = await fetch(url);
  if (!existing.ok) throw new Error("not ready");
} catch {
  preview = spawn("npm", ["run", "preview"], { stdio: "inherit" });
}

try {
  await waitForServer();
  const chrome = await chromeLauncher.launch({
    chromeFlags: ["--headless", "--no-sandbox", "--disable-gpu"],
  });
  let result;
  try {
    result = await lighthouse(url, {
      port: chrome.port,
      output: "json",
      onlyCategories: ["performance", "accessibility"],
      formFactor: "mobile",
      screenEmulation: { mobile: true, width: 390, height: 844, deviceScaleFactor: 2, disabled: false },
    });
  } finally {
    await chrome.kill();
  }

  const lhr = result?.lhr;
  if (!lhr) throw new Error("Lighthouse returned no result");
  await writeFile("lighthouse-report.json", JSON.stringify(lhr, null, 2));

  const lcp = lhr.audits["largest-contentful-paint"]?.numericValue ?? 0;
  const cls = lhr.audits["cumulative-layout-shift"]?.numericValue ?? 0;
  const tbt = lhr.audits["total-blocking-time"]?.numericValue ?? 0;
  const perf = lhr.categories.performance?.score ?? 0;

  console.log(JSON.stringify({
    performance: perf,
    lcpMs: Math.round(lcp),
    cls,
    tbtMs: Math.round(tbt),
  }, null, 2));

  if (lcp > 2500 || cls > 0.1) {
    process.exitCode = 1;
  }
} finally {
  preview?.kill("SIGTERM");
}
