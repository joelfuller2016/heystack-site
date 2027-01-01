import { track } from "./track";

const hero = document.getElementById("hero");
const status = document.getElementById("hstat");
const replay = document.getElementById("replay");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

if (hero && status && replay instanceof HTMLButtonElement) {
  let finishTimer: number;

  const finish = () => {
    window.clearTimeout(finishTimer);
    hero.classList.remove("hunting");
    hero.classList.add("found");
    status.textContent = "Found: No. 01, KanbanFlow";
  };

  const find = () => {
    window.clearTimeout(finishTimer);
    hero.classList.remove("found");
    hero.classList.add("hunting");
    status.textContent = "Searching the stack…";
    finishTimer = window.setTimeout(finish, 900);
  };

  const syncMotion = () => {
    replay.hidden = reduceMotion.matches;
    if (reduceMotion.matches) finish();
    else find();
  };

  syncMotion();
  reduceMotion.addEventListener("change", syncMotion);
  replay.addEventListener("click", () => {
    // Restart the CSS animation even if the previous search is still running.
    hero.classList.add("found");
    void hero.offsetWidth;
    find();
    track("hero_reveal", { via: "replay" });
  });

  if (window.matchMedia("(pointer: fine)").matches) {
    const spot = hero.querySelector<HTMLElement>(".hero-spot");
    hero.addEventListener("pointermove", (event) => {
      if (!spot || reduceMotion.matches) return;
      const rect = spot.getBoundingClientRect();
      spot.style.setProperty("--mx", `${event.clientX - rect.left}px`);
      spot.style.setProperty("--my", `${event.clientY - rect.top}px`);
    });
    hero.addEventListener("pointerleave", () => spot?.style.removeProperty("--mx"));
  }
}
