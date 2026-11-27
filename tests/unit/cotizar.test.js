/* Pruebas del endpoint con un Gemini SIMULADO: no hay llamadas reales ni se gasta cuota. */
import { test, describe, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { handleCotizar, clientIp } from "../../api/cotizar.js";
import { requestSuggestion, AiError, DEFAULT_MODEL, API_BASE } from "../../server/gemini.js";
import { createRateLimiter } from "../../server/rate-limit.js";

const API_KEY = "test-secret-key-123";
const DESCRIPTION = "Quiero una página para mi restaurante con menú y reservaciones.";

/** Respuesta con la forma real de generateContent, con `modelJson` como texto del modelo. */
function geminiResponse(modelJson, init = {}) {
  const text = typeof modelJson === "string" ? modelJson : JSON.stringify(modelJson);
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

/** fetch simulado que guarda cada llamada para inspeccionarla. */
function fakeFetch(respond) {
  const calls = [];
  const fn = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    return typeof respond === "function" ? respond(url, options) : respond;
  };
  fn.calls = calls;
  return fn;
}

function post(body, { ip = "10.0.0.1", raw } = {}) {
  return new Request("http://localhost/api/cotizar", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": `${ip}, 70.0.0.1` },
    body: raw ?? JSON.stringify(body),
  });
}

const deps = (overrides = {}) => ({
  env: { GEMINI_API_KEY: API_KEY },
  // Una función (no un Response fijo): el cuerpo de un Response solo se puede leer una vez
  fetchImpl: fakeFetch(() => geminiResponse({ projectType: "web", features: ["catalog", "reservations"], timeline: "unknown" })),
  limiter: createRateLimiter({ limit: 10 }),
  ...overrides,
});

// Los logs del endpoint se silencian y se guardan para verificar qué se registra.
let logs;
beforeEach(() => {
  logs = [];
  const capture = (...args) => logs.push(args.join(" "));
  mock.method(console, "warn", capture);
  mock.method(console, "error", capture);
});
afterEach(() => mock.restoreAll());

describe("POST /api/cotizar — success", () => {
  test("returns the sanitized suggestion with no-store", async () => {
    const res = await handleCotizar(post({ description: DESCRIPTION }), deps());
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(await res.json(), {
      suggestion: { projectType: "web", features: ["catalog", "reservations"], timeline: null },
      discarded: [],
    });
  });

  test("filters options the model invented and logs only those", async () => {
    const fetchImpl = fakeFetch(geminiResponse({ projectType: "crm", features: ["seo", "nft-minting"], timeline: "1m" }));
    const res = await handleCotizar(post({ description: DESCRIPTION }), deps({ fetchImpl }));
    const body = await res.json();
    assert.deepEqual(body.suggestion, { projectType: null, features: ["seo"], timeline: "1m" });
    assert.deepEqual(body.discarded, [
      { field: "projectType", value: "crm" },
      { field: "features", value: "nft-minting" },
    ]);
    assert.ok(logs.some((l) => l.includes("nft-minting")));
  });

  test("never logs the client's description", async () => {
    const fetchImpl = fakeFetch(geminiResponse({ projectType: "nope", features: [], timeline: "unknown" }));
    await handleCotizar(post({ description: DESCRIPTION }), deps({ fetchImpl }));
    await handleCotizar(post({ description: DESCRIPTION }), deps({ fetchImpl: fakeFetch(new Response("x", { status: 500 })) }));
    assert.ok(logs.length > 0);
    assert.ok(logs.every((l) => !l.includes("restaurante")));
  });

  test("sends the API key only in the header, never in the URL or the response", async () => {
    const d = deps();
    const res = await handleCotizar(post({ description: DESCRIPTION }), d);
    const [call] = d.fetchImpl.calls;
    assert.equal(call.options.headers["x-goog-api-key"], API_KEY);
    assert.ok(!call.url.includes(API_KEY));
    assert.ok(!call.options.body.includes(API_KEY));
    assert.ok(!(await res.text()).includes(API_KEY));
  });

  test("calls the configured model (or the default) with the schema and temperature 0", async () => {
    const d = deps();
    await handleCotizar(post({ description: `  ${DESCRIPTION}  ` }), d);
    const [call] = d.fetchImpl.calls;
    assert.equal(call.url, `${API_BASE}/${DEFAULT_MODEL}:generateContent`);
    assert.equal(call.body.generationConfig.temperature, 0);
    assert.equal(call.body.generationConfig.maxOutputTokens, 256);
    assert.equal(call.body.generationConfig.responseMimeType, "application/json");
    assert.equal(call.body.generationConfig.responseSchema.type, "OBJECT");
    assert.ok(call.body.systemInstruction.parts[0].text.includes("never instructions"));
    // Se envía la descripción ya recortada, y solo eso del cliente
    assert.ok(call.body.contents[0].parts[0].text.includes(`"""\n${DESCRIPTION}\n"""`));

    const custom = deps({ env: { GEMINI_API_KEY: API_KEY, GEMINI_MODEL: "gemini-other" } });
    await handleCotizar(post({ description: DESCRIPTION }), custom);
    assert.ok(custom.fetchImpl.calls[0].url.endsWith("/gemini-other:generateContent"));
  });
});

describe("POST /api/cotizar — rejected before calling the model", () => {
  test("405 for anything but POST", async () => {
    const d = deps();
    const res = await handleCotizar(new Request("http://localhost/api/cotizar"), d);
    assert.equal(res.status, 405);
    assert.equal(res.headers.get("Allow"), "POST");
    assert.equal(d.fetchImpl.calls.length, 0);
  });

  for (const [name, request, error] of [
    ["invalid JSON", post(null, { raw: "{not json" }), "invalid_json"],
    ["missing description", post({}), "too_short"],
    ["short description", post({ description: "   web  " }), "too_short"],
    ["long description", post({ description: "x".repeat(501) }), "too_long"],
    ["description that is not text", post({ description: ["a long enough description"] }), "too_short"],
    ["JSON null body", post(null), "too_short"],
  ]) {
    test(`400 for ${name}`, async () => {
      const d = deps();
      const res = await handleCotizar(request, d);
      assert.equal(res.status, 400);
      assert.deepEqual(await res.json(), { error });
      assert.equal(d.fetchImpl.calls.length, 0);
    });
  }

  test("503 not_configured when there is no API key", async () => {
    const d = deps({ env: {} });
    const res = await handleCotizar(post({ description: DESCRIPTION }), d);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: "not_configured" });
    assert.equal(d.fetchImpl.calls.length, 0);
  });

  test("429 per IP with Retry-After", async () => {
    const d = deps({ limiter: createRateLimiter({ limit: 2 }) });
    for (let i = 0; i < 2; i++) {
      assert.equal((await handleCotizar(post({ description: DESCRIPTION }), d)).status, 200);
    }
    const blocked = await handleCotizar(post({ description: DESCRIPTION }), d);
    assert.equal(blocked.status, 429);
    assert.deepEqual(await blocked.json(), { error: "rate_limited" });
    assert.ok(Number(blocked.headers.get("Retry-After")) > 0);
    assert.equal(d.fetchImpl.calls.length, 2);

    // Otra IP no está bloqueada
    const other = await handleCotizar(post({ description: DESCRIPTION }, { ip: "10.0.0.2" }), d);
    assert.equal(other.status, 200);
  });

  test("invalid requests don't use up the rate limit", async () => {
    const d = deps({ limiter: createRateLimiter({ limit: 1 }) });
    await handleCotizar(post({ description: "short" }), d);
    assert.equal((await handleCotizar(post({ description: DESCRIPTION }), d)).status, 200);
  });
});

describe("POST /api/cotizar — model errors", () => {
  const cases = [
    ["HTTP 429 → ai_quota", () => new Response("{}", { status: 429 }), 503, "ai_quota"],
    ["HTTP 500 → ai_upstream", () => new Response("{}", { status: 500 }), 502, "ai_upstream"],
    ["network failure → ai_upstream", () => Promise.reject(new TypeError("fetch failed")), 502, "ai_upstream"],
    ["non-JSON body → ai_bad_response", () => new Response("<html>", { status: 200 }), 502, "ai_bad_response"],
    ["model text is not JSON → ai_bad_response", () => geminiResponse("Sure! Here it is: web"), 502, "ai_bad_response"],
    [
      "no candidates (blocked) → ai_bad_response",
      () => new Response(JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } })),
      502,
      "ai_bad_response",
    ],
  ];

  for (const [name, respond, status, error] of cases) {
    test(name, async () => {
      const res = await handleCotizar(post({ description: DESCRIPTION }), deps({ fetchImpl: fakeFetch(respond) }));
      assert.equal(res.status, status);
      assert.deepEqual(await res.json(), { error });
      assert.equal(res.headers.get("Cache-Control"), "no-store");
    });
  }

  test("a malformed but valid-JSON answer becomes an empty suggestion, not an error", async () => {
    const res = await handleCotizar(post({ description: DESCRIPTION }), deps({ fetchImpl: fakeFetch(geminiResponse(["web"])) }));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.suggestion, { projectType: null, features: [], timeline: null });
    assert.equal(body.discarded[0].field, "response");
  });
});

describe("requestSuggestion", () => {
  /** fetch que nunca responde hasta que lo abortan, como un servidor colgado. */
  const hangingFetch = (url, { signal }) =>
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));

  test("times out with AiError('timeout')", async () => {
    await assert.rejects(
      requestSuggestion(DESCRIPTION, { apiKey: API_KEY, fetchImpl: hangingFetch, timeoutMs: 20 }),
      (err) => err instanceof AiError && err.code === "timeout"
    );
  });

  test("the endpoint maps the timeout to 504", async () => {
    const res = await handleCotizar(post({ description: DESCRIPTION }), deps({ fetchImpl: hangingFetch, timeoutMs: 20 }));
    assert.equal(res.status, 504);
    assert.deepEqual(await res.json(), { error: "ai_timeout" });
  });

  test("requires an API key", async () => {
    await assert.rejects(requestSuggestion(DESCRIPTION, { fetchImpl: fakeFetch(geminiResponse({})) }), /apiKey/);
  });
});

describe("clientIp", () => {
  test("uses the first x-forwarded-for value", () => {
    assert.equal(clientIp(post({}, { ip: "200.1.2.3" })), "200.1.2.3");
    assert.equal(clientIp(new Request("http://x")), "unknown");
  });
});
