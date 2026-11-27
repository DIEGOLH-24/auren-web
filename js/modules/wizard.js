/* ==========================================================
   WIZARD "COTIZA TU PROYECTO"
   Asistente de 4 pasos: Proyecto → Detalles → Información → Envío

   - Cualquier elemento con [data-open-wizard] abre el asistente.
     Si tiene valor (ej. data-open-wizard="ecommerce") preselecciona
     ese tipo de proyecto.
   - Opciones (ids e iconos): js/data/wizard-options.js
   - Textos y mensajes de error: js/i18n/locales/
   - Reglas de validación (lógica pura y probada): ./validation.js
   - Destino del envío: js/config.js
   ========================================================== */
import { PROJECT_TYPES, FEATURES, BUDGETS, TIMELINES } from "../data/wizard-options.js";
import { CONFIG } from "../config.js";
import { t, getLanguage, onLanguageChange } from "../i18n/index.js";
import { icon, renderIcons } from "./icons.js";
import { escapeHTML } from "./utils.js";
import { validateStep, createFolio } from "./validation.js";

const TOTAL_STEPS = 4;
const SUCCESS = "success";

/* Claves de traducción de cada opción */
const typeKey = (id, part) => `wizard.types.${id}.${part}`;
const featureKey = (id) => `wizard.features.${id}`;
const budgetKey = (value) => `wizard.budgets.${value || "empty"}`;
const timelineKey = (value) => `wizard.timelines.${value || "empty"}`;

export function initWizard() {
  const wizard = document.getElementById("wizard");
  if (!wizard) return;

  /* ---------- Referencias del DOM ---------- */
  const form = wizard.querySelector("#wizard-form");
  const panels = [...wizard.querySelectorAll("[data-step]")];
  const indicators = [...wizard.querySelectorAll("[data-step-indicator]")];
  const progress = [...wizard.querySelectorAll(".wizard__progress span")];
  const counter = wizard.querySelector("#wizard-counter");
  const body = wizard.querySelector(".wizard__body");
  const btnBack = wizard.querySelector("#wizard-back");
  const btnNext = wizard.querySelector("#wizard-next");
  const btnNextLabel = btnNext.querySelector(".btn__label");
  const summary = wizard.querySelector("#wizard-summary");
  const description = form.elements.description;
  const descriptionCount = wizard.querySelector("#description-count");

  let step = 1;
  let submitted = false;
  let lastFocused = null;
  let successName = "";

  /* ---------- Render de opciones (los textos se traducen con data-i18n) ---------- */
  wizard.querySelector("#project-types").innerHTML = PROJECT_TYPES.map(
    ({ id, icon: iconName }) => `
      <label class="option-card">
        <input type="radio" name="projectType" value="${id}" />
        <span class="option-card__body">
          <span class="option-card__icon" aria-hidden="true">${icon(iconName)}</span>
          <span class="option-card__title" data-i18n="${typeKey(id, "title")}"></span>
          <span class="option-card__text" data-i18n="${typeKey(id, "text")}"></span>
        </span>
        <span class="option-card__radio" aria-hidden="true"></span>
      </label>`
  ).join("");

  wizard.querySelector("#features-list").innerHTML = FEATURES.map(
    ({ id, icon: iconName }) => `
      <label class="chip">
        <input type="checkbox" name="features" value="${id}" />
        <span class="chip__body">
          <span class="chip__icon" aria-hidden="true">${icon(iconName)}</span>
          <span data-i18n="${featureKey(id)}"></span>
        </span>
      </label>`
  ).join("");

  const toOptions = (values, keyFn) =>
    values.map((v) => `<option value="${escapeHTML(v)}" data-i18n="${keyFn(v)}"></option>`).join("");
  form.elements.budget.innerHTML = toOptions(BUDGETS, budgetKey);
  form.elements.timeline.innerHTML = toOptions(TIMELINES, timelineKey);

  /* ---------- Lectura de datos del formulario ---------- */
  function getData() {
    const fd = new FormData(form);
    return {
      projectType: fd.get("projectType") || "",
      description: (fd.get("description") || "").trim(),
      features: fd.getAll("features"),
      budget: fd.get("budget") || "",
      timeline: fd.get("timeline") || "",
      name: (fd.get("name") || "").trim(),
      company: (fd.get("company") || "").trim(),
      email: (fd.get("email") || "").trim(),
      phone: (fd.get("phone") || "").trim(),
      privacy: form.elements.privacy.checked,
    };
  }

  /* ---------- Errores (se guardan como clave para poder re-traducirlos) ---------- */
  function setError(field, errorKey, vars) {
    const box = form.querySelector(`[data-error-for="${field}"]`);
    if (box) {
      box.dataset.errorKey = errorKey || "";
      box.dataset.errorVars = vars ? JSON.stringify(vars) : "";
      box.textContent = errorKey ? t(`wizard.errors.${errorKey}`, vars) : "";
    }
    const input = form.elements[field];
    if (input instanceof HTMLElement) {
      input.closest(".field")?.classList.toggle("has-error", Boolean(errorKey));
      input.setAttribute("aria-invalid", errorKey ? "true" : "false");
    }
  }

  function retranslateErrors() {
    form.querySelectorAll("[data-error-for]").forEach((box) => {
      const key = box.dataset.errorKey;
      const vars = box.dataset.errorVars ? JSON.parse(box.dataset.errorVars) : undefined;
      box.textContent = key ? t(`wizard.errors.${key}`, vars) : "";
    });
  }

  function validateCurrentStep() {
    const { errors, isValid, firstInvalid } = validateStep(step, getData());
    Object.entries(errors).forEach(([field, key]) => setError(field, key));
    if (!isValid) {
      const el = form.elements[firstInvalid];
      const target = el instanceof RadioNodeList ? el[0] : el;
      target?.focus?.();
    }
    return isValid;
  }

  // Limpia el error de un campo en cuanto el usuario lo corrige
  form.addEventListener("input", (e) => {
    const name = e.target.name;
    if (name) setError(name, null);
    if (name === "description") descriptionCount.textContent = description.value.length;
  });

  /* ---------- Resumen (Paso 4) ---------- */
  function renderSummary() {
    const d = getData();
    const tags = d.features
      .map((id) => `<span class="summary__tag">${escapeHTML(t(featureKey(id)))}</span>`)
      .join("");

    const block = (titleKey, goto, rows) => `
      <section class="summary__block">
        <div class="summary__head">
          <h4 class="summary__heading">${escapeHTML(t(titleKey))}</h4>
          <button type="button" class="summary__edit" data-goto="${goto}">${escapeHTML(t("wizard.summary.edit"))}</button>
        </div>
        <dl class="summary__list">${rows}</dl>
      </section>`;

    const row = (labelKey, html) => `<dt>${escapeHTML(t(labelKey))}</dt><dd>${html || "—"}</dd>`;

    summary.innerHTML =
      block("wizard.summary.project", 1,
        row("wizard.summary.type", d.projectType && escapeHTML(t(typeKey(d.projectType, "title")))) +
        row("wizard.summary.idea", escapeHTML(d.description))) +
      block("wizard.summary.details", 2,
        row("wizard.summary.features", `<div class="summary__tags">${tags}</div>`) +
        row("wizard.summary.budget", d.budget && escapeHTML(t(budgetKey(d.budget)))) +
        row("wizard.summary.timeline", d.timeline && escapeHTML(t(timelineKey(d.timeline))))) +
      block("wizard.summary.info", 3,
        row("wizard.summary.name", escapeHTML(d.name)) +
        row("wizard.summary.company", escapeHTML(d.company)) +
        row("wizard.summary.email", escapeHTML(d.email)) +
        row("wizard.summary.phone", escapeHTML(d.phone)));
  }

  summary.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-goto]");
    if (btn) goTo(Number(btn.dataset.goto));
  });

  /* ---------- Textos que dependen del paso actual ---------- */
  function updateStepTexts() {
    counter.textContent =
      step === SUCCESS ? t("wizard.done") : t("wizard.counter", { n: step, total: TOTAL_STEPS });

    if (step === SUCCESS) {
      btnNextLabel.textContent = t("wizard.buttons.close");
      wizard.querySelector("#success-text").innerHTML = t("wizard.success.text", { name: escapeHTML(successName) });
    } else {
      btnBack.textContent = t(step === 1 ? "wizard.buttons.cancel" : "wizard.buttons.back");
      btnNextLabel.textContent = t(step === TOTAL_STEPS ? "wizard.buttons.send" : "wizard.buttons.next");
    }
    if (step === TOTAL_STEPS) renderSummary();
  }

  /* ---------- Navegación entre pasos ---------- */
  function goTo(target, { focus = true } = {}) {
    const goingBack = target !== SUCCESS && step !== SUCCESS && target < step;
    step = target;

    panels.forEach((panel) => {
      const active = panel.dataset.step === String(target);
      panel.hidden = !active;
      panel.classList.toggle("is-back", active && goingBack);
    });

    const n = target === SUCCESS ? TOTAL_STEPS + 1 : target;
    indicators.forEach((li) => {
      const i = Number(li.dataset.stepIndicator);
      li.classList.toggle("is-active", i === n);
      li.classList.toggle("is-done", i < n);
      if (i === n) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
    progress.forEach((bar, i) => bar.classList.toggle("is-filled", i < n));

    btnBack.hidden = target === SUCCESS;
    updateStepTexts();

    body.scrollTop = 0;
    if (focus) {
      const panel = panels.find((p) => p.dataset.step === String(target));
      panel?.querySelector("input, textarea, select, button")?.focus({ preventScroll: true });
    }
  }

  btnBack.addEventListener("click", () => {
    if (step === 1) close();
    else goTo(step - 1);
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    if (step === SUCCESS) return close();
    if (!validateCurrentStep()) return;
    if (step < TOTAL_STEPS) return goTo(step + 1);

    await send();
  });

  /* ---------- Envío ---------- */
  function buildPayload(d, folio) {
    return {
      folio,
      language: getLanguage(),
      projectType: d.projectType,
      projectTypeLabel: t(typeKey(d.projectType, "title")),
      description: d.description,
      features: d.features,
      featuresLabel: d.features.map((id) => t(featureKey(id))).join(", "),
      budget: d.budget,
      timeline: d.timeline,
      name: d.name,
      company: d.company,
      email: d.email,
      phone: d.phone,
      createdAt: new Date().toISOString(),
    };
  }

  async function send() {
    const d = getData();
    const folio = createFolio();
    const payload = buildPayload(d, folio);

    btnNext.classList.add("is-loading");
    btnBack.disabled = true;

    try {
      if (CONFIG.FORM_ENDPOINT) {
        const res = await fetch(CONFIG.FORM_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } else {
        // Modo demostración: simula el envío
        await new Promise((r) => setTimeout(r, 1200));
        console.info("[wizard] Envío simulado. Configura FORM_ENDPOINT en js/config.js", payload);
      }

      submitted = true;
      successName = d.name.split(" ")[0];
      wizard.querySelector("#success-folio").textContent = folio;
      goTo(SUCCESS);
    } catch (err) {
      console.error("[wizard] Error al enviar:", err);
      setError("privacy", "send", { email: CONFIG.CONTACT_EMAIL });
    } finally {
      btnNext.classList.remove("is-loading");
      btnBack.disabled = false;
    }
  }

  function reset() {
    form.reset();
    descriptionCount.textContent = "0";
    form.querySelectorAll("[data-error-for]").forEach((el) => {
      el.textContent = "";
      el.dataset.errorKey = "";
    });
    form.querySelectorAll(".has-error").forEach((el) => el.classList.remove("has-error"));
    submitted = false;
  }

  /* ---------- Abrir / cerrar ---------- */
  function open(preselect) {
    if (submitted) reset();
    lastFocused = document.activeElement;

    if (preselect) {
      const radio = form.querySelector(`input[name="projectType"][value="${CSS.escape(preselect)}"]`);
      if (radio) radio.checked = true;
    }

    wizard.hidden = false;
    wizard.classList.remove("is-closing");
    document.body.classList.add("is-locked");
    goTo(1, { focus: false });
    requestAnimationFrame(() => wizard.querySelector(".wizard__close").focus());
  }

  function close() {
    if (wizard.hidden) return;
    wizard.classList.add("is-closing");
    setTimeout(() => {
      wizard.hidden = true;
      wizard.classList.remove("is-closing");
      document.body.classList.remove("is-locked");
      lastFocused?.focus?.();
    }, 230);
  }

  // Botones que abren el wizard (header, hero, servicios, CTA...)
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-open-wizard]");
    if (trigger) {
      e.preventDefault();
      open(trigger.dataset.openWizard);
    }
  });

  // Tarjetas de servicio: abrir también con Enter / Espacio
  document.querySelectorAll('[data-open-wizard][role="button"]').forEach((el) => {
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open(el.dataset.openWizard);
      }
    });
  });

  wizard.querySelectorAll("[data-close-wizard]").forEach((el) => el.addEventListener("click", close));

  // Escape para cerrar y Tab atrapado dentro del modal
  wizard.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return close();
    if (e.key !== "Tab") return;

    const focusables = [
      ...wizard.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])'),
    ].filter((el) => !el.closest("[hidden]") && el.offsetParent !== null);

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  // Cambio de idioma con el wizard abierto: se conservan los datos capturados
  onLanguageChange(() => {
    updateStepTexts();
    retranslateErrors();
  });

  updateStepTexts();
  renderIcons(wizard);
}
