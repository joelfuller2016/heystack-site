import { track } from "./track";

const SERVICES_UNSURE = "Not sure yet";

type FormState = {
  started: boolean;
};

const form = document.getElementById("estimate-form");
const card = document.getElementById("estimate-card");

if (form instanceof HTMLFormElement && card) initializeEstimate(form, card);

function initializeEstimate(form: HTMLFormElement, card: HTMLElement): void {
  const state: FormState = { started: false };
  const live = document.getElementById("step-live");
  const done = document.getElementById("estimate-done");
  const fail = document.getElementById("estimate-fail");
  const copyBtn = document.getElementById("copy-details");
  const retryBtn = document.getElementById("retry-estimate");

  form.classList.add("is-enhanced");
  form.noValidate = true;
  let submitting = false;
  const completedSteps = new Set<number>();
  showStep(1, false);

  function completeStep(step: number): void {
    if (completedSteps.has(step)) return;
    completedSteps.add(step);
    track("step_complete", { step });
  }

  form.addEventListener("focusin", () => {
    if (!state.started) {
      state.started = true;
      track("estimate_start");
    }
  });

  form.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.name !== "services") return;
    syncServices(target);
    clearError("services");
  });

  form.querySelectorAll("input, textarea, select").forEach((field) => {
    field.addEventListener("blur", () => {
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) {
        validateField(field);
      }
    });
  });

  form.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const button = target.closest("button");
    if (!(button instanceof HTMLButtonElement)) return;

    if (button.dataset.next === "true") {
      event.preventDefault();
      const step = currentStep();
      if (!validateStep(step)) return;
      completeStep(step);
      showStep(step + 1);
    }

    if (button.dataset.back === "true") {
      event.preventDefault();
      const step = currentStep();
      if (step > 1) showStep(step - 1);
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitting) return;
    if (!validateStep(1)) {
      showStep(1, false);
      validateStep(1);
      return;
    }
    if (!validateStep(2)) {
      showStep(2, false);
      validateStep(2);
      return;
    }
    if (!validateStep(3)) {
      showStep(3, false);
      validateStep(3);
      return;
    }

    submitting = true;
    const payload = readForm();
    setFormLocked(true);
    track("estimate_submit");
    let apiError: string | null = null;

    try {
      const response = await fetch("/api/estimate", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(payload),
      });

      if (response.status === 202) {
        completeStep(3);
        card.classList.remove("is-failed");
        card.classList.add("is-complete");
        done?.querySelector("h3")?.focus();
        return;
      }

      apiError = response.status === 400 ? await readApiError(response) : null;
      if (!apiError) showFailure();
    } catch {
      showFailure();
    } finally {
      submitting = false;
      setFormLocked(false);
    }

    if (apiError) showApiError(apiError);
  });

  retryBtn?.addEventListener("click", () => {
    card.classList.remove("is-failed");
    showStep(3);
  });

  copyBtn?.addEventListener("click", async () => {
    const payload = readForm();
    const text = [
      `Services: ${payload.services.join(", ")}`,
      `Project: ${payload.description}`,
      `Budget: ${payload.budget || "(not given)"}`,
      `Name: ${payload.name}`,
      `Email: ${payload.email}`,
      `Company: ${payload.company || "(not given)"}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      copyBtn.textContent = "Copied";
    } catch {
      copyBtn.textContent = "Copy failed. Select the text instead.";
      const fallback = document.getElementById("estimate-copy-text");
      const wrap = document.getElementById("estimate-copy-fallback");
      if (fallback instanceof HTMLTextAreaElement && wrap) {
        fallback.value = text;
        wrap.hidden = false;
        fallback.focus();
        fallback.select();
      }
    }
  });

  function setFormLocked(locked: boolean): void {
    form.querySelectorAll("input, textarea, select, button").forEach((control) => {
      if (
        control instanceof HTMLInputElement ||
        control instanceof HTMLTextAreaElement ||
        control instanceof HTMLSelectElement ||
        control instanceof HTMLButtonElement
      ) {
        control.disabled = locked;
      }
    });
    if (!locked) {
      const back = form.querySelector<HTMLButtonElement>(`[data-step="${currentStep()}"] [data-back]`);
      if (back) back.disabled = currentStep() === 1;
    }
  }

  function currentStep(): number {
    const active = form.querySelector("[data-step].is-active");
    return Number(active?.getAttribute("data-step") ?? "1");
  }

  function showStep(step: number, focusHeading = true): void {
    form.querySelectorAll("[data-step]").forEach((fieldset) => {
      const n = Number(fieldset.getAttribute("data-step"));
      fieldset.classList.toggle("is-active", n === step);
    });
    form.querySelectorAll(".qprog li").forEach((item, index) => {
      item.classList.toggle("is-done", index + 1 < step);
      if (index + 1 === step) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    const back = form.querySelector<HTMLButtonElement>(`[data-step="${step}"] [data-back]`);
    if (back) back.disabled = step === 1;
    if (live) live.textContent = `Step ${step} of 3`;
    if (!focusHeading) return;
    const heading = form.querySelector(`[data-step="${step}"] legend.qh`);
    if (heading instanceof HTMLElement) heading.focus();
  }

  function selectedServices(): string[] {
    return [...form.querySelectorAll<HTMLInputElement>('input[name="services"]:checked')].map((input) => input.value);
  }

  function syncServices(changed: HTMLInputElement): void {
    const boxes = [...form.querySelectorAll<HTMLInputElement>('input[name="services"]')];
    if (changed.value === SERVICES_UNSURE && changed.checked) {
      boxes.forEach((box) => {
        if (box !== changed) box.checked = false;
      });
      return;
    }
    if (changed.checked) {
      const unsure = boxes.find((box) => box.value === SERVICES_UNSURE);
      if (unsure) unsure.checked = false;
    }
  }

  function setError(id: string, message: string): void {
    const el = document.getElementById(id);
    if (el) el.textContent = message;
  }

  function clearError(id: string): void {
    setError(`err-${id}`, "");
  }

  function validateField(field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): boolean {
    const value = field.value.trim();
    if (field.name === "description") {
      if (value.length < 10) {
        setError("err-description", "A sentence or two is plenty.");
        return false;
      }
      if (value.length > 4000) {
        setError("err-description", "Please shorten the project description.");
        return false;
      }
      setError("err-description", "");
      return true;
    }
    if (field.name === "name") {
      if (value.length < 1) {
        setError("err-name", "Please enter your name.");
        return false;
      }
      if (value.length > 120) {
        setError("err-name", "Please shorten your name.");
        return false;
      }
      setError("err-name", "");
      return true;
    }
    if (field.name === "email") {
      const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
      setError("err-email", ok ? "" : "Please enter an email we can reply to, like name@company.com.");
      return ok;
    }
    if (field.name === "company") {
      const ok = value.length <= 160;
      setError("err-company", ok ? "" : "Please shorten the company name.");
      return ok;
    }
    return true;
  }

  function validateStep(step: number): boolean {
    if (step === 1) {
      const ok = selectedServices().length > 0;
      setError("err-services", ok ? "" : "Pick at least one, or choose “Not sure yet”.");
      if (!ok) form.querySelector<HTMLInputElement>('input[name="services"]')?.focus();
      return ok;
    }
    if (step === 2) {
      const desc = form.elements.namedItem("description");
      if (desc instanceof HTMLTextAreaElement) {
        const ok = validateField(desc);
        if (!ok) desc.focus();
        return ok;
      }
    }
    if (step === 3) {
      const name = form.elements.namedItem("name");
      const email = form.elements.namedItem("email");
      const company = form.elements.namedItem("company");
      const nameOk = name instanceof HTMLInputElement ? validateField(name) : false;
      const emailOk = email instanceof HTMLInputElement ? validateField(email) : false;
      const companyOk = company instanceof HTMLInputElement ? validateField(company) : true;
      if (!nameOk && name instanceof HTMLInputElement) name.focus();
      else if (!emailOk && email instanceof HTMLInputElement) email.focus();
      else if (!companyOk && company instanceof HTMLInputElement) company.focus();
      return nameOk && emailOk && companyOk;
    }
    return true;
  }

  function showFailure(message?: string): void {
    const copy = document.getElementById("estimate-fail-copy");
    if (copy) {
      copy.textContent = message
        ? `${message} Your details are still here. Try again, or copy them so nothing is lost.`
        : "Your details are still here. Try again, or copy them so nothing is lost.";
    }
    card.classList.remove("is-complete");
    card.classList.add("is-failed");
    fail?.querySelector("h3")?.focus();
  }

  async function readApiError(response: Response): Promise<string | null> {
    try {
      const body = (await response.json()) as { error?: unknown };
      return typeof body.error === "string" && body.error.trim() ? body.error.trim() : null;
    } catch {
      return null;
    }
  }

  function showApiError(message: string): void {
    if (/service/i.test(message)) {
      setError("err-services", message);
      showStep(1);
      form.querySelector<HTMLInputElement>('input[name="services"]')?.focus();
      return;
    }
    if (/description/i.test(message)) {
      setError("err-description", message);
      showStep(2);
      const desc = form.elements.namedItem("description");
      if (desc instanceof HTMLTextAreaElement) desc.focus();
      return;
    }
    if (/budget/i.test(message)) {
      showStep(2);
      const budget = form.elements.namedItem("budget");
      if (budget instanceof HTMLSelectElement) budget.focus();
      return;
    }
    if (/name/i.test(message) && !/company/i.test(message)) {
      setError("err-name", message);
      showStep(3);
      const name = form.elements.namedItem("name");
      if (name instanceof HTMLInputElement) name.focus();
      return;
    }
    if (/email/i.test(message)) {
      setError("err-email", message);
      showStep(3);
      const email = form.elements.namedItem("email");
      if (email instanceof HTMLInputElement) email.focus();
      return;
    }
    if (/company/i.test(message)) {
      setError("err-company", message);
      showStep(3);
      const company = form.elements.namedItem("company");
      if (company instanceof HTMLInputElement) company.focus();
      return;
    }
    showFailure(message);
  }

  function readForm() {
    const data = new FormData(form);
    return {
      services: selectedServices(),
      description: String(data.get("description") ?? "").trim(),
      budget: String(data.get("budget") ?? ""),
      name: String(data.get("name") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      company: String(data.get("company") ?? "").trim(),
      website: String(data.get("website") ?? "").trim(),
    };
  }
}
