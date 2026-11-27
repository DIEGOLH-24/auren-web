/* ==========================================================
   EVALUACIÓN CONTRA EL MODELO REAL

   Uso:
     npm run eval                                  (lee GEMINI_API_KEY de .env.local)
     npm run eval -- --model gemini-3.1-flash-lite
     npm run eval -- --only es-billing-portal,gibberish --delay 0

   Usa las MISMAS funciones que producción (requestSuggestion +
   sanitizeSuggestion): si aquí sale bien, es lo que verá el cliente.

   --delay (ms entre llamadas, por defecto 4500): el plan gratuito
   limita las peticiones por minuto; sin pausa, los últimos casos
   fallarían con 429 y la métrica mediría la cuota, no el modelo.
   ========================================================== */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { parseArgs } from "node:util";
import { requestSuggestion, DEFAULT_MODEL } from "../server/gemini.js";
import { sanitizeSuggestion } from "../js/ai/suggestion.js";
import { scoreCase, summarize } from "./metrics.js";

const { values: args } = parseArgs({
  options: {
    model: { type: "string" },
    only: { type: "string" },
    delay: { type: "string", default: "4500" },
  },
});

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("Falta GEMINI_API_KEY. Copia .env.example a .env.local y pon tu clave.");
  process.exit(1);
}

const model = args.model || process.env.GEMINI_MODEL || DEFAULT_MODEL;
const delayMs = Number(args.delay);
const only = args.only ? new Set(args.only.split(",").map((s) => s.trim())) : null;

const dataset = JSON.parse(await readFile(new URL("./dataset.json", import.meta.url), "utf8"));
const cases = only ? dataset.filter((c) => only.has(c.id)) : dataset;
if (!cases.length) {
  console.error("Ningún caso coincide con --only.");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (v) => (v === null ? "n/a" : `${(v * 100).toFixed(1)}%`);
const fmt = (s) => JSON.stringify({ projectType: s.projectType, features: s.features, timeline: s.timeline });

console.log(`Modelo: ${model} · ${cases.length} casos · pausa ${delayMs} ms\n`);

const results = [];
for (const [i, testCase] of cases.entries()) {
  if (i > 0 && delayMs > 0) await sleep(delayMs);

  const started = performance.now();
  let suggestion = null;
  let discarded = [];
  let error = null;
  try {
    const raw = await requestSuggestion(testCase.input, { apiKey, model });
    ({ discarded, ...suggestion } = sanitizeSuggestion(raw));
  } catch (err) {
    error = err.code ? `ai_${err.code}` : err.message;
  }
  const latencyMs = Math.round(performance.now() - started);

  const score = scoreCase(testCase.expected, { suggestion, discarded, latencyMs, error });
  const passed = !error && score.projectTypeCorrect && score.timelineCorrect && score.featuresExact;
  console.log(`${passed ? "✓" : "✗"} ${testCase.id.padEnd(28)} ${String(latencyMs).padStart(5)} ms${error ? `  (${error})` : ""}`);

  results.push({ id: testCase.id, input: testCase.input, expected: testCase.expected, suggestion, discarded, passed, score });
}

const summary = summarize(results.map((r) => r.score));

console.log(`
Resumen
  Tipo de proyecto (acierto)     ${pct(summary.projectTypeAccuracy)}
  Plazo (acierto)                ${pct(summary.timelineAccuracy)}
  Funcionalidades exactas        ${pct(summary.featuresExactMatch)}
  Funcionalidades P / R / F1     ${pct(summary.features.precision)} / ${pct(summary.features.recall)} / ${pct(summary.features.f1)}
  Alucinaciones descartadas      ${summary.hallucinations}
  Latencia p50 / p95             ${summary.latencyMs.p50 ?? "n/a"} ms / ${summary.latencyMs.p95 ?? "n/a"} ms
  Errores                        ${summary.errors}`);

const failed = results.filter((r) => !r.passed);
if (failed.length) {
  console.log("\nCasos fallidos");
  for (const r of failed) {
    console.log(`\n  ${r.id}`);
    console.log(`    esperado: ${fmt(r.expected)}`);
    console.log(`    predicho: ${r.score.error ? r.score.error : fmt(r.suggestion)}`);
    if (r.discarded.length) console.log(`    descartado: ${JSON.stringify(r.discarded)}`);
  }
}

const dir = new URL("./results/", import.meta.url);
await mkdir(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const file = new URL(`${stamp}_${model}.json`, dir);
await writeFile(file, JSON.stringify({ model, date: new Date().toISOString(), delayMs, summary, results }, null, 2));
console.log(`\nResultados guardados en evals/results/${stamp}_${model}.json`);
