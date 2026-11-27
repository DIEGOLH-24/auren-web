import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scoreCase, summarize, percentile } from "../../evals/metrics.js";
import { VALID_OPTIONS } from "../../js/ai/suggestion.js";

const dataset = JSON.parse(readFileSync(new URL("../../evals/dataset.json", import.meta.url), "utf8"));

describe("evals/dataset.json", () => {
  test("has 15 cases with unique ids", () => {
    assert.equal(dataset.length, 15);
    assert.equal(new Set(dataset.map((c) => c.id)).size, 15);
  });

  test("every expected value is a valid option (or null)", () => {
    for (const { id, expected } of dataset) {
      assert.ok(expected.projectType === null || VALID_OPTIONS.projectTypes.includes(expected.projectType), `${id}: projectType`);
      assert.ok(expected.timeline === null || VALID_OPTIONS.timelines.includes(expected.timeline), `${id}: timeline`);
      assert.ok(Array.isArray(expected.features), `${id}: features`);
      for (const f of expected.features) assert.ok(VALID_OPTIONS.features.includes(f), `${id}: feature ${f}`);
      assert.equal(new Set(expected.features).size, expected.features.length, `${id}: duplicated feature`);
    }
  });

  test("inputs are within the description limits", () => {
    for (const { id, input } of dataset) {
      assert.ok(input.trim().length >= 10 && input.length <= 500, id);
    }
  });

  test("covers the required kinds of cases", () => {
    const ids = dataset.map((c) => c.id).join(" ");
    for (const kind of ["vague", "gibberish", "injection", "billing-portal"]) assert.match(ids, new RegExp(kind));
    assert.ok(dataset.some((c) => c.id.startsWith("es-")) && dataset.some((c) => c.id.startsWith("en-")));
  });
});

describe("scoreCase", () => {
  const expected = { projectType: "system", features: ["users", "payments", "integrations"], timeline: "asap" };

  test("a perfect answer", () => {
    const s = scoreCase(expected, { suggestion: { ...expected }, latencyMs: 800 });
    assert.equal(s.projectTypeCorrect, true);
    assert.equal(s.timelineCorrect, true);
    assert.equal(s.featuresExact, true);
    assert.deepEqual(s.truePositives, ["users", "payments", "integrations"]);
    assert.deepEqual(s.falsePositives, []);
    assert.deepEqual(s.falseNegatives, []);
    assert.equal(s.latencyMs, 800);
  });

  test("counts true positives, false positives and false negatives", () => {
    const s = scoreCase(expected, {
      suggestion: { projectType: "web", features: ["users", "admin"], timeline: "asap" },
      discarded: [{ field: "features", value: "crm" }],
    });
    assert.equal(s.projectTypeCorrect, false);
    assert.equal(s.timelineCorrect, true);
    assert.equal(s.featuresExact, false);
    assert.deepEqual(s.truePositives, ["users"]);
    assert.deepEqual(s.falsePositives, ["admin"]);
    assert.deepEqual(s.falseNegatives, ["payments", "integrations"]);
    assert.equal(s.hallucinations, 1);
  });

  test("null expected means the model should say 'unknown' (null)", () => {
    const vague = { projectType: null, features: [], timeline: null };
    assert.equal(scoreCase(vague, { suggestion: { projectType: null, features: [], timeline: null } }).projectTypeCorrect, true);
    assert.equal(scoreCase(vague, { suggestion: { projectType: "web", features: [], timeline: null } }).projectTypeCorrect, false);
  });

  test("an error is scored as an empty answer", () => {
    const s = scoreCase(expected, { error: "ai_timeout", latencyMs: 10000 });
    assert.equal(s.error, "ai_timeout");
    assert.equal(s.projectTypeCorrect, false);
    assert.deepEqual(s.falseNegatives, expected.features);
  });
});

describe("percentile", () => {
  test("nearest-rank", () => {
    const values = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
    assert.equal(percentile(values, 50), 500);
    assert.equal(percentile(values, 95), 1000);
    assert.equal(percentile([300, 100, 200], 50), 200); // unsorted input
    assert.equal(percentile([42], 95), 42);
    assert.equal(percentile([], 50), null);
  });
});

describe("summarize", () => {
  test("micro precision, recall and F1 over all cases", () => {
    const scores = [
      scoreCase({ projectType: "web", features: ["seo", "blog"], timeline: null }, { suggestion: { projectType: "web", features: ["seo"], timeline: null }, latencyMs: 100 }),
      scoreCase({ projectType: "ecommerce", features: ["catalog"], timeline: "1m" }, { suggestion: { projectType: "ecommerce", features: ["catalog", "chat"], timeline: "asap" }, latencyMs: 300 }),
      scoreCase({ projectType: null, features: [], timeline: null }, { error: "ai_quota", latencyMs: 50 }),
    ];
    const summary = summarize(scores);

    // TP = 2 (seo, catalog), FP = 1 (chat), FN = 1 (blog)
    assert.deepEqual(summary.features, {
      truePositives: 2,
      falsePositives: 1,
      falseNegatives: 1,
      precision: 2 / 3,
      recall: 2 / 3,
      f1: 2 / 3,
    });
    assert.equal(summary.cases, 3);
    assert.equal(summary.projectTypeAccuracy, 3 / 3); // the error case expected null and got null
    assert.equal(summary.timelineAccuracy, 2 / 3);
    assert.equal(summary.featuresExactMatch, 1 / 3);
    assert.equal(summary.errors, 1);
    // Latency ignores the failed call
    assert.deepEqual(summary.latencyMs, { p50: 100, p95: 300 });
  });

  test("undefined ratios are null, not 0", () => {
    const summary = summarize([scoreCase({ projectType: null, features: [], timeline: null }, { suggestion: {} })]);
    assert.equal(summary.features.precision, null);
    assert.equal(summary.features.recall, null);
    assert.equal(summary.features.f1, null);
    assert.equal(summarize([]).projectTypeAccuracy, null);
  });
});
