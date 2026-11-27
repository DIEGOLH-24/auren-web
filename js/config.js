/* ==========================================================
   CONFIGURACIÓN GENERAL
   ========================================================== */
export const CONFIG = {
  /*
   * URL a donde se envía la cotización (método POST, formato JSON).
   * Ejemplo con Formspree (gratis): "https://formspree.io/f/TU_ID"
   * Si se deja vacío, el envío se SIMULA (útil para desarrollo).
   */
  FORM_ENDPOINT: "",

  /*
   * Función de servidor que sugiere opciones con IA (api/cotizar.js en Vercel).
   * La API key de Gemini vive SOLO en el servidor, nunca aquí.
   * Si se deja vacío, el bloque "Llenar el asistente con IA" se oculta.
   */
  AI_ENDPOINT: "/api/cotizar",

  /* Correo que se muestra si ocurre un error al enviar */
  CONTACT_EMAIL: "contacto@auren.dev",

  /* Cambio automático de testimonios (milisegundos). 0 = desactivado */
  TESTIMONIALS_AUTOPLAY: 7000,
};
