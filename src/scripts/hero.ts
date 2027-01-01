import { track } from "./track";

type Point = { x: number; y: number };

type Strand = {
  points: Point[];
  gold: string;
  width: number;
};

type Speck = {
  strand: number;
  t: number;
  size: number;
  gold: string;
};

const canvas = document.getElementById("filaments");
const hero = document.getElementById("hero");
const toggle = document.getElementById("reveal-toggle");

if (canvas instanceof HTMLCanvasElement && hero && toggle instanceof HTMLButtonElement) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const ctx = canvas.getContext("2d", { alpha: true });

  let strands: Strand[] = [];
  let specks: Speck[] = [];
  let flowW = 0;
  let flowH = 0;
  let flowX = new Float32Array(0);
  let flowY = new Float32Array(0);
  let flowMag = new Float32Array(0);
  let lum = new Float32Array(0);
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

  function hash(x: number, y: number): number {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function noise(x: number, y: number): number {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash(x0, y0);
    const b = hash(x0 + 1, y0);
    const c = hash(x0, y0 + 1);
    const d = hash(x0 + 1, y0 + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }

  function drawCover(
    target: CanvasRenderingContext2D,
    img: HTMLImageElement,
    width: number,
    height: number,
  ): void {
    const phone = window.innerWidth <= 640;
    const imageRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = width / height;
    let drawW: number;
    let drawH: number;
    let dx: number;
    let dy: number;
    if (imageRatio > canvasRatio) {
      drawH = height;
      drawW = height * imageRatio;
      dx = (width - drawW) * (phone ? 0.5 : 0.7);
      dy = 0;
    } else {
      drawW = width;
      drawH = width / imageRatio;
      dx = 0;
      dy = (height - drawH) * (phone ? 1 : 0.5);
    }
    target.drawImage(img, dx, dy, drawW, drawH);
  }

  function samplingSize(): void {
    const phone = window.innerWidth <= 640;
    flowW = phone ? 72 : 128;
    const canvasW = canvas.clientWidth || 1;
    const canvasH = canvas.clientHeight || 1;
    flowH = Math.max(32, Math.round(flowW * (canvasH / canvasW)));
  }

  function sampleArt(): boolean {
    const img = document.querySelector(".hero-art img");
    if (!(img instanceof HTMLImageElement) || !img.complete || img.naturalWidth === 0) {
      return false;
    }
    samplingSize();
    const off = document.createElement("canvas");
    off.width = flowW;
    off.height = flowH;
    const octx = off.getContext("2d", { willReadFrequently: true });
    if (!octx) return false;
    drawCover(octx, img, flowW, flowH);
    const data = octx.getImageData(0, 0, flowW, flowH).data;
    lum = new Float32Array(flowW * flowH);
    for (let i = 0; i < lum.length; i += 1) {
      const r = data[i * 4] ?? 0;
      const g = data[i * 4 + 1] ?? 0;
      const b = data[i * 4 + 2] ?? 0;
      lum[i] = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    }
    flowX = new Float32Array(lum.length);
    flowY = new Float32Array(lum.length);
    flowMag = new Float32Array(lum.length);
    for (let y = 1; y < flowH - 1; y += 1) {
      for (let x = 1; x < flowW - 1; x += 1) {
        const i = y * flowW + x;
        const gx =
          -(lum[i - flowW - 1] ?? 0) +
          (lum[i - flowW + 1] ?? 0) -
          2 * (lum[i - 1] ?? 0) +
          2 * (lum[i + 1] ?? 0) -
          (lum[i + flowW - 1] ?? 0) +
          (lum[i + flowW + 1] ?? 0);
        const gy =
          -(lum[i - flowW - 1] ?? 0) -
          2 * (lum[i - flowW] ?? 0) -
          (lum[i - flowW + 1] ?? 0) +
          (lum[i + flowW - 1] ?? 0) +
          2 * (lum[i + flowW] ?? 0) +
          (lum[i + flowW + 1] ?? 0);
        // Edge direction is perpendicular to the luminance gradient, so a
        // traced strand follows the straw rather than crossing it.
        const tx = -gy;
        const ty = gx;
        const mag = Math.hypot(tx, ty);
        flowMag[i] = mag;
        if (mag > 0.0001) {
          flowX[i] = tx / mag;
          flowY[i] = ty / mag;
        }
      }
    }
    return true;
  }

  function buildCurlFlow(): void {
    samplingSize();
    const size = flowW * flowH;
    lum = new Float32Array(size);
    flowX = new Float32Array(size);
    flowY = new Float32Array(size);
    flowMag = new Float32Array(size);
    const eps = 0.35;
    for (let y = 0; y < flowH; y += 1) {
      for (let x = 0; x < flowW; x += 1) {
        const i = y * flowW + x;
        const nx = x / 9;
        const ny = y / 9;
        const cx = noise(nx, ny + eps) - noise(nx, ny - eps);
        const cy = noise(nx + eps, ny) - noise(nx - eps, ny);
        const mag = Math.hypot(cx, cy) || 1;
        flowX[i] = cx / mag;
        flowY[i] = -cy / mag;
        flowMag[i] = 1;
        const px = (x + 0.5) / flowW;
        const py = (y + 0.5) / flowH;
        const hay = phone ? 1 : Math.max(0, (px - 0.38) / 0.62);
        lum[i] = hay * (0.25 + 0.75 * noise(nx * 1.7, ny * 1.7));
      }
    }
  }

  function cell(x: number, y: number): number {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    const fx = Math.min(flowW - 1, Math.max(0, Math.floor((x / w) * flowW)));
    const fy = Math.min(flowH - 1, Math.max(0, Math.floor((y / h) * flowH)));
    return fy * flowW + fx;
  }

  function lumAt(x: number, y: number): number {
    return lum[cell(x, y)] ?? 0;
  }

  function flowAt(x: number, y: number): Point {
    const i = cell(x, y);
    return { x: flowX[i] ?? 1, y: flowY[i] ?? 0 };
  }

  function walk(start: Point, sign: 1 | -1): Point[] {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const points: Point[] = [start];
    let dir = flowAt(start.x, start.y);
    dir = { x: dir.x * sign, y: dir.y * sign };
    let x = start.x;
    let y = start.y;
    let weak = 0;
    for (let step = 0; step < 36; step += 1) {
      const next = flowAt(x, y);
      if (next.x * dir.x + next.y * dir.y < 0) {
        next.x *= -1;
        next.y *= -1;
      }
      if (next.x * dir.x + next.y * dir.y < 0.35) break;
      dir = {
        x: dir.x * 0.55 + next.x * 0.45,
        y: dir.y * 0.55 + next.y * 0.45,
      };
      const mag = Math.hypot(dir.x, dir.y) || 1;
      dir = { x: dir.x / mag, y: dir.y / mag };
      x += dir.x * 5;
      y += dir.y * 5;
      if (x < 2 || y < 2 || x > w - 2 || y > h - 2) break;
      if (lumAt(x, y) < 0.07) {
        weak += 1;
        if (weak > 1) break;
      } else {
        weak = 0;
      }
      points.push({ x, y });
    }
    return points;
  }

  function trace(start: Point): Point[] {
    const back = walk(start, -1).reverse();
    const forward = walk(start, 1);
    return back.concat(forward.slice(1));
  }

  function seed(): void {
    strands = [];
    specks = [];
    if (!sampleArt()) buildCurlFlow();
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const phone = window.innerWidth <= 640;
    const seeds: Point[] = [];
    const minGap = phone ? 14 : 16;
    for (let y = 10; y < h - 10; y += 9) {
      for (let x = 10; x < w - 10; x += 9) {
        if (!phone && x < w * 0.4) continue;
        if (phone && y < h * 0.56) continue;
        if (lumAt(x, y) < 0.16) continue;
        if ((flowMag[cell(x, y)] ?? 0) < 0.02 && lumAt(x, y) < 0.28) continue;
        if (seeds.some((seedPoint) => Math.hypot(seedPoint.x - x, seedPoint.y - y) < minGap)) continue;
        seeds.push({ x, y });
        if (seeds.length >= 78) break;
      }
      if (seeds.length >= 78) break;
    }
    for (const start of seeds) {
      const points = trace(start);
      if (points.length < 7) continue;
      strands.push({
        points,
        gold: golds[strands.length % golds.length] ?? golds[0],
        width: 0.7 + (strands.length % 4) * 0.22,
      });
    }
    const cap = particleCount();
    if (strands.length === 0) return;
    for (let i = 0; i < cap; i += 1) {
      const strand = i % strands.length;
      specks.push({
        strand,
        t: ((i * 17) % 100) / 100,
        size: 0.55 + (i % 5) * 0.28,
        gold: golds[i % golds.length] ?? golds[0],
      });
    }
  }

  function parted(point: Point): Point {
    const dx = point.x - pearlX;
    const dy = point.y - pearlY;
    const dist = Math.hypot(dx, dy) || 1;
    const push = pull * (36 + Math.min(dist, 280) * 0.55);
    const side = dx >= 0 ? 1 : -1;
    return {
      x: point.x + (dx / dist) * push + side * pull * 28,
      y: point.y + (dy / dist) * push * 0.82 + pull * 10,
    };
  }

  function pointOn(strand: Strand, t: number): Point {
    const max = strand.points.length - 1;
    const scaled = Math.min(max, Math.max(0, t * max));
    const i = Math.floor(scaled);
    const f = scaled - i;
    const a = strand.points[i] ?? strand.points[0];
    const b = strand.points[Math.min(max, i + 1)] ?? a;
    if (!a || !b) return { x: pearlX, y: pearlY };
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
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
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const strand of strands) {
      const first = strand.points[0];
      if (!first) continue;
      ctx.beginPath();
      ctx.strokeStyle = strand.gold;
      ctx.globalAlpha = 0.12 + cover * 0.42;
      ctx.lineWidth = strand.width;
      const start = parted(first);
      ctx.moveTo(start.x, start.y);
      for (let i = 1; i < strand.points.length; i += 1) {
        const point = strand.points[i];
        if (!point) continue;
        const next = parted(point);
        ctx.lineTo(next.x, next.y);
      }
      ctx.stroke();
    }
    for (const speck of specks) {
      const strand = strands[speck.strand];
      if (!strand) continue;
      const point = parted(pointOn(strand, speck.t));
      ctx.globalAlpha = 0.28 + cover * 0.5;
      ctx.fillStyle = speck.gold;
      ctx.beginPath();
      ctx.arc(point.x, point.y, speck.size, 0, Math.PI * 2);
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
    const art = document.querySelector(".hero-art img");
    if (art instanceof HTMLImageElement && !art.complete) {
      art.addEventListener(
        "load",
        () => {
          seed();
          draw();
        },
        { once: true },
      );
    }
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
