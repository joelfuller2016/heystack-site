import { expect, test, type Page } from "@playwright/test";

async function fillStep1(page: Page, service = "Custom app") {
  await page.getByRole("checkbox", { name: service }).check();
  await page.getByRole("button", { name: "Next: your project" }).click();
}

async function fillStep2(page: Page) {
  await page.locator("#description").fill("We need a small internal dashboard that replaces a weekly spreadsheet.");
  await page.getByRole("button", { name: "Next: contact" }).click();
}

test("form validation shows inline errors and keeps the visitor on the step", async ({ page }) => {
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Next: your project" }).click();
  await expect(page.locator("#err-services")).toHaveText(/Pick at least one/);
  await expect(page.locator("#step-live")).toHaveText("Step 1 of 3");

  await fillStep1(page);
  await page.getByRole("button", { name: "Next: contact" }).click();
  await expect(page.locator("#err-description")).toHaveText(/sentence or two/);
  await expect(page.locator("#step-live")).toHaveText("Step 2 of 3");
});

test("Back keeps entered data", async ({ page }) => {
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await fillStep1(page, "Integration");
  await page.locator("#description").fill("Payroll export and scheduling do not talk to each other.");
  await page.locator("#budget").selectOption("$15k–50k");
  await page.getByRole("button", { name: "Next: contact" }).click();
  await page.locator("#name").fill("Dana Rivera");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.locator("#description")).toHaveValue(/Payroll export/);
  await expect(page.locator("#budget")).toHaveValue("$15k–50k");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("checkbox", { name: "Integration" })).toBeChecked();
});

test("Back to step 1 focuses the service legend", async ({ page }) => {
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await fillStep1(page);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.locator('[data-step="1"] legend')).toBeFocused();
  await expect(page.locator("#step-live")).toHaveText("Step 1 of 3");
});

test("client length limits match the estimate API", async ({ page }) => {
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await fillStep1(page);
  await page.locator("#description").evaluate((field) => {
    if (field instanceof HTMLTextAreaElement) field.value = "x".repeat(4001);
  });
  await page.getByRole("button", { name: "Next: contact" }).click();
  await expect(page.locator("#err-description")).toHaveText(/shorten the project description/);
  await expect(page.locator("#step-live")).toHaveText("Step 2 of 3");

  await page.locator("#description").fill("We need a small internal dashboard that replaces a weekly spreadsheet.");
  await page.getByRole("button", { name: "Next: contact" }).click();
  await page.locator("#name").evaluate((field) => {
    if (field instanceof HTMLInputElement) field.value = "D".repeat(121);
  });
  await page.locator("#email").fill("dana@example.com");
  await page.locator("#company").evaluate((field) => {
    if (field instanceof HTMLInputElement) field.value = "C".repeat(161);
  });
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.locator("#err-name")).toHaveText(/shorten your name/);
  await expect(page.locator("#err-company")).toHaveText(/shorten the company name/);
  await expect(page.locator("#step-live")).toHaveText("Step 3 of 3");
});

test("API 400 returns the visitor to the matching field", async ({ page }) => {
  await page.route("**/api/estimate", async (route) => {
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ ok: false, error: "Please shorten the project description." }),
    });
  });
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await fillStep1(page);
  await fillStep2(page);
  await page.locator("#name").fill("Dana Rivera");
  await page.locator("#email").fill("dana@example.com");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.locator("#err-description")).toHaveText("Please shorten the project description.");
  await expect(page.locator("#step-live")).toHaveText("Step 2 of 3");
  await expect(page.locator("#description")).toBeFocused();
  await expect(page.getByRole("heading", { name: "That didn't go through." })).toHaveCount(0);
});

test("Not sure yet is exclusive", async ({ page }) => {
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await page.getByRole("checkbox", { name: "Custom app" }).check();
  await page.getByRole("checkbox", { name: "AI & automation" }).check();
  await page.getByRole("checkbox", { name: "Not sure yet" }).check();
  await expect(page.getByRole("checkbox", { name: "Custom app" })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: "AI & automation" })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Not sure yet" })).toBeChecked();
  await page.getByRole("checkbox", { name: "IT consulting" }).check();
  await expect(page.getByRole("checkbox", { name: "Not sure yet" })).not.toBeChecked();
});

test("empty contact submit shows inline errors", async ({ page }) => {
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await fillStep1(page);
  await fillStep2(page);
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.locator("#err-name")).toHaveText(/Please enter your name/);
  await expect(page.locator("#err-email")).toHaveText(/email we can reply to/);
  await expect(page.locator("#name")).toBeFocused();
  await expect(page.locator("#step-live")).toHaveText("Step 3 of 3");
});

test("clipboard failure shows selectable details", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error("denied");
        },
      },
    });
  });
  await page.route("**/api/estimate", async (route) => {
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ ok: false }),
    });
  });
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await fillStep1(page);
  await fillStep2(page);
  await page.locator("#name").fill("Dana Rivera");
  await page.locator("#email").fill("dana@example.com");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "That didn't go through." })).toBeVisible();
  await page.getByRole("button", { name: "Copy your details" }).click();
  const details = page.locator("#estimate-copy-text");
  await expect(details).toBeVisible();
  await expect(details).toHaveValue(/Dana Rivera/);
  await expect(details).toHaveValue(/dana@example.com/);
  await expect(details).toBeFocused();
});

test("a second submit cannot replace a successful confirmation", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/estimate", async (route) => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (calls === 1) {
      await route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, accepted: true }),
      });
      return;
    }
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ ok: false }),
    });
  });
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await fillStep1(page);
  await fillStep2(page);
  await page.locator("#name").fill("Dana Rivera");
  await page.locator("#email").fill("dana@example.com");
  const send = page.getByRole("button", { name: "Send request" });
  await send.click();
  await send.click({ force: true });
  await expect(page.getByRole("heading", { name: "Found it. Your request is in." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "That didn't go through." })).toHaveCount(0);
  expect(calls).toBe(1);
});

test("a pending submit locks the form until the response arrives", async ({ page }) => {
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/estimate", async (route) => {
    await held;
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, accepted: true }),
    });
  });
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await fillStep1(page);
  await fillStep2(page);
  await page.locator("#name").fill("Dana Rivera");
  await page.locator("#email").fill("dana@example.com");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.locator("#name")).toBeDisabled();
  await expect(page.locator('[data-step="3"] [data-back]')).toBeDisabled();
  await page.locator("#name").fill("Edited while sending", { force: true });
  await expect(page.locator("#name")).toHaveValue("Dana Rivera");
  release?.();
  await expect(page.getByRole("heading", { name: "Found it. Your request is in." })).toBeVisible();
});

test("confirmation appears only after a real 202", async ({ page }) => {
  await page.route("**/api/estimate", async (route) => {
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, accepted: true }),
    });
  });
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await fillStep1(page);
  await fillStep2(page);
  await page.locator("#name").fill("Dana Rivera");
  await page.locator("#email").fill("dana@example.com");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Found it. Your request is in." })).toBeVisible();
});

test("failure shows retry and copy details, and a 200 is not treated as success", async ({ page }) => {
  await page.route("**/api/estimate", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await fillStep1(page);
  await fillStep2(page);
  await page.locator("#name").fill("Dana Rivera");
  await page.locator("#email").fill("dana@example.com");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Found it. Your request is in." })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "That didn't go through." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy your details" })).toBeVisible();
});

test("phone sticky bar leaves the how-we-work steps clear", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("#how .steps li").last().evaluate((step) => step.scrollIntoView({ block: "end", behavior: "instant" }));
  const bar = page.locator("#sticky-cta");
  await expect(bar).toBeVisible();
  // The default build has estimates closed, so the sticky bar links to the finds.
  await expect(bar.getByRole("link")).toHaveAttribute("href", "#finds");
  const clear = await page.evaluate(() => {
    const sticky = document.getElementById("sticky-cta");
    const last = document.querySelector("#how .steps li:last-child");
    if (!sticky || !last) return false;
    const barBox = sticky.getBoundingClientRect();
    const pad = Number.parseFloat(getComputedStyle(document.body).paddingBottom);
    window.scrollBy({ top: barBox.height + 24, behavior: "instant" });
    const stepBox = last.getBoundingClientRect();
    return pad >= barBox.height && stepBox.bottom <= barBox.top + 1;
  });
  expect(clear).toBe(true);
});

test("focusing the last estimate field leaves it above the sticky bar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await fillStep1(page);
  await fillStep2(page);
  await page.locator("#services").scrollIntoViewIfNeeded();
  const bar = page.locator("#sticky-cta");
  await expect(bar).toBeVisible();
  await expect.poll(async () => page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingBottom)).not.toBe("0px");
  await page.locator("#company").focus();
  await expect(page.locator("#company")).toBeFocused();
  await expect.poll(async () => page.evaluate(() => {
    const field = document.getElementById("company");
    const sticky = document.getElementById("sticky-cta");
    if (!field || !sticky) return false;
    const fieldBox = field.getBoundingClientRect();
    const barBox = sticky.getBoundingClientRect();
    const barVisible = !sticky.hidden && barBox.height > 0;
    const inView = fieldBox.top >= 0 && fieldBox.bottom <= window.innerHeight + 1;
    if (!inView) return false;
    if (!barVisible) return true;
    return fieldBox.bottom <= barBox.top + 1;
  })).toBe(true);
});

test("a touch swipe over the hero art scrolls the page", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const x = 190;
  const y = 600;
  const cdp = await context.newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x, y: y - 220 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(40);
});

test("the estimate starts and submits once, and each completed step reports once across Back and Next", async ({ page }) => {
  await page.route("**/api/estimate", (route) => route.fulfill({
    status: 202,
    json: { ok: true, accepted: true },
  }));
  await page.addInitScript(() => {
    const events: Array<{ name: string; step?: number }> = [];
    (window as unknown as { __tracks: typeof events }).__tracks = events;
    window.addEventListener("heystack:track", (event) => {
      const detail = (event as CustomEvent).detail as { name: string; step?: number };
      events.push({ name: detail.name, step: detail.step });
    });
  });
  await page.goto("http://127.0.0.1:4323/");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await fillStep1(page);
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Next: your project" }).click();
  await fillStep2(page);
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Next: contact" }).click();
  await page.locator("#name").fill("Dana Rivera");
  await page.locator("#email").fill("dana@example.com");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Found it. Your request is in." })).toBeVisible();

  const events = await page.evaluate(() => (window as unknown as { __tracks: Array<{ name: string; step?: number }> }).__tracks);
  expect(events.filter((event) => event.name === "step_complete").map((event) => event.step)).toEqual([1, 2, 3]);
  expect(events.filter((event) => event.name === "estimate_start")).toHaveLength(1);
  expect(events.filter((event) => event.name === "estimate_submit")).toHaveLength(1);
});

test("name field describes its error", async ({ page }) => {
  await page.goto("http://127.0.0.1:4323/");
  await expect(page.locator("#name")).toHaveAttribute("aria-describedby", "err-name");
});

test("phone menu opens, closes on Escape, and returns focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Menu", exact: true });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#site-menu").getByRole("link", { name: "The finds" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
});

test("open phone menu is opaque and locks body scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const panel = page.locator("#site-menu");
  await expect(panel).toBeVisible();
  const background = await panel.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(background).toBe("rgb(11, 11, 15)");
  await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
  await page.locator("#menu-scrim").click();
  await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
});

test("leaving the compact breakpoint closes the menu and releases tab", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveAttribute("aria-expanded", "true");
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(page.locator("#menu-toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
  await page.locator(".navcta").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator(".navcta")).not.toBeFocused();
  await expect(page.locator("#menu-toggle")).not.toBeFocused();
});

test("open menu traps tab, keeps links tall, and focuses the section heading", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const firstLink = page.locator("#site-menu a").first();
  await expect(firstLink).toBeFocused();
  const height = await firstLink.evaluate((link) => link.getBoundingClientRect().height);
  expect(height).toBeGreaterThanOrEqual(44);
  await page.locator("#site-menu a").last().focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Menu", exact: true })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("#site-menu a").last()).toBeFocused();
  const covered = await page.evaluate(() => {
    const hit = document.elementFromPoint(384, 1000);
    return hit?.id === "menu-scrim" || Boolean(hit?.closest("#site-menu, .nav"));
  });
  expect(covered).toBe(true);
  await page.locator("#site-menu").getByRole("link", { name: "Services" }).click();
  await expect(page.locator("#h-svc")).toBeFocused();
  await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveAttribute("aria-expanded", "false");
});

test("closed estimates page has no submit path or email address", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What are you hunting for?" })).toBeVisible();
  await expect(page.locator("#estimate-card")).toContainText("Estimates opening soon");
  await expect(page.locator("#estimate-form")).toHaveCount(0);
  await expect(page.locator('button[type="submit"]')).toHaveCount(0);
  await expect(page.locator('input[type="email"]')).toHaveCount(0);
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  expect(text).not.toContain("Found it. Your request is in.");
});

test("canonical link and website JSON-LD point at heystack.studio", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://heystack.studio/");
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", "https://heystack.studio/");
  const jsonLd = await page.locator('script[type="application/ld+json"]').textContent();
  expect(JSON.parse(jsonLd ?? "{}")).toMatchObject({
    "@type": "WebSite",
    name: "Heystack",
    url: "https://heystack.studio",
  });
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  const headers = await page.request.get("/_headers");
  expect(headers.ok()).toBe(true);
  const noindexScopes: string[] = [];
  let scope = "";
  for (const line of (await headers.text()).split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(line)) scope = line.trim();
    else if (/^\s*X-Robots-Tag:.*\bnoindex\b/i.test(line)) noindexScopes.push(scope);
  }
  expect(noindexScopes.sort()).toEqual(["https://:project.pages.dev/*", "https://:version.:project.pages.dev/*"]);
  const robots = await page.request.get("/robots.txt");
  expect(await robots.text()).toContain("Sitemap: https://heystack.studio/sitemap-index.xml");
  const sitemap = await page.request.get("/sitemap-index.xml");
  expect(await sitemap.text()).toContain("https://heystack.studio/");
});
