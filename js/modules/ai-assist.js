/* ==========================================================
   AUTOLLENADO CON IA (navegador)

   Flujo: descripción → POST /api/cotizar → sugerencia → wizard.

   Decisiones:
   - Se valida la descripción ANTES de llamar al servidor: no gastamos
     una llamada (ni cuota) en un texto que el servidor va a rechazar.
   - Se envía SOLO { description }: nada de nombre, correo ni teléfono.
   - Timeout propio de 15 s: el usuario no debe quedarse esperando
     si la red o el servidor se cuelgan.
   - La respuesta se vuelve a pasar por sanitizeSuggestion: el navegador
     no confía ciegamente en el servidor (defensa en profundidad).
   - La IA solo SUGIERE: el wizard marca los campos y el cliente revisa.
   ========================================================== */
import { CONFIG } from "../config.js";
import { t, getLanguage, onLanguageChange } from "../i18n/index.js";
import { checkDescription, sanitizeSuggestion, hasContent } from "../ai/suggestion.js";

const CLIENT_TIMEOUT_MS = 15_000;

/** Error con la clave de traducción del mensaje que verá el usuario. */
class AssistError extends Error {
  constructor(key) {
    super(key);
    this.key = `wizard.ai.errors.${key}`;
  }
}

async function fetchSuggestion(endpoint, description) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ description }),
      signal: controller.signal,
    });
    if (res.status === 429) throw new AssistError("rateLimited");
    if (!res.ok) throw new AssistError("unavailable");

    const body = await res.json();
    return sanitizeSuggestion(body?.suggestion);
  } catch (err) {
    // Red caída, timeout, JSON roto... para el usuario todo es "no disponible".
    throw err instanceof AssistError ? err : new AssistError("unavailable");
  } finally {
    clearTimeout(timer);
  }
}

/** "Listo: llenamos el tipo de proyecto, 3 funcionalidades y el plazo…" en el idioma actual. */
function successMessage({ type, features, timeline }) {
  const parts = [];
  if (type) parts.push(t("wizard.ai.fields.type"));
  if (features) parts.push(t(features === 1 ? "wizard.ai.fields.featuresOne" : "wizard.ai.fields.featuresMany", { n: features }));
  if (timeline) parts.push(t("wizard.ai.fields.timeline"));
  // Intl.ListFormat une la lista con las reglas de cada idioma ("a, b y c" / "a, b, and c")
  const fields = new Intl.ListFormat(getLanguage(), { type: "conjunction" }).format(parts);
  return t("wizard.ai.success", { fields });
}

/**
 * @param {object} options
 * @param {HTMLElement} options.root       contenedor #ai-assist
 * @param {HTMLTextAreaElement} options.textarea
 * @param {(suggestion) => void} options.onSuggestion  aplica la sugerencia en el wizard
 * @returns {{ reset(): void }}
 */
export function initAiAssist({ root, textarea, onSuggestion, endpoint = CONFIG.AI_ENDPOINT }) {
  const noop = { reset() {} };
  if (!root) return noop;
  if (!endpoint) {
    root.hidden = true; // sin servidor configurado, el wizard funciona igual que antes
    return noop;
  }
  root.hidden = false;

  const button = root.querySelector("[data-ai-button]");
  const status = root.querySelector("[data-ai-status]");

  /*
   * El estado se guarda como datos (clave o conteos), no como texto,
   * para poder volver a traducirlo si el usuario cambia de idioma.
   */
  let state = null; // { tone: "info"|"success"|"error", key?, counts? }
  let busy = false;

  function render() {
    status.dataset.tone = state?.tone ?? "";
    status.textContent = !state ? "" : state.counts ? successMessage(state.counts) : t(state.key);
  }

  function setState(next) {
    state = next;
    render();
  }

  function setBusy(value) {
    busy = value;
    button.disabled = value;
    button.classList.toggle("is-loading", value);
    root.setAttribute("aria-busy", String(value));
  }

  async function run() {
    if (busy) return;

    const check = checkDescription(textarea.value);
    if (!check.ok) {
      setState({ tone: "error", key: check.error === "too_long" ? "wizard.ai.errors.tooLong" : "wizard.ai.errors.tooShort" });
      textarea.focus();
      return;
    }

    setBusy(true);
    setState({ tone: "info", key: "wizard.ai.loading" });
    try {
      const suggestion = await fetchSuggestion(endpoint, check.value);
      if (!hasContent(suggestion)) {
        setState({ tone: "info", key: "wizard.ai.empty" });
        return;
      }
      onSuggestion(suggestion);
      setState({
        tone: "success",
        counts: { type: Boolean(suggestion.projectType), features: suggestion.features.length, timeline: Boolean(suggestion.timeline) },
      });
    } catch (err) {
      setState({ tone: "error", key: err.key ?? "wizard.ai.errors.unavailable" });
    } finally {
      setBusy(false);
    }
  }

  button.addEventListener("click", run);
  onLanguageChange(render);

  return {
    reset() {
      setState(null);
    },
  };
}
