/* ==========================================================
   MÉTRICAS DE EVALUACIÓN (puras, sin red)

   Por caso:
   - Tipo y plazo: acierto exacto (null esperado = el modelo debía decir "unknown").
   - Funcionalidades: es multietiqueta, así que se cuentan
       TP (sugerida y correcta), FP (sugerida de más), FN (faltó).
   - Alucinaciones: opciones que el modelo inventó y sanitizeSuggestion descartó.

   En el resumen, precisión / recall / F1 son MICRO: se suman TP, FP y FN
   de todos los casos y luego se calcula. Así un caso con 4 funcionalidades
   pesa más que uno con 0, que es lo justo para "¿qué tan buenas son las casillas?".

   Precisión alta = rara vez marca de más (lo que más molesta al cliente).
   Recall alto    = rara vez se le olvida algo.
   ========================================================== */

const EMPTY = Object.freeze({ projectType: null, features: [], timeline: null });

/**
 * @param {{ projectType: string|null, features: string[], timeline: string|null }} expected
 * @param {{ suggestion?: object, discarded?: object[], latencyMs?: number, error?: string }} result
 */
export function scoreCase(expected, { suggestion, discarded = [], latencyMs = null, error = null } = {}) {
  // Si la llamada falló, se puntúa como si no hubiera sugerido nada (y se cuenta el error).
  const predicted = error ? EMPTY : { ...EMPTY, ...suggestion };
  const predictedFeatures = predicted.features ?? [];

  const truePositives = predictedFeatures.filter((f) => expected.features.includes(f));
  const falsePositives = predictedFeatures.filter((f) => !expected.features.includes(f));
  const falseNegatives = expected.features.filter((f) => !predictedFeatures.includes(f));

  return {
    projectTypeCorrect: (predicted.projectType ?? null) === expected.projectType,
    timelineCorrect: (predicted.timeline ?? null) === expected.timeline,
    featuresExact: falsePositives.length === 0 && falseNegatives.length === 0,
    truePositives,
    falsePositives,
    falseNegatives,
    hallucinations: discarded.length,
    latencyMs,
    error,
  };
}

/** Percentil por "rango más cercano": simple de explicar y sin interpolación. */
export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}

const ratio = (num, den) => (den === 0 ? null : num / den); // null = no se puede calcular, no "0%"

/** @param {ReturnType<typeof scoreCase>[]} scores */
export function summarize(scores) {
  const n = scores.length;
  const count = (fn) => scores.filter(fn).length;
  const sum = (fn) => scores.reduce((acc, s) => acc + fn(s), 0);

  const tp = sum((s) => s.truePositives.length);
  const fp = sum((s) => s.falsePositives.length);
  const fn = sum((s) => s.falseNegatives.length);

  const precision = ratio(tp, tp + fp);
  const recall = ratio(tp, tp + fn);
  const f1 = precision === null || recall === null || precision + recall === 0 ? null : (2 * precision * recall) / (precision + recall);

  // La latencia solo se mide en llamadas exitosas (un timeout no es "lento", es un error)
  const latencies = scores.filter((s) => !s.error && typeof s.latencyMs === "number").map((s) => s.latencyMs);

  return {
    cases: n,
    projectTypeAccuracy: ratio(count((s) => s.projectTypeCorrect), n),
    timelineAccuracy: ratio(count((s) => s.timelineCorrect), n),
    featuresExactMatch: ratio(count((s) => s.featuresExact), n),
    features: { truePositives: tp, falsePositives: fp, falseNegatives: fn, precision, recall, f1 },
    hallucinations: sum((s) => s.hallucinations),
    latencyMs: { p50: percentile(latencies, 50), p95: percentile(latencies, 95) },
    errors: count((s) => s.error),
  };
}
