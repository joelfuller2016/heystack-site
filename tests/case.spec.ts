import { expect, test, type Page } from "@playwright/test";

interface Metric {
  name: string;
  source?: string;
  location?: string;
}

declare global {
  interface Window {
    recordedMetrics: Metric[];
    revealAnimations: Record<string, { duration: number; opacity: number[] }>;
  }
}

async function recordMetrics(page: Page) {
  await page.addInitScript(() => {
    window.recordedMetrics = [];
    window.addEventListener("heystack:track", (event) => {
      window.recordedMetrics.push((event as CustomEvent<Metric>).detail);
    });
  });
}

function metrics(page: Page, name: string) {
  return page.evaluate((name) => window.recordedMetrics.filter((event) => event.name === name), name);
}

for (const [state, url] of [["closed", "/"], ["open", "http://127.0.0.1:4323/"]]) {
  test(`the ${state} build has no example labels or unconfirmed copy`, async ({ page }) => {
    await page.goto(url);
    // Include hidden form steps and disclosure content as well as the first viewport.
    await expect(page.locator("body")).not.toContainText(/\bEXAMPLE\b|TODO-JOEL|PLACEHOLDER/i);
    await expect(page).not.toHaveTitle(/EXAMPLE/i);
    for (const text of ["Reply within 1 business day", "quotes@heystack.studio", "hello@heystack.studio"]) {
      await expect(page.getByText(text)).toHaveCount(0);
    }
  });

  test(`estimate links land on the ${state} section and report the actual source once`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await recordMetrics(page);
    await page.goto(url);

    const next = page.locator("#case article").nth(1);
    if (state === "closed") {
      const chip = next.locator(".case-status");
      await expect(chip).toBeVisible();
      await expect(chip).toContainText("In the works");
      await expect(chip).toHaveCSS("border-top-width", "0px");
      await expect(next.locator(".case-status-note")).toHaveText("We're building the next find now.");
      await expect(next.locator("a, button")).toHaveCount(0);
    } else {
      const link = next.getByRole("link", { name: "Tell us what you're looking for" });
      await page.locator("#kanbanflow-toggle").focus();
      await page.keyboard.press("Tab");
      await expect(link).toBeFocused();
      await expect(link).toHaveCSS("outline-style", "solid");
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.keyboard.press("Enter");
      await expect(page.locator("#estimate-form")).toBeInViewport();
      expect(await metrics(page, "estimate_click")).toEqual([{ name: "estimate_click", source: "case_slot02" }]);
    }

    const clicks = [
      { source: "hero", link: page.locator(".ctas").getByRole("link", { name: "Start an estimate" }) },
      { source: "nav", link: page.locator("#site-menu").getByRole("link", { name: "Estimate", exact: true }) },
      { source: "nav", link: page.locator(".navcta") },
      { source: "case_slot03", link: page.locator("#case article").nth(2).getByRole("link") },
      { source: "footer", link: page.locator("footer").getByRole("link", { name: /estimate/i }) },
    ];
    const expected: string[] = state === "open" ? ["case_slot02"] : [];
    const estimate = page.locator("#estimate");
    const destination = state === "open" ? page.locator("#estimate-form") : estimate.getByText(/Estimates opening soon/i).first();
    for (const { source, link } of clicks) {
      await expect(link).toHaveAttribute("href", "#estimate");
      await link.click();
      await expect(estimate).toBeInViewport();
      await expect(destination).toBeInViewport();
      expected.push(source);
      expect((await metrics(page, "estimate_click")).map((event) => event.source)).toEqual(expected);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.locator("#site-menu").getByRole("link", { name: "Estimate", exact: true }).click();
    await expect(page.locator("#h-est")).toBeFocused();
    await expect(destination).toBeInViewport();
    expected.push("nav");

    const sticky = page.locator("#sticky-cta");
    await expect(sticky).toBeHidden();
    await page.locator("#services h2").scrollIntoViewIfNeeded();
    await expect(sticky).toBeInViewport();
    const stickyLink = sticky.getByRole("link");
    if (state === "open") {
      await expect(stickyLink).toHaveText("Start an estimate");
      await expect(stickyLink).toHaveAttribute("href", "#estimate");
      await stickyLink.click();
      await expect(estimate).toBeInViewport();
      await expect(destination).toBeInViewport();
      await expect(sticky).toBeHidden();
      expected.push("sticky");
      expect((await metrics(page, "estimate_click")).map((event) => event.source)).toEqual(expected);
      expect((await metrics(page, "cta_click")).map((event) => event.location)).toEqual(expected);
    } else {
      // Estimates are closed, so the sticky bar offers the finds and sends no estimate_click.
      await expect(stickyLink).toHaveText("See the finds");
      await expect(stickyLink).toHaveAttribute("href", "#finds");
      await stickyLink.click();
      await expect(page.locator("#finds h2")).toBeInViewport();
      expect((await metrics(page, "estimate_click")).map((event) => event.source)).toEqual(expected);
      expect((await metrics(page, "cta_click")).map((event) => event.location)).toEqual([...expected, "sticky"]);
    }
  });
}

test("the page introduces the studio, the three finds, five services and four steps", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The needle in your heystack.");
  await expect(page.locator("#site-menu a")).toHaveText(["The finds", "Services", "How we work", "Estimate"]);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    /Every build is a needle someone was hunting for/,
    /The needles we find for businesses/,
    /How a find happens/,
    /What are you hunting for\?/,
  ]);
  const finds = page.locator("#case article");
  await expect(finds.getByRole("heading")).toHaveText(["KanbanFlow", /Next find in the works/, /This one could be yours/]);
  await expect(finds.nth(0)).toContainText(/Find No\. 01/i);
  await expect(finds.nth(0).getByText("Live", { exact: true })).toBeVisible();
  await expect(finds.nth(1)).toContainText(/Find No\. 02/i);
  await expect(finds.nth(2)).toContainText(/Find No\. 03/i);
  await expect(page.locator("#services ol > li h3")).toHaveText([
    "Custom software & .NET", "AI that earns its keep", "Azure cloud & DevOps", "Systems integrations", "IT consulting",
  ]);
  await expect(page.locator("#how ol > li")).toHaveCount(4);

  const primary = page.locator(".ctas").getByRole("link", { name: "See the finds" });
  await expect(primary).toHaveAttribute("href", "#finds");
  await primary.click();
  await expect(page.locator("#finds h2")).toBeInViewport();
  await page.getByRole("link", { name: /Find No\. 01.*KanbanFlow/i }).click();
  await expect(page.locator("#find-01")).toBeInViewport();
  await expect(page.locator("#find-01")).toBeFocused();
});

for (const width of [360, 390, 430]) {
  test(`hero buttons clear the phone artwork by at least 16px at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const art = page.locator(".hero-art img");
    await art.evaluate((img: HTMLImageElement) => img.decode());
    expect(await art.evaluate((img: HTMLImageElement) => img.currentSrc)).toMatch(/needle-phone.*\.(avif|webp)$/);
    const buttons = page.locator(".ctas a");
    await expect(buttons).toHaveCount(2);
    const artTop = await art.evaluate((img) => img.getBoundingClientRect().top);
    const lastButtonBottom = await buttons.evaluateAll((links) => Math.max(...links.map((link) => link.getBoundingClientRect().bottom)));
    expect(artTop - lastButtonBottom).toBeGreaterThanOrEqual(16);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    const subline = await page.locator(".hcopy .sub").innerText();
    for (const service of [/\.NET/i, /\bAI\b/i, /Azure/i, /DevOps/i, /integrations/i, /IT consulting/i]) {
      expect(subline).toMatch(service);
    }
  });
}

test("the desktop loads an optimized needle and the hero still works if art is unavailable", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const art = page.locator(".hero-art img");
  await art.evaluate((img: HTMLImageElement) => img.decode());
  expect(await art.evaluate((img: HTMLImageElement) => img.currentSrc)).toMatch(/needle-desktop.*\.(avif|webp)$/);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/art/**", (route) => route.abort());
  await page.reload();
  await page.locator(".ctas").getByRole("link", { name: "See the finds" }).click();
  await expect(page.locator("#finds h2")).toBeInViewport();
  expect(errors).toEqual([]);
});

test("reduced motion immediately shows the find and places the needle before scrolling", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await recordMetrics(page);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  // Read a snapshot at DOM readiness, without an assertion retry that could mask a delayed reveal.
  const initial = await page.evaluate(() => ({
    veilOpacity: getComputedStyle(document.querySelector(".veil")!).opacity,
    tagOpacity: getComputedStyle(document.querySelector("#tag")!).opacity,
    needleTransform: getComputedStyle(document.querySelector("#find-01 .pin svg")!).transform,
    animated: Array.from(document.querySelectorAll(".glint, .veil, #tag")).some((el) => el.getAnimations().length > 0),
  }));
  expect(initial).toEqual({ veilOpacity: "0", tagOpacity: "1", needleTransform: "none", animated: false });
  expect(await metrics(page, "case_in_view")).toHaveLength(0);
  await page.locator("#case").scrollIntoViewIfNeeded();
  await expect.poll(() => metrics(page, "case_in_view")).toHaveLength(1);
});

test("the initial glint and hay reveal finish in about 900ms", async ({ page }) => {
  await page.addInitScript(() => {
    window.revealAnimations = {};
    document.addEventListener("animationstart", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.matches(".glint, .veil")) return;
      const effect = target.getAnimations()[0]?.effect;
      if (!(effect instanceof KeyframeEffect)) return;
      window.revealAnimations[target.className] = {
        duration: Number(effect.getComputedTiming().duration),
        opacity: effect.getKeyframes().map((frame) => Number(frame.opacity)),
      };
    });
  });
  await page.goto("/");
  await expect(page.locator("#tag")).toHaveCSS("opacity", "1");
  const { glint, veil } = await page.evaluate(() => window.revealAnimations);
  expect(glint.opacity).toContain(1);
  expect(glint.duration).toBeLessThan(veil.duration);
  expect(veil.duration).toBeGreaterThanOrEqual(750);
  expect(veil.duration).toBeLessThanOrEqual(1100);
  expect(veil.opacity[0]).toBe(1);
  expect(veil.opacity.at(-1)).toBe(0);
  await expect(page.locator(".veil")).toHaveCSS("opacity", "0");
  await expect(page.locator(".glint")).toHaveCSS("opacity", "0");
});

test("the glint stays on the photographed needle eye and its tag stays inside the viewport", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [360, 390, 430, 640, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const print = await page.locator(".hero-art img").boundingBox();
    const glint = await page.locator(".glint").boundingBox();
    const tag = await page.locator("#tag").boundingBox();
    if (!print || !glint || !tag) throw new Error(`Missing hero artwork at ${width}px`);
    // Coordinates of the eye in the supplied desktop image and the cropped phone image.
    const x = width <= 640 ? 406 / 720 : 1204 / 1600;
    const y = width <= 640 ? 180 / 768 : 319 / 900;
    const eyeX = print.x + x * print.width;
    const eyeY = print.y + y * print.height;
    expect(Math.abs(glint.x + glint.width / 2 - eyeX)).toBeLessThan(2);
    expect(Math.abs(glint.y + glint.height / 2 - eyeY)).toBeLessThan(2);
    if (width <= 640) {
      expect(print.width).toBeGreaterThanOrEqual(width * 1.2);
      expect(glint.width).toBeGreaterThanOrEqual(80);
      // On phones the tag sits below the glint so it does not cover the glint's rays.
      expect(tag.y).toBeGreaterThanOrEqual(glint.y + glint.height);
    } else {
      expect(Math.abs(tag.y + tag.height / 2 - eyeY)).toBeLessThan(5);
    }
    expect(tag.x).toBeGreaterThanOrEqual(0);
    expect(tag.x + tag.width).toBeLessThanOrEqual(width);
  }
});

test("slot 01 slides into its pin on first view and stays placed on return", async ({ page }) => {
  await recordMetrics(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const needle = page.locator("#find-01 .pin svg");
  const pin = page.locator("#find-01 .pin");
  expect(await needle.evaluate((svg) => svg.getBoundingClientRect().right)).toBeLessThanOrEqual(
    await pin.evaluate((el) => el.getBoundingClientRect().left),
  );
  expect(await metrics(page, "case_in_view")).toHaveLength(0);
  await page.locator("#case").scrollIntoViewIfNeeded();
  await expect(needle).toHaveCSS("transform", "none");
  const visibleWidth = await needle.evaluate((svg) => {
    const slot = svg.parentElement!.getBoundingClientRect();
    const bounds = svg.getBoundingClientRect();
    return Math.min(slot.right, bounds.right) - Math.max(slot.left, bounds.left);
  });
  expect(visibleWidth).toBeGreaterThan(100);
  await expect.poll(() => metrics(page, "case_in_view")).toHaveLength(1);
  await page.locator("h1").scrollIntoViewIfNeeded();
  await expect(pin).not.toBeInViewport();
  await page.locator("#case").scrollIntoViewIfNeeded();
  await expect(pin).toBeInViewport();
  await expect(needle).toHaveCSS("transform", "none");
  expect(await metrics(page, "case_in_view")).toHaveLength(1);
});

test("the KanbanFlow disclosure is keyboard reachable and records one event per activation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await recordMetrics(page);
  await page.goto("/");
  const card = page.locator("#find-01");
  await expect(card.getByRole("link")).toHaveCount(0);
  await expect(page.locator('a[href*="kanbanflow" i]')).toHaveCount(0);
  const toggle = card.getByRole("button", { name: "How it works" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  const details = page.locator("#" + await toggle.getAttribute("aria-controls"));
  await expect(details).toBeHidden();
  await page.getByRole("link", { name: /Find No\. 01.*KanbanFlow/i }).click();
  await page.keyboard.press("Tab");
  await expect(toggle).toBeFocused();
  expect(await toggle.evaluate((button) => {
    const style = getComputedStyle(button);
    return button.matches(":focus-visible") && style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
  })).toBe(true);
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(details).toBeVisible();
  await expect(details.getByRole("listitem")).toHaveText([
    "Every task on one board, from to-do to done.",
    "See who has each task at a glance.",
    "Each task keeps its history, so nothing gets lost.",
  ]);
  expect(await metrics(page, "kanbanflow_card_click")).toHaveLength(1);
  await page.keyboard.press("Space");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(details).toBeHidden();
  // Only the first open per page view is counted; closing and reopening add nothing.
  expect(await metrics(page, "kanbanflow_card_click")).toHaveLength(1);
  await toggle.click();
  await expect(details).toBeVisible();
  await toggle.click();
  await expect(details).toBeHidden();
  expect(await metrics(page, "kanbanflow_card_click")).toEqual([{ name: "kanbanflow_card_click", expanded: true }]);
});

test("a short phone viewport places the needle when the first slot comes into view", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 480 });
  await recordMetrics(page);
  await page.goto("/");
  const pin = page.locator("#find-01 .pin");
  const needle = pin.locator("svg");
  await expect(needle).not.toHaveCSS("transform", "none");
  // Expose the top of the case only. On a short screen most of the cabinet is still below the fold.
  await pin.evaluate((el) => {
    const top = window.scrollY + el.getBoundingClientRect().bottom - window.innerHeight + 4;
    window.scrollTo({ top, behavior: "instant" });
  });
  await expect(pin).toBeInViewport({ ratio: 0.95 });
  await expect(page.locator("#case article").last()).not.toBeInViewport();
  await expect(needle).toHaveCSS("transform", "none");
  expect(await metrics(page, "case_in_view")).toHaveLength(1);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 360, height: 640 } });

  test("the compact nav, KanbanFlow details and estimate destination remain usable", async ({ page }) => {
    await page.goto("/");
    const links = page.locator("#site-menu");
    await expect(links.getByRole("link")).toHaveCount(4);
    await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveCount(0);
    const nav = await page.locator("nav").boundingBox();
    const eyebrow = await page.locator(".hcopy .eyebrow").boundingBox();
    if (!nav || !eyebrow) throw new Error("Missing navigation or hero copy");
    expect(eyebrow.y).toBeGreaterThanOrEqual(nav.y + nav.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

    await links.getByRole("link", { name: "The finds" }).click();
    await expect(page.locator("#finds h2")).toBeInViewport();
    await expect(page.locator("#find-01 .pin svg")).toHaveCSS("transform", "none");
    await expect(page.locator("#kanbanflow-details")).toBeVisible();
    await expect(page.getByRole("button", { name: "How it works" })).toHaveCount(0);
    await page.locator("#case article").last().getByRole("link").click();
    await expect(page.locator("#estimate-card").getByRole("heading", { name: /Estimates opening soon/i })).toBeInViewport();
  });
});
