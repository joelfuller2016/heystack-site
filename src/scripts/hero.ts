import { track } from "./track";

type Particle = {
  arm: number;
  t: number;
  radius: number;
  size: number;
  drift: number;
  gold: string;
};

const canvas = document.getElementById("filaments");
const hero = document.getElementById("hero");
const toggle = document.getElementById("reveal-toggle");

if (canvas instanceof HTMLCanvasElement && hero && toggle instanceof HTMLButtonElement) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const ctx = canvas.getContext("2d", { alpha: true });

  let particles: Particle[] = [];
  let raf = 0;
  let running = false;
  let visible = true;
  let pageVisible = document.visibilityState === "visible";
  let pull = 0;
  let targetPull = 0;
  let revealed = false;
  let pearlX = 0;
  let pearlY = 0;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragAxis: "none" | "x" | "y" = "none";

  const golds = ["#E8C98A", "#CDB27A", "#F0D7A2", "#B8945A"];

  function particleCount(): number {
    const area = window.innerWidth * window.innerHeight;
    return Math.max(300, Math.min(600, Math.round(area / 2800)));
  }

  function placePearl(): void {
    const phone = window.innerWidth <= 640;
    pearlX = canvas.clientWidth * (phone ? 0.5 : 0.72);
    pearlY = canvas.clientHeight * (phone ? 0.66 : 0.52);
  }

  function resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    placePearl();
    seed();
  }

  function seed(): void {
    const count = particleCount();
    const arms = 18;
    particles = Array.from({ length: count }, (_, i) => ({
      arm: i % arms,
      t: (i / count) * Math.PI * 8 + Math.random() * 0.4,
      radius: 28 + (i % 40) * 7 + Math.random() * 18,
      size: 0.6 + Math.random() * 1.6,
      drift: Math.random() * Math.PI * 2,
      gold: golds[i % golds.length],
    }));
  }

  function setToggle(): void {
    toggle.textContent = revealed ? "Reset" : "Reveal the build";
    toggle.setAttribute("aria-pressed", revealed ? "true" : "false");
    hero.classList.toggle("is-revealed", revealed);
  }

  function reveal(via: "gesture" | "toggle" | "auto", amount = 1): void {
    targetPull = amount;
    if (amount >= 0.92) {
      revealed = true;
    }
    setToggle();
    // The idle partial reveal is not a visitor action. hero_reveal fires only
    // for a drag, tap, or the Reveal toggle.
    if (via !== "auto") {
      track("hero_reveal", { via });
    }
    startLoop();
  }

  function reset(): void {
    revealed = false;
    targetPull = 0;
    setToggle();
    startLoop();
  }

  function draw(): void {
    if (!ctx) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    const cover = 1 - pull;
    if (cover <= 0.02) return;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const arms = 22;
    for (let arm = 0; arm < arms; arm += 1) {
      ctx.beginPath();
      ctx.strokeStyle = golds[arm % golds.length];
      ctx.globalAlpha = 0.16 + cover * 0.38;
      ctx.lineWidth = 1.15;
      for (let i = 0; i <= 28; i += 1) {
        const t = arm * 0.42 + i * 0.16;
        const radius = 36 + i * 9 + pull * (70 + arm * 3);
        const x = pearlX + Math.cos(t) * radius * 1.18;
        const y = pearlY + Math.sin(t * 0.9) * radius * 0.8;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (const p of particles) {
      const spin = p.t + p.arm * 0.35;
      const pulled = p.radius + pull * (90 + p.arm * 6);
      const x = pearlX + Math.cos(spin) * pulled * 1.15;
      const y = pearlY + Math.sin(spin * 0.92) * pulled * 0.78;
      ctx.globalAlpha = 0.35 + cover * 0.55;
      ctx.fillStyle = p.gold;
      ctx.beginPath();
      ctx.arc(x, y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function tick(): void {
    if (!running) return;
    pull += (targetPull - pull) * 0.08;
    if (Math.abs(targetPull - pull) < 0.002) pull = targetPull;
    draw();
    if (pull === targetPull && !dragging) {
      stopLoop();
      return;
    }
    raf = window.requestAnimationFrame(tick);
  }

  function startLoop(): void {
    if (running || reduceMotion.matches || !visible || !pageVisible) return;
    running = true;
    raf = window.requestAnimationFrame(tick);
  }

  function stopLoop(): void {
    running = false;
    window.cancelAnimationFrame(raf);
  }

  function applyReduced(): void {
    stopLoop();
    canvas.style.display = "none";
    revealed = true;
    pull = 1;
    targetPull = 1;
    setToggle();
  }

  function boot(): void {
    if (reduceMotion.matches) {
      applyReduced();
      return;
    }
    canvas.style.display = "block";
    resize();
    draw();
    startLoop();
    window.setTimeout(() => {
      if (!revealed && targetPull < 0.2) {
        reveal("auto", 0.42);
      }
    }, 700);
  }

  const startWhenIdle = () => {
    const ric = window.requestIdleCallback ?? ((cb: IdleRequestCallback) => window.setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 0 }), 1));
    ric(() => {
      window.requestAnimationFrame(boot);
    });
  };

  if (document.readyState === "complete") {
    startWhenIdle();
  } else {
    window.addEventListener("load", startWhenIdle, { once: true });
  }

  toggle.addEventListener("click", () => {
    if (revealed) reset();
    else reveal("toggle", 1);
  });

  toggle.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      reveal("toggle", 1);
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      reset();
    }
  });

  canvas.addEventListener("pointerdown", (event) => {
    dragging = true;
    dragAxis = "none";
    dragStartX = event.clientX;
    dragStartY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const dx = event.clientX - dragStartX;
    const dy = event.clientY - dragStartY;
    if (dragAxis === "none" && Math.hypot(dx, dy) > 8) {
      dragAxis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    if (dragAxis === "x") {
      const next = Math.min(1, Math.max(0, targetPull + Math.abs(dx) / 280));
      targetPull = next;
      if (next > 0.55) {
        revealed = next >= 0.92;
        setToggle();
      }
      startLoop();
    }
  });

  function endPointer(event: PointerEvent): void {
    if (!dragging) return;
    const dx = event.clientX - dragStartX;
    const dy = event.clientY - dragStartY;
    const dist = Math.hypot(dx, dy);
    if (dragAxis === "x" || dist < 8) {
      reveal("gesture", 1);
    }
    dragging = false;
    dragAxis = "none";
  }

  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", () => {
    dragging = false;
    dragAxis = "none";
  });
  canvas.addEventListener("lostpointercapture", (event) => {
    if (dragging) endPointer(event);
  });

  window.addEventListener("resize", () => {
    if (reduceMotion.matches) return;
    resize();
    draw();
    startLoop();
  });

  document.addEventListener("visibilitychange", () => {
    pageVisible = document.visibilityState === "visible";
    if (pageVisible) startLoop();
    else stopLoop();
  });

  new IntersectionObserver(([entry]) => {
    visible = Boolean(entry?.isIntersecting);
    if (visible) startLoop();
    else stopLoop();
  }).observe(hero);

  reduceMotion.addEventListener("change", () => {
    if (reduceMotion.matches) applyReduced();
    else {
      revealed = false;
      pull = 0;
      targetPull = 0;
      setToggle();
      boot();
    }
  });
}
