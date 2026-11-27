import { test, describe } from "node:test";
import assert from "node:assert/strict";
import es from "../../js/i18n/locales/es.js";
import en from "../../js/i18n/locales/en.js";
import {
  translate,
  interpolate,
  flattenKeys,
  resolveLanguage,
  pickLocalized,
} from "../../js/i18n/translate.js";
import { PROJECT_TYPES, FEATURES, BUDGETS, TIMELINES } from "../../js/data/wizard-options.js";
import { PROJECTS } from "../../js/data/projects.js";
import { TESTIMONIALS } from "../../js/data/testimonials.js";

const dicts = { es, en };

describe("dictionaries", () => {
  test("Spanish and English have exactly the same keys", () => {
    const esKeys = flattenKeys(es).sort();
    const enKeys = flattenKeys(en).sort();
    const missingInEn = esKeys.filter((k) => !enKeys.includes(k));
    const missingInEs = enKeys.filter((k) => !esKeys.includes(k));
    assert.deepEqual({ missingInEn, missingInEs }, { missingInEn: [], missingInEs: [] });
  });

  test("no translation is empty", () => {
    for (const [lang, dict] of Object.entries(dicts)) {
      for (const key of flattenKeys(dict)) {
        const value = translate(dicts, lang, key);
        assert.ok(value.trim().length > 0, `${lang}: ${key} is empty`);
      }
    }
  });

  test("every wizard option has a text in both languages", () => {
    const keys = [
      ...PROJECT_TYPES.flatMap(({ id }) => [`wizard.types.${id}.title`, `wizard.types.${id}.text`]),
      ...FEATURES.map(({ id }) => `wizard.features.${id}`),
      ...BUDGETS.map((v) => `wizard.budgets.${v || "empty"}`),
      ...TIMELINES.map((v) => `wizard.timelines.${v || "empty"}`),
    ];
    for (const lang of ["es", "en"]) {
      for (const key of keys) {
        assert.notEqual(translate(dicts, lang, key), key, `${lang}: missing ${key}`);
      }
    }
  });

  test("bilingual content in js/data has both languages", () => {
    const fields = [
      ...PROJECTS.map((p) => p.description),
      ...TESTIMONIALS.flatMap((t) => [t.quote, t.role]),
    ];
    for (const field of fields) {
      assert.ok(field.es && field.en, `missing translation in ${JSON.stringify(field)}`);
    }
  });
});

describe("translate", () => {
  test("returns the text for nested keys", () => {
    assert.equal(translate(dicts, "en", "nav.home"), "Home");
    assert.equal(translate(dicts, "es", "nav.home"), "Inicio");
  });

  test("falls back to Spanish, then to the key itself", () => {
    const partial = { es: { only: { es: "Solo español" } }, en: {} };
    assert.equal(translate(partial, "en", "only.es"), "Solo español");
    assert.equal(translate(partial, "en", "does.not.exist"), "does.not.exist");
  });

  test("interpolates variables", () => {
    assert.equal(translate(dicts, "en", "wizard.counter", { n: 2, total: 4 }), "Step 2 of 4");
  });
});

describe("interpolate", () => {
  test("leaves unknown placeholders untouched", () => {
    assert.equal(interpolate("Hi {name}, {unknown}", { name: "Ana" }), "Hi Ana, {unknown}");
  });
});

describe("resolveLanguage", () => {
  const supported = ["es", "en"];

  test("priority is URL > stored > browser", () => {
    assert.equal(resolveLanguage({ queryLang: "en", storedLang: "es", browserLang: "es-MX", supported }), "en");
    assert.equal(resolveLanguage({ storedLang: "en", browserLang: "es-MX", supported }), "en");
    assert.equal(resolveLanguage({ browserLang: "en-US", supported }), "en");
  });

  test("ignores unsupported values and falls back to Spanish", () => {
    assert.equal(resolveLanguage({ queryLang: "pt", browserLang: "fr-FR", supported }), "es");
  });

  test("is case-insensitive", () => {
    assert.equal(resolveLanguage({ queryLang: "EN", supported }), "en");
  });
});

describe("pickLocalized", () => {
  test("picks the requested language, falls back to Spanish, passes strings through", () => {
    assert.equal(pickLocalized({ es: "Hola", en: "Hello" }, "en"), "Hello");
    assert.equal(pickLocalized({ es: "Hola" }, "en"), "Hola");
    assert.equal(pickLocalized("RestaurApp", "en"), "RestaurApp");
  });
});
