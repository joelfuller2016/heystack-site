import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function fillStep1(page: import("@playwright/test").Page, service = "Custom app") {
  await page.getByRole("checkbox", { name: service }).check();
  await page.getByRole("button", { name: "Next: your project" }).click();
}

async function fillStep2(page: import("@playwright/test").Page) {
  await page.locator("#description").fill("We need a small internal dashboard that replaces a weekly spreadsheet.");
  await page.getByRole("button", { name: "Next: contact" }).click();
}

test("rendered page has no TODO-JOEL or PLACEHOLDER text", async ({ page }) => {
  await page.goto("/");
  const text = await page.locator("body").innerText();
  expect(text).not.toContain("TODO-JOEL");
  expect(text).not.toContain("PLACEHOLDER");
  expect(text).not.toContain("Placeholder");
  await expect(page.locator("#cases")).toHaveCount(0);
  await expect(page.getByText("Reply within 1 business day")).toHaveCount(0);
  await expect(page.getByText("quotes@heystack.studio")).toHaveCount(0);
  await expect(page.getByText("hello@heystack.studio")).toHaveCount(0);
});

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

test("reduced motion uses the static revealed hero", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("#hero")).toHaveClass(/is-revealed/);
  await expect(page.locator("#filaments")).toBeHidden();
  await expect(page.locator("#reveal-toggle")).toBeHidden();
  await expect(page.locator(".ring")).toBeHidden();
  await expect(page.getByRole("heading", { name: /Pull back the noise/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Estimates opening soon" }).first()).toBeVisible();
});

test("keyboard can reveal and reset the hero", async ({ page }) => {
  await page.goto("/");
  const toggle = page.locator("#reveal-toggle");
  await toggle.focus();
  await expect(toggle).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(toggle).toHaveText("Reset");
  await page.keyboard.press("ArrowLeft");
  await expect(toggle).toHaveText("Reveal the build");
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveText("Reset");
});

test("hero pull dims the pearl, then a full reveal clears it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const art = page.locator(".hero-art img");
  await expect.poll(async () => page.locator("#hero").evaluate((el) => Number.parseFloat(getComputedStyle(el).getPropertyValue("--pull")))).toBeLessThan(0.4);
  const before = await art.evaluate((img) => getComputedStyle(img).filter);
  const beforeBrightness = Number.parseFloat(before.match(/brightness\(([0-9.]+)\)/)?.[1] ?? "1");
  expect(beforeBrightness).toBeLessThan(0.7);

  await page.getByRole("button", { name: "Reveal the build" }).click();
  await expect(page.locator("#reveal-toggle")).toHaveText("Reset");
  await expect.poll(async () => page.locator("#hero").evaluate((el) => Number.parseFloat(getComputedStyle(el).getPropertyValue("--pull")))).toBeGreaterThan(0.98);
  const after = await art.evaluate((img) => getComputedStyle(img).filter);
  const afterBrightness = after === "none" ? 1 : Number.parseFloat(after.match(/brightness\(([0-9.]+)\)/)?.[1] ?? "0");
  expect(afterBrightness).toBeGreaterThan(0.98);
});

test("pointercancel after crossing the reveal threshold completes the reveal", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("#filaments")).toBeVisible();
  await page.waitForTimeout(1600);
  const canvas = page.locator("#filaments");
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  const x = (box?.x ?? 0) + (box?.width ?? 0) * 0.72;
  const y = (box?.y ?? 0) + (box?.height ?? 0) * 0.52;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80, y, { steps: 6 });
  await expect.poll(async () => page.locator("#hero").evaluate((el) => Number.parseFloat(getComputedStyle(el).getPropertyValue("--pull")))).toBeGreaterThanOrEqual(0.4);
  await canvas.dispatchEvent("pointercancel", { clientX: x + 80, clientY: y, pointerId: 1, bubbles: true });
  await expect(page.locator("#reveal-toggle")).toHaveText("Reset");
  await expect.poll(async () => page.locator("#hero").evaluate((el) => Number.parseFloat(getComputedStyle(el).getPropertyValue("--pull")))).toBeGreaterThan(0.98);
  await page.mouse.up();
});

test("pointercancel on a press does not reveal the hero", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("#filaments")).toBeVisible();
  await page.waitForTimeout(1600);
  const canvas = page.locator("#filaments");
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  const x = (box?.x ?? 0) + (box?.width ?? 0) * 0.72;
  const y = (box?.y ?? 0) + (box?.height ?? 0) * 0.52;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await canvas.dispatchEvent("pointercancel", { clientX: x, clientY: y, pointerId: 1, bubbles: true });
  await expect(page.locator("#reveal-toggle")).toHaveText("Reveal the build");
  await expect.poll(async () => page.locator("#hero").evaluate((el) => Number.parseFloat(getComputedStyle(el).getPropertyValue("--pull")))).toBeLessThan(0.4);
  await page.mouse.up();
});

test("a short hero drag springs back below the reveal threshold", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("#filaments")).toBeVisible();
  await page.waitForTimeout(1600);
  const canvas = page.locator("#filaments");
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  const x = (box?.x ?? 0) + (box?.width ?? 0) * 0.72;
  const y = (box?.y ?? 0) + (box?.height ?? 0) * 0.52;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 18, y, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator("#reveal-toggle")).toHaveText("Reveal the build");
  await expect.poll(async () => page.locator("#hero").evaluate((el) => Number.parseFloat(getComputedStyle(el).getPropertyValue("--pull")))).toBeLessThan(0.4);
});

test("phone sticky bar leaves the how-we-work steps clear", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("#how .steps li").last().scrollIntoViewIfNeeded();
  const bar = page.locator("#sticky-cta");
  await expect(bar).toBeVisible();
  await expect(bar.getByRole("link", { name: "See what we build" })).toHaveAttribute("href", "#build");
  await expect(page.locator("body")).toHaveClass(/has-sticky-cta/);
  const clear = await page.evaluate(() => {
    const sticky = document.getElementById("sticky-cta");
    const last = document.querySelector("#how .steps li:last-child");
    if (!sticky || !last) return false;
    const barBox = sticky.getBoundingClientRect();
    const pad = Number.parseFloat(getComputedStyle(document.body).paddingBottom);
    window.scrollBy(0, barBox.height + 24);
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
    const barVisible = !sticky.hasAttribute("hidden") && sticky.classList.contains("is-visible");
    const inView = fieldBox.top >= 0 && fieldBox.bottom <= window.innerHeight + 1;
    if (!inView) return false;
    if (!barVisible) return true;
    return fieldBox.bottom <= barBox.top + 1;
  })).toBe(true);
});

test("sticky bar shows after the hero and hides on what we build while estimates are closed", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const bar = page.locator("#sticky-cta");
  await expect(bar).not.toHaveClass(/is-visible/);
  await page.locator("#services").scrollIntoViewIfNeeded();
  await expect(bar).toHaveClass(/is-visible/);
  await expect(bar.getByRole("link", { name: "See what we build" })).toHaveAttribute("href", "#build");
  await page.locator("#build").scrollIntoViewIfNeeded();
  await expect(bar).not.toHaveClass(/is-visible/);
});

test("closed sticky bar hides while the estimate section is in view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const bar = page.locator("#sticky-cta");
  await page.locator("#how").scrollIntoViewIfNeeded();
  await expect(bar).toHaveClass(/is-visible/);
  await expect(bar.getByRole("link", { name: "See what we build" })).toBeVisible();
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await expect(bar).not.toHaveClass(/is-visible/);
  await expect(bar).toBeHidden();
});

test("phone hero CTAs stay at least 16px above the nest", async ({ page }) => {
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(async () => page.locator("#hero").getAttribute("data-pearl-y")).not.toBeNull();
    const gap = await page.evaluate(() => {
      const ctas = document.querySelector(".ctas");
      const img = document.querySelector(".hero-art img");
      const hero = document.getElementById("hero");
      if (!(ctas instanceof HTMLElement) || !(img instanceof HTMLImageElement) || !hero) return -1;
      const phone = img.currentSrc.includes("pull-phone");
      const sourceW = Number(phone ? img.dataset.pearlPhoneW : img.dataset.pearlDesktopW);
      const sourceH = Number(phone ? img.dataset.pearlPhoneH : img.dataset.pearlDesktopH);
      const artY = Number(phone ? img.dataset.pearlPhoneY : img.dataset.pearlDesktopY);
      const artR = Number(phone ? img.dataset.pearlPhoneR : img.dataset.pearlDesktopR);
      const rect = img.getBoundingClientRect();
      const scale = Math.max(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const position = getComputedStyle(img).objectPosition.split(/\s+/);
      const posY = Number.parseFloat(position[1] ?? position[0] ?? "50") / 100;
      const pearlY = rect.top + (rect.height - drawH) * posY + (artY / sourceH) * drawH;
      const nestTop = pearlY - artR * (drawW / sourceW);
      return nestTop - ctas.getBoundingClientRect().bottom;
    });
    expect(gap, `CTA clearance at ${width}px`).toBeGreaterThanOrEqual(16);
  }
});

test("open estimates keep the sticky estimate bar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("http://127.0.0.1:4323/");
  const bar = page.locator("#sticky-cta");
  await page.locator("#services").scrollIntoViewIfNeeded();
  await expect(bar).toHaveClass(/is-visible/);
  await expect(bar.getByRole("link", { name: "Get a free estimate" })).toHaveAttribute("href", "#estimate");
  await page.locator("#estimate").scrollIntoViewIfNeeded();
  await expect(bar).not.toHaveClass(/is-visible/);
  await expect(page.getByRole("link", { name: "Get a free estimate" }).first()).toBeVisible();
});

test("phone drag on the pearl reaches the hero canvas", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const hit = await page.evaluate(() => {
    const hero = document.getElementById("hero");
    const pearlX = Number(hero?.dataset.pearlX ?? 0);
    const pearlY = Number(hero?.dataset.pearlY ?? 0);
    return document.elementFromPoint(pearlX, pearlY)?.id ?? "";
  });
  expect(hit).toBe("filaments");
  await page.getByRole("link", { name: "Estimates opening soon" }).first().click();
  await expect(page.locator("#estimate")).toBeInViewport();
});

test("vertical touch scroll is not blocked by the hero canvas", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const canvas = page.locator("#filaments");
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
  const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;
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

test("auto partial reveal does not fire hero_reveal", async ({ page }) => {
  await page.addInitScript(() => {
    const events: Array<{ name: string; via?: string }> = [];
    (window as unknown as { __tracks: typeof events }).__tracks = events;
    window.addEventListener("heystack:track", (event) => {
      const detail = (event as CustomEvent).detail as { name: string; via?: string };
      events.push({ name: detail.name, via: detail.via });
    });
  });
  await page.goto("/");
  await page.waitForTimeout(1600);
  const autoReveals = await page.evaluate(() =>
    (window as unknown as { __tracks: Array<{ name: string; via?: string }> }).__tracks.filter(
      (event) => event.name === "hero_reveal",
    ),
  );
  expect(autoReveals).toEqual([]);

  await page.getByRole("button", { name: "Reveal the build" }).click();
  const toggleReveals = await page.evaluate(() =>
    (window as unknown as { __tracks: Array<{ name: string; via?: string }> }).__tracks.filter(
      (event) => event.name === "hero_reveal",
    ),
  );
  expect(toggleReveals).toEqual([{ name: "hero_reveal", via: "toggle" }]);
});

test("step_complete fires once per step per session", async ({ page }) => {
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

  const steps = await page.evaluate(() =>
    (window as unknown as { __tracks: Array<{ name: string; step?: number }> }).__tracks
      .filter((event) => event.name === "step_complete")
      .map((event) => event.step),
  );
  expect(steps).toEqual([1, 2]);
});

test("768px uses the compact nav and keeps the drag cue off the headline", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/");
  await expect(page.locator(".links")).toBeHidden();
  await expect(page.locator(".navcta")).toBeHidden();
  await expect(page.getByRole("link", { name: "Estimates opening soon" })).toBeVisible();

  const overlap = await page.evaluate(() => {
    const cue = document.querySelector(".ring span");
    const headline = document.querySelector("h1");
    if (!(cue instanceof HTMLElement) || !(headline instanceof HTMLElement)) return true;
    const a = cue.getBoundingClientRect();
    const b = headline.getBoundingClientRect();
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  });
  expect(overlap).toBe(false);
});

test("desktop headline wraps to three lines", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const lines = await page.locator("h1").evaluate((heading) => {
    const style = getComputedStyle(heading);
    const lineHeight = Number.parseFloat(style.lineHeight);
    return Math.round(heading.getBoundingClientRect().height / lineHeight);
  });
  expect(lines).toBe(3);
});

test("name field describes its error", async ({ page }) => {
  await page.goto("http://127.0.0.1:4323/");
  await expect(page.locator("#name")).toHaveAttribute("aria-describedby", "err-name");
});

test("phone menu includes the estimates link", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const estimateLink = page.locator("#site-menu").getByRole("link", { name: "Estimates opening soon" });
  await expect(estimateLink).toBeVisible();
  await expect(estimateLink).toHaveAttribute("href", "#estimate");
  await estimateLink.click();
  await expect(page.locator("#h-est")).toBeFocused();
  await expect(page.locator("#estimate")).toBeInViewport();
});

test("phone menu opens, closes on Escape, and returns focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Menu", exact: true });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("link", { name: "Services" }).first()).toBeFocused();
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

test("a short horizontal drag resumes an interrupted hero reveal", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("#filaments")).toBeVisible();
  await page.getByRole("button", { name: "Reveal the build" }).click();
  const canvas = page.locator("#filaments");
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  const x = (box?.x ?? 0) + (box?.width ?? 0) * 0.72;
  const y = (box?.y ?? 0) + (box?.height ?? 0) * 0.52;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 24, y, { steps: 3 });
  await page.mouse.up();
  await expect.poll(async () => page.locator("#hero").evaluate((el) => Number.parseFloat(getComputedStyle(el).getPropertyValue("--pull")))).toBeGreaterThan(0.98);
  await expect(page.getByRole("button", { name: "Reset" })).toBeVisible();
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

test("a vertical drag resumes an interrupted hero reveal", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("#filaments")).toBeVisible();
  await page.getByRole("button", { name: "Reveal the build" }).click();
  const canvas = page.locator("#filaments");
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  const x = (box?.x ?? 0) + (box?.width ?? 0) * 0.72;
  const y = (box?.y ?? 0) + (box?.height ?? 0) * 0.52;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 48, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => page.locator("#hero").evaluate((el) => Number.parseFloat(getComputedStyle(el).getPropertyValue("--pull")))).toBeGreaterThan(0.98);
});

test("filament fallback still runs when the hero art fails to load", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/art/**", (route) => route.abort());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("#filaments")).toBeVisible();
  await page.setViewportSize({ width: 800, height: 700 });
  await page.waitForTimeout(300);
  expect(errors).toEqual([]);
});

test("veil center matches the mapped pearl at tablet and desktop widths", async ({ page }) => {
  for (const width of [768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect.poll(async () => page.locator("#hero").getAttribute("data-pearl-x")).not.toBeNull();
    const delta = await page.evaluate(() => {
      const img = document.querySelector(".hero-art img");
      const veil = document.querySelector(".pearl-dim");
      if (!(img instanceof HTMLImageElement) || !veil) return 999;
      const phone = img.currentSrc.includes("pull-phone");
      const sourceW = Number(phone ? img.dataset.pearlPhoneW : img.dataset.pearlDesktopW);
      const sourceH = Number(phone ? img.dataset.pearlPhoneH : img.dataset.pearlDesktopH);
      const artX = Number(phone ? img.dataset.pearlPhoneX : img.dataset.pearlDesktopX);
      const artY = Number(phone ? img.dataset.pearlPhoneY : img.dataset.pearlDesktopY);
      const rect = img.getBoundingClientRect();
      const scale = Math.max(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const position = getComputedStyle(img).objectPosition.split(/\s+/);
      const posX = Number.parseFloat(position[0] ?? "50") / 100;
      const posY = Number.parseFloat(position[1] ?? position[0] ?? "50") / 100;
      const mappedX = rect.left + (rect.width - drawW) * posX + (artX / sourceW) * drawW;
      const mappedY = rect.top + (rect.height - drawH) * posY + (artY / sourceH) * drawH;
      const box = veil.getBoundingClientRect();
      return Math.hypot(box.left + box.width / 2 - mappedX, box.top + box.height / 2 - mappedY);
    });
    expect(delta, `veil offset at ${width}px`).toBeLessThanOrEqual(4);
  }
});

test("open menu traps tab, keeps links tall, and focuses the section heading", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const services = page.locator("#site-menu a").first();
  await expect(services).toBeFocused();
  const height = await services.evaluate((link) => link.getBoundingClientRect().height);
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
  await expect(page.getByRole("heading", { name: "Estimates opening soon." })).toBeVisible();
  await expect(page.locator("#estimate-card")).toContainText("When requests open, you can tell us what you're looking for right here.");
  await expect(page.locator("#estimate-card")).not.toContainText("Estimates opening soon");
  await expect(page.locator("#estimate-form")).toHaveCount(0);
  await expect(page.locator('button[type="submit"]')).toHaveCount(0);
  await expect(page.locator('input[type="email"]')).toHaveCount(0);
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  expect(text).not.toContain("Found it. Your request is in.");
  await expect(page.locator(".ctas").getByRole("link", { name: "See what we build" })).toHaveAttribute("href", "#build");
  await expect(page.locator(".ctas").getByRole("link", { name: "Estimates opening soon" })).toHaveAttribute("href", "#estimate");
  await page.locator(".ctas").getByRole("link", { name: "See what we build" }).click();
  await expect(page.locator("#build")).toBeInViewport();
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
  const robots = await page.request.get("/robots.txt");
  expect(await robots.text()).toContain("Sitemap: https://heystack.studio/sitemap-index.xml");
  const sitemap = await page.request.get("/sitemap-index.xml");
  expect(await sitemap.text()).toContain("https://heystack.studio/");
});

test("axe has zero violations on the home page", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
