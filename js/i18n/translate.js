/* ==========================================================
   FUNCIONES PURAS DE TRADUCCIÓN (sin DOM)
   Se separan para poder probarlas con node:test.
   ========================================================== */

/** Busca una clave con puntos ("wizard.step1.title") dentro de un diccionario. */
export function lookup(dict, key) {
  return key.split(".").reduce((node, part) => (node == null ? undefined : node[part]), dict);
}

/** Sustituye {variables} dentro de un texto. */
export function interpolate(text, vars = {}) {
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

/**
 * Traduce una clave. Si no existe en el idioma pedido usa el de respaldo,
 * y si tampoco existe devuelve la clave (así se nota en pantalla qué falta).
 */
export function translate(dicts, lang, key, vars, fallbackLang = "es") {
  const value = lookup(dicts[lang], key) ?? lookup(dicts[fallbackLang], key);
  return typeof value === "string" ? interpolate(value, vars) : key;
}

/** Devuelve todas las claves "hoja" de un diccionario: ["meta.title", ...]. */
export function flattenKeys(obj, prefix = "") {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object" ? flattenKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`]
  );
}

/** Elige el idioma inicial: ?lang= en la URL → guardado → navegador → respaldo. */
export function resolveLanguage({ queryLang, storedLang, browserLang, supported, fallback = "es" }) {
  const candidates = [queryLang, storedLang, browserLang?.slice(0, 2)];
  return candidates.find((l) => l && supported.includes(l.toLowerCase()))?.toLowerCase() ?? fallback;
}

/** Para contenido bilingüe en js/data: { es: "...", en: "..." } → texto en el idioma actual. */
export function pickLocalized(value, lang, fallbackLang = "es") {
  if (value && typeof value === "object") return value[lang] ?? value[fallbackLang] ?? "";
  return value ?? "";
}
