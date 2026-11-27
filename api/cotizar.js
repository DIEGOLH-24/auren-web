/* ==========================================================
   POST /api/cotizar   (función de Vercel, formato Web-standard)

   Recibe { description } y responde { suggestion, discarded }.

   Por qué un servidor y no llamar a Gemini desde el navegador:
   la API key tiene que quedarse en el servidor (variable de entorno).
   Cualquier cosa enviada al navegador es pública.

   El orden de las validaciones es intencional: primero lo barato
   y lo que no depende de nadie (método, JSON, descripción), y solo
   al final lo que gasta cuota (límite por IP → clave → Gemini).
   Así una petición inválida nunca consume una llamada al modelo.

   Privacidad: NUNCA se registra la descripción del cliente.
   Solo se registran las opciones descartadas y códigos de error.

   `handleCotizar` recibe sus dependencias (env, fetch, limitador)
   para poder probarlo con un Gemini simulado.
   ========================================================== */
import { checkDescription, sanitizeSuggestion } from "../js/ai/suggestion.js";
import { requestSuggestion, AiError, DEFAULT_MODEL } from "../server/gemini.js";
import { createRateLimiter } from "../server/rate-limit.js";

/* Un limitador por instancia (ver server/rate-limit.js). */
const defaultLimiter = createRateLimiter({ limit: 10, windowMs: 60_000 });

/* AiError.code → estado HTTP. 504 = el modelo tardó; 503 = sin cuota; 502 = respuesta mala o error de Google. */
const AI_ERROR_STATUS = { timeout: 504, quota: 503, upstream: 502, bad_response: 502 };

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store", // cada respuesta es para una descripción concreta
      ...headers,
    },
  });
}

/*
 * IP del cliente. En Vercel la plataforma escribe `x-forwarded-for`
 * (el cliente no puede falsificar el primer valor). Fuera de Vercel
 * este header sí se puede falsificar: tenlo en cuenta si cambias de hosting.
 */
export function clientIp(request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}

export async function handleCotizar(
  request,
  // timeoutMs solo se cambia en pruebas (para no esperar 10 s)
  { env = process.env, fetchImpl = globalThis.fetch, limiter = defaultLimiter, timeoutMs } = {}
) {
  // 1. Método
  if (request.method !== "POST") {
    return json(405, { error: "method_not_allowed" }, { Allow: "POST" });
  }

  // 2. JSON válido
  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "invalid_json" });
  }

  // 3. Descripción (mismas reglas que el navegador)
  const check = checkDescription(body?.description);
  if (!check.ok) return json(400, { error: check.error });

  // 4. Límite por IP
  const { allowed, retryAfterSeconds } = limiter.check(clientIp(request));
  if (!allowed) {
    return json(429, { error: "rate_limited" }, { "Retry-After": String(retryAfterSeconds) });
  }

  // 5. Clave configurada
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("[api/cotizar] GEMINI_API_KEY no está configurada");
    return json(503, { error: "not_configured" });
  }

  // 6. Modelo → 7. Validación de su respuesta
  try {
    const raw = await requestSuggestion(check.value, {
      apiKey,
      model: env.GEMINI_MODEL || DEFAULT_MODEL,
      fetchImpl,
      timeoutMs,
    });
    const { discarded, ...suggestion } = sanitizeSuggestion(raw);

    // Solo se registran las opciones inventadas (sirve para vigilar el modelo), nunca la descripción.
    if (discarded.length) console.warn("[api/cotizar] opciones descartadas:", JSON.stringify(discarded));

    return json(200, { suggestion, discarded });
  } catch (err) {
    if (err instanceof AiError) {
      console.error(`[api/cotizar] ai_${err.code}`);
      return json(AI_ERROR_STATUS[err.code] ?? 502, { error: `ai_${err.code}` });
    }
    console.error("[api/cotizar] error inesperado:", err?.name);
    return json(500, { error: "internal" });
  }
}

/* Formato Web-standard de Vercel: un objeto con `fetch(request)`. */
export default {
  fetch: (request) => handleCotizar(request),
};
