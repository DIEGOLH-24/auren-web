/* ==========================================================
   INTERNACIONALIZACIÓN (ES / EN)

   En el HTML:
     data-i18n="clave"            → reemplaza el texto
     data-i18n-html="clave"       → reemplaza el HTML (solo textos propios)
     data-i18n-attr="aria-label:clave; placeholder:clave2"

   En JavaScript:
     t("wizard.counter", { n: 1, total: 4 })
     onLanguageChange(() => volverARenderizar())

   Para compartir la versión en inglés: tu-sitio.com/?lang=en
   ========================================================== */
import es from "./locales/es.js";
import en from "./locales/en.js";
import { translate, resolveLanguage, pickLocalized } from "./translate.js";

const DICTIONARIES = { es, en };
export const SUPPORTED_LANGUAGES = Object.keys(DICTIONARIES);
const STORAGE_KEY = "auren-lang";
const listeners = new Set();

function readStoredLanguage() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // modo privado o almacenamiento bloqueado
  }
}

let currentLang = resolveLanguage({
  queryLang: new URLSearchParams(location.search).get("lang"),
  storedLang: readStoredLanguage(),
  browserLang: navigator.language,
  supported: SUPPORTED_LANGUAGES,
});

export const getLanguage = () => currentLang;

export const t = (key, vars) => translate(DICTIONARIES, currentLang, key, vars);

export const localized = (value) => pickLocalized(value, currentLang);

export function onLanguageChange(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

/** Aplica las traducciones a todos los elementos marcados dentro de `root`. */
export function applyTranslations(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });

  root.querySelectorAll("[data-i18n-html]").forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });

  root.querySelectorAll("[data-i18n-attr]").forEach((el) => {
    el.dataset.i18nAttr.split(";").forEach((pair) => {
      const [attr, key] = pair.split(":").map((s) => s.trim());
      if (attr && key) el.setAttribute(attr, t(key));
    });
  });
}

function updateDocument() {
  document.documentElement.lang = currentLang;
  document.title = t("meta.title");
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("meta.description"));

  document.querySelectorAll("[data-lang-option]").forEach((btn) => {
    const active = btn.dataset.langOption === currentLang;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

export function setLanguage(lang) {
  if (!SUPPORTED_LANGUAGES.includes(lang) || lang === currentLang) return;
  currentLang = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* sin almacenamiento: el idioma solo dura esta visita */
  }
  updateDocument();
  applyTranslations();
  listeners.forEach((cb) => cb(lang));
}

/** Conecta los botones ES / EN y traduce la página por primera vez. */
export function initI18n() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-lang-option]");
    if (btn) setLanguage(btn.dataset.langOption);
  });
  updateDocument();
  applyTranslations();
}
