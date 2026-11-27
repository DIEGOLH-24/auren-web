/* ==========================================================
   LÍMITE DE PETICIONES POR IP (ventana deslizante, en memoria)

   Protege la cuota gratuita de Gemini contra abuso o un bucle accidental.

   Limitación conocida: la memoria es POR INSTANCIA de la función.
   Si Vercel levanta varias instancias, cada una cuenta por separado,
   y el contador se pierde cuando la instancia se apaga. Para un sitio
   pequeño es suficiente; en producción seria lo correcto es un almacén
   compartido (Redis / Upstash) con la misma lógica.

   `now` se inyecta para probar el paso del tiempo sin esperar.
   ========================================================== */

/** Por encima de este número de IPs se limpian las entradas viejas (evita crecer sin fin). */
const SWEEP_THRESHOLD = 5_000;

export function createRateLimiter({ limit = 10, windowMs = 60_000, now = Date.now } = {}) {
  /** @type {Map<string, number[]>} IP → marcas de tiempo de sus peticiones recientes */
  const hits = new Map();

  const recentFor = (key, t) => (hits.get(key) ?? []).filter((ts) => t - ts < windowMs);

  function sweep(t) {
    for (const [key] of hits) {
      const recent = recentFor(key, t);
      if (recent.length) hits.set(key, recent);
      else hits.delete(key);
    }
  }

  return {
    /** Registra una petición. Devuelve { allowed, retryAfterSeconds }. */
    check(key) {
      const t = now();
      if (hits.size > SWEEP_THRESHOLD) sweep(t);

      const recent = recentFor(key, t);
      if (recent.length >= limit) {
        hits.set(key, recent);
        // La petición más vieja de la ventana es la próxima en "expirar"
        const retryAfterSeconds = Math.max(1, Math.ceil((recent[0] + windowMs - t) / 1000));
        return { allowed: false, retryAfterSeconds };
      }
      recent.push(t);
      hits.set(key, recent);
      return { allowed: true, retryAfterSeconds: 0 };
    },
    /** Solo para pruebas y diagnóstico. */
    size: () => hits.size,
  };
}
