import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { validateStep, isValidEmail, isValidPhone, createFolio } from "../../js/modules/validation.js";

const validData = {
  projectType: "web",
  description: "A website for my restaurant with online orders",
  features: ["payments"],
  name: "Ana Martínez",
  email: "ana@example.com",
  phone: "442 123 4567",
  privacy: true,
};

describe("validateStep", () => {
  test("every step passes with complete, valid data", () => {
    for (const step of [1, 2, 3, 4]) {
      assert.equal(validateStep(step, validData).isValid, true, `step ${step}`);
    }
  });

  test("step 1 requires a description of at least 10 characters and a project type", () => {
    const result = validateStep(1, { projectType: "", description: "short" });
    assert.equal(result.isValid, false);
    assert.deepEqual(result.errors, { projectType: "projectType", description: "description" });
    // The description comes first on screen, so it gets the focus first
    assert.equal(result.firstInvalid, "description");
  });

  test("step 1 ignores surrounding whitespace when measuring the description", () => {
    const result = validateStep(1, { projectType: "web", description: "    abc     " });
    assert.equal(result.errors.description, "description");
  });

  test("step 2 requires at least one feature", () => {
    assert.equal(validateStep(2, { features: [] }).errors.features, "features");
    assert.equal(validateStep(2, {}).errors.features, "features");
  });

  test("step 3 reports the first invalid field in form order", () => {
    const result = validateStep(3, { ...validData, email: "nope", phone: "123" });
    assert.equal(result.firstInvalid, "email");
    assert.equal(result.errors.phone, "phone");
    assert.equal(result.errors.name, null);
  });

  test("step 4 requires consent", () => {
    assert.equal(validateStep(4, { privacy: false }).isValid, false);
  });

  test("unknown steps throw instead of silently passing", () => {
    assert.throws(() => validateStep(9, validData), /desconocido/);
  });
});

describe("isValidEmail", () => {
  for (const email of ["ana@example.com", "a.b+tag@sub.domain.mx", "  ana@example.com  "]) {
    test(`accepts ${JSON.stringify(email)}`, () => assert.equal(isValidEmail(email), true));
  }
  for (const email of ["", "ana", "ana@", "ana@example", "ana @example.com", "ana@example.c"]) {
    test(`rejects ${JSON.stringify(email)}`, () => assert.equal(isValidEmail(email), false));
  }
});

describe("isValidPhone", () => {
  for (const phone of ["4421234567", "442 123 4567", "(442) 123-4567", "+52 442 123 4567"]) {
    test(`accepts ${JSON.stringify(phone)}`, () => assert.equal(isValidPhone(phone), true));
  }
  for (const phone of ["", "12345", "442-123-45ab", "12345678901234"]) {
    test(`rejects ${JSON.stringify(phone)}`, () => assert.equal(isValidPhone(phone), false));
  }
});

describe("createFolio", () => {
  test("uses the AUR-YYMMDD-XXXX format", () => {
    const folio = createFolio(new Date(2026, 10, 26), () => 0.123456789);
    assert.match(folio, /^AUR-261126-[0-9A-Z]{4}$/);
  });

  test("is deterministic for the same date and random source", () => {
    const date = new Date(2026, 0, 5);
    assert.equal(createFolio(date, () => 0.5), createFolio(date, () => 0.5));
  });

  test("always has a 4-character suffix, even for edge random values", () => {
    assert.match(createFolio(new Date(2026, 0, 5), () => 0), /-[0-9A-Z]{4}$/);
  });
});
