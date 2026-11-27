/* ==========================================================
   OPCIONES DEL WIZARD DE COTIZACIÓN
   Aquí solo van los identificadores e iconos.
   Los textos de cada opción están en js/i18n/locales/ (es.js / en.js),
   bajo wizard.types, wizard.features, wizard.budgets y wizard.timelines.
   Para agregar una opción: añádela aquí y su texto en AMBOS idiomas.
   ========================================================== */

/* Paso 1 — Tipo de proyecto */
export const PROJECT_TYPES = [
  { id: "web", icon: "laptop" },
  { id: "ecommerce", icon: "cart" },
  { id: "system", icon: "layers" },
  { id: "other", icon: "code" },
];

/* Paso 2 — Funcionalidades */
export const FEATURES = [
  { id: "reservations", icon: "calendar" },
  { id: "payments", icon: "credit-card" },
  { id: "catalog", icon: "package" },
  { id: "admin", icon: "dashboard" },
  { id: "users", icon: "user" },
  { id: "blog", icon: "file-text" },
  { id: "multilang", icon: "globe" },
  { id: "integrations", icon: "plug" },
  { id: "seo", icon: "search" },
  { id: "chat", icon: "message" },
  { id: "unsure", icon: "star" },
];

/* Paso 2 — Presupuesto (el primero vacío = "Selecciona una opción") */
export const BUDGETS = ["", "lt15k", "15k-40k", "40k-80k", "gt80k", "unknown"];

/* Paso 2 — Plazo */
export const TIMELINES = ["", "asap", "1m", "1-3m", "flexible"];
