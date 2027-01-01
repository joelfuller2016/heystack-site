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

siteMenu?.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => setMenu(false));
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (menuToggle?.getAttribute("aria-expanded") !== "true") return;
  setMenu(false);
  if (menuToggle instanceof HTMLButtonElement) menuToggle.focus();
});

const sticky = document.getElementById("sticky-cta");
const hero = document.getElementById("hero");
const estimate = document.getElementById("estimate");

document.querySelectorAll<HTMLElement>("[data-cta]").forEach((el) => {
  el.addEventListener("click", () => {
    track("cta_click", { location: el.dataset.cta ?? "unknown" });
  });
});

if (sticky && hero && estimate) {
  let heroVisible = true;
  let estimateVisible = false;

  const sync = () => {
    const show = !heroVisible && !estimateVisible;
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

  new IntersectionObserver(([entry]) => {
    estimateVisible = Boolean(entry?.isIntersecting);
    sync();
  }, { threshold: 0 }).observe(estimate);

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
