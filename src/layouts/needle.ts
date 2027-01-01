const widths = {
  desktop: [640, 960, 1280, 1600],
  phone: [390, 585, 720],
};

// Cover can make the landscape print wider than a portrait tablet's viewport.
export const desktopSizes = "max(100vw, clamp(1210px, 177.78svh, 1600px))";

export function needleSrcset(crop: keyof typeof widths, format: "avif" | "webp"): string {
  return widths[crop].map((width) => `/art/needle-${crop}-${width}.${format} ${width}w`).join(", ");
}
