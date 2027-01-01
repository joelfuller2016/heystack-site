import { track } from "./track";

const collection = document.getElementById("case");
const pin = collection?.querySelector(".live .pin");
if (collection && pin && "IntersectionObserver" in window) {
  collection.classList.add("awaiting-view");
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      if (entry.target === collection) {
        track("case_in_view");
        observer.unobserve(collection);
      } else if (entry.intersectionRatio >= 0.35) {
        // A tall, stacked case can exceed the viewport. Slide when the needle itself is on screen.
        collection.classList.add("in");
        observer.unobserve(pin);
      }
    }
  }, { threshold: [0, 0.35] });
  observer.observe(collection);
  observer.observe(pin);
}

const toggle = document.getElementById("kanbanflow-toggle");
const details = document.getElementById("kanbanflow-details");
if (toggle instanceof HTMLButtonElement && details) {
  details.hidden = true;
  toggle.hidden = false;
  let reportedOpen = false;
  toggle.addEventListener("click", () => {
    const expanded = details.hidden;
    details.hidden = !expanded;
    toggle.setAttribute("aria-expanded", String(expanded));
    // Count the first open only, not later toggles or closes.
    if (expanded && !reportedOpen) {
      reportedOpen = true;
      track("kanbanflow_card_click", { expanded });
    }
  });
}
