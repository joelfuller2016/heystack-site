export type TrackName =
  | "estimate_start"
  | "step_complete"
  | "estimate_submit"
  | "hero_reveal"
  | "case_in_view"
  | "kanbanflow_card_click"
  | "estimate_click"
  | "cta_click";

export function track(name: TrackName, detail: Record<string, unknown> = {}): void {
  const event = new CustomEvent("heystack:track", {
    detail: { name, ...detail },
  });
  window.dispatchEvent(event);

  const endpoint = document.documentElement.dataset.metricsEndpoint;
  if (!endpoint || typeof navigator.sendBeacon !== "function") {
    return;
  }

  const payload = JSON.stringify({ name, ...detail, t: Date.now() });
  navigator.sendBeacon(endpoint, new Blob([payload], { type: "application/json" }));
}
