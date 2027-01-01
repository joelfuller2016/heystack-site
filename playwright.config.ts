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
      command: "npm run build && npm run preview",
      url: "http://127.0.0.1:4321",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: "PUBLIC_ESTIMATES_OPEN=true npx astro build --outDir dist-estimates-open && python3 -m http.server 4323 --bind 127.0.0.1 --directory dist-estimates-open",
      url: "http://127.0.0.1:4323",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
});
