import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: "http://127.0.0.1:4321",
    trace: "on-first-retry",
  },
  webServer: [
    {
      command: "npm run build && npm run preview -- --ignore-lock",
      env: { PUBLIC_ESTIMATES_OPEN: "false" },
      url: "http://127.0.0.1:4321",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: "npx astro build --outDir dist-estimates-open && npx astro preview --outDir dist-estimates-open --host 127.0.0.1 --port 4323 --ignore-lock",
      env: { PUBLIC_ESTIMATES_OPEN: "true" },
      url: "http://127.0.0.1:4323",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
});
