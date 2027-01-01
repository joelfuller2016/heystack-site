const hero = document.getElementById("hero");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

if (hero && window.matchMedia("(pointer: fine)").matches) {
  const spot = hero.querySelector<HTMLElement>(".hero-spot");
  hero.addEventListener("pointermove", (event) => {
    if (!spot || reduceMotion.matches) return;
    const rect = spot.getBoundingClientRect();
    spot.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    spot.style.setProperty("--my", `${event.clientY - rect.top}px`);
  });
  hero.addEventListener("pointerleave", () => spot?.style.removeProperty("--mx"));
}
