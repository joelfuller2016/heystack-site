import { track } from "./track";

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
