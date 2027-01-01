import { track } from "./track";

document.documentElement.classList.add("js");

const menuToggle = document.getElementById("menu-toggle");
const siteMenu = document.getElementById("site-menu");
const menuScrim = document.getElementById("menu-scrim");
const nav = menuToggle?.closest(".nav");

function setMenu(open: boolean): void {
  if (!(menuToggle instanceof HTMLButtonElement) || !nav) return;
  menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
  nav.classList.toggle("is-open", open);
  document.body.classList.toggle("menu-open", open);
  if (menuScrim) menuScrim.hidden = !open;
  if (open) {
    const first = siteMenu?.querySelector("a");
    if (first instanceof HTMLElement) first.focus();
  }
}

menuToggle?.addEventListener("click", () => {
  const open = menuToggle.getAttribute("aria-expanded") !== "true";
  setMenu(open);
  if (!open && menuToggle instanceof HTMLButtonElement) menuToggle.focus();
});

menuScrim?.addEventListener("click", () => {
  setMenu(false);
  if (menuToggle instanceof HTMLButtonElement) menuToggle.focus();
});

function menuFocusables(): HTMLElement[] {
  const links = [...(siteMenu?.querySelectorAll("a") ?? [])].filter(
    (link): link is HTMLAnchorElement => link instanceof HTMLAnchorElement,
  );
  if (menuToggle instanceof HTMLButtonElement) return [menuToggle, ...links];
  return links;
}

siteMenu?.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", (event) => {
    const href = link.getAttribute("href") ?? "";
    const section = href.startsWith("#") ? document.querySelector(href) : null;
    const heading = section?.querySelector("h2");
    setMenu(false);
    if (heading instanceof HTMLElement) {
      event.preventDefault();
      heading.focus();
      section?.scrollIntoView();
      history.replaceState(null, "", href);
    }
  });
});

const compactNav = window.matchMedia("(max-width: 900px)");
compactNav.addEventListener("change", () => {
  if (!compactNav.matches && menuToggle?.getAttribute("aria-expanded") === "true") setMenu(false);
});

document.addEventListener("keydown", (event) => {
  if (!compactNav.matches) return;
  if (menuToggle?.getAttribute("aria-expanded") !== "true") return;
  if (event.key === "Escape") {
    setMenu(false);
    if (menuToggle instanceof HTMLButtonElement) menuToggle.focus();
    return;
  }
  if (event.key !== "Tab") return;
  const items = menuFocusables();
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && active === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first?.focus();
  } else if (!(active instanceof HTMLElement) || !items.includes(active)) {
    event.preventDefault();
    first?.focus();
  }
});

const sticky = document.getElementById("sticky-cta");
const hero = document.getElementById("hero");
const hideSelectors = new Set<string>(["#estimate"]);
if (sticky?.dataset.hide) hideSelectors.add(sticky.dataset.hide);
const hideTargets = [...hideSelectors]
  .map((selector) => document.querySelector(selector))
  .filter((target): target is Element => target instanceof Element);

document.querySelectorAll<HTMLElement>("[data-cta]").forEach((el) => {
  el.addEventListener("click", () => {
    track("cta_click", { location: el.dataset.cta ?? "unknown" });
  });
});

if (sticky && hero && hideTargets.length > 0) {
  let heroVisible = true;
  const visibleHideTargets = new Set<Element>();

  const sync = () => {
    const show = !heroVisible && visibleHideTargets.size === 0;
    sticky.classList.toggle("is-visible", show);
    sticky.toggleAttribute("hidden", !show);
    document.body.classList.toggle("has-sticky-cta", show);
    document.documentElement.classList.toggle("has-sticky-cta", show);
    if (show) {
      const clearance = Math.ceil(sticky.getBoundingClientRect().height + 16);
      document.documentElement.style.scrollPaddingBottom = `${clearance}px`;
    } else {
      document.documentElement.style.scrollPaddingBottom = "";
    }
  };

  new IntersectionObserver(([entry]) => {
    heroVisible = Boolean(entry?.isIntersecting);
    sync();
  }, { threshold: 0.15 }).observe(hero);

  for (const target of hideTargets) {
    new IntersectionObserver(([entry]) => {
      if (!entry) return;
      if (entry.isIntersecting) visibleHideTargets.add(entry.target);
      else visibleHideTargets.delete(entry.target);
      sync();
    }, { threshold: 0 }).observe(target);
  }

  sync();
}

const navLinks = [...document.querySelectorAll<HTMLAnchorElement>(".links a[href^='#']")];
const sections = navLinks
  .map((link) => document.querySelector(link.getAttribute("href") ?? ""))
  .filter((section): section is Element => section instanceof Element);

if (navLinks.length && sections.length) {
  const spy = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      const id = `#${visible.target.id}`;
      navLinks.forEach((link) => {
        if (link.getAttribute("href") === id) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    },
    { rootMargin: "-35% 0px -50% 0px", threshold: [0.1, 0.25, 0.5] },
  );
  sections.forEach((section) => spy.observe(section));
}
