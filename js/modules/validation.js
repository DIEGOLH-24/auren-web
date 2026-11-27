/* ==========================================================
   VALIDACIÓN DEL WIZARD (lógica pura, sin DOM)

   Cada paso devuelve un objeto { campo: claveDeError | null }.
   Las claves se traducen después con t("wizard.errors.<clave>").
   Al no depender del navegador, se prueba en tests/unit/validation.test.js
   ========================================================== */

export const MIN_DESCRIPTION_LENGTH = 10;
export const MIN_NAME_LENGTH = 3;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const isValidEmail = (email = "") => EMAIL_RE.test(email.trim());

/** Acepta 10 a 13 dígitos ignorando espacios, guiones, paréntesis y "+". */
export const isValidPhone = (phone = "") => /^\d{10,13}$/.test(phone.replace(/[\s()+-]/g, ""));

const RULES = {
  // El orden de las claves = orden en pantalla (el foco va al primer campo con error)
  1: (d) => ({
    description: (d.description ?? "").trim().length >= MIN_DESCRIPTION_LENGTH ? null : "description",
    projectType: d.projectType ? null : "projectType",
  }),
  2: (d) => ({
    features: d.features?.length ? null : "features",
  }),
  3: (d) => ({
    name: (d.name ?? "").trim().length >= MIN_NAME_LENGTH ? null : "name",
    email: isValidEmail(d.email) ? null : "email",
    phone: isValidPhone(d.phone) ? null : "phone",
  }),
  4: (d) => ({
    privacy: d.privacy ? null : "privacy",
  }),
};

/** Valida un paso. Devuelve { errors, isValid, firstInvalid }. */
export function validateStep(step, data) {
  const rule = RULES[step];
  if (!rule) throw new Error(`Paso de wizard desconocido: ${step}`);

  const errors = rule(data);
  const firstInvalid = Object.keys(errors).find((field) => errors[field]) ?? null;
  return { errors, isValid: firstInvalid === null, firstInvalid };
}

/** Folio legible para el cliente: AUR-AAMMDD-XXXX */
export function createFolio(date = new Date(), random = Math.random) {
  const yy = String(date.getFullYear()).slice(2);
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const suffix = random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "0");
  return `AUR-${yy}${mm}${dd}-${suffix}`;
}
