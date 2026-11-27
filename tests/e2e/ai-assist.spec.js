// End-to-end tests for "Fill in the form with AI".
// /api/cotizar is SIMULATED with page.route: no server, no Gemini, no API key.
import { test, expect } from "@playwright/test";

const IDEA = "Portal para que mis clientes inicien sesión, paguen sus facturas y se conecte con nuestro SAP. Es urgente.";

/** Simulates the endpoint. Returns the list of request bodies it received. */
async function mockApi(page, { status = 200, body } = {}) {
  const requests = [];
  await page.route("**/api/cotizar", async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  });
  return requests;
}

const okBody = (suggestion) => ({ suggestion, discarded: [] });

async function openWizard(page) {
  await page.goto("/");
  await page.locator(".hero__actions [data-open-wizard]").click();
  const wizard = page.getByRole("dialog");
  await expect(wizard).toBeVisible();
  return wizard;
}

const descriptionBox = (wizard) => wizard.getByRole("textbox", { name: /Cuéntanos tu idea/ });
const aiButton = (wizard) => wizard.getByRole("button", { name: "Llenar el asistente con IA" });
const aiStatus = (wizard) => wizard.locator("[data-ai-status]");
const chip = (wizard, text) => wizard.locator("label.chip").filter({ hasText: text });
const card = (wizard, text) => wizard.locator("label.option-card").filter({ hasText: text });

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

test("fills and marks the suggested options, ignoring invented ones", async ({ page }) => {
  // "crm" is not a real option: the browser re-validates and must drop it
  await mockApi(page, {
    body: okBody({ projectType: "system", features: ["users", "payments", "integrations", "crm"], timeline: "asap" }),
  });
  const wizard = await openWizard(page);

  await descriptionBox(wizard).fill(IDEA);
  await aiButton(wizard).click();

  await expect(aiStatus(wizard)).toHaveText(
    "Listo: llenamos el tipo de proyecto, 3 funcionalidades y el plazo. Revisa y corrige lo que necesites antes de continuar."
  );
  await expect(aiStatus(wizard)).toHaveAttribute("data-tone", "success");
  await expect(card(wizard, "Sistema web a medida").locator("input")).toBeChecked();
  await expect(card(wizard, "Sistema web a medida")).toHaveClass(/is-ai/);

  await wizard.locator("#wizard-next").click();
  await expect(wizard.locator("#wizard-counter")).toHaveText("Paso 2 de 4");

  for (const text of ["Registro de usuarios", "Pagos en línea", "Integraciones / API"]) {
    await expect(chip(wizard, text).locator("input")).toBeChecked();
    await expect(chip(wizard, text)).toHaveClass(/is-ai/);
  }
  // Exactly the 3 valid features: nothing else got checked or marked
  await expect(wizard.locator('input[name="features"]:checked')).toHaveCount(3);
  await expect(wizard.locator("label.chip.is-ai")).toHaveCount(3);

  await expect(wizard.getByLabel("¿Para cuándo lo necesitas?")).toHaveValue("asap");
  await expect(wizard.locator(".field.is-ai select")).toHaveCount(1);
});

test("sends only the description to the server", async ({ page }) => {
  const requests = await mockApi(page, { body: okBody({ projectType: "web", features: [], timeline: null }) });
  const wizard = await openWizard(page);

  await descriptionBox(wizard).fill(`   ${IDEA}   `);
  await aiButton(wizard).click();
  await expect(aiStatus(wizard)).toHaveAttribute("data-tone", "success");

  expect(requests).toEqual([{ description: IDEA }]);
});

test("a field loses the AI mark when the client changes it", async ({ page }) => {
  await mockApi(page, { body: okBody({ projectType: "system", features: ["users", "payments"], timeline: "asap" }) });
  const wizard = await openWizard(page);
  await descriptionBox(wizard).fill(IDEA);
  await aiButton(wizard).click();
  await expect(card(wizard, "Sistema web a medida")).toHaveClass(/is-ai/);

  await card(wizard, "Tienda en línea").click();
  await expect(wizard.locator("label.option-card.is-ai")).toHaveCount(0);

  await wizard.locator("#wizard-next").click();
  await chip(wizard, "Pagos en línea").click(); // uncheck
  await expect(chip(wizard, "Pagos en línea")).not.toHaveClass(/is-ai/);
  await expect(chip(wizard, "Registro de usuarios")).toHaveClass(/is-ai/); // untouched keeps it

  await wizard.getByLabel("¿Para cuándo lo necesitas?").selectOption("flexible");
  await expect(wizard.locator(".field.is-ai")).toHaveCount(0);
});

test("the submitted payload reports what the client kept, removed and added", async ({ page }) => {
  await mockApi(page, {
    body: okBody({ projectType: "system", features: ["users", "payments", "integrations"], timeline: "asap" }),
  });

  // With no FORM_ENDPOINT the wizard simulates the send and logs the payload
  const payload = new Promise((resolve) => {
    page.on("console", async (msg) => {
      if (msg.text().includes("Envío simulado")) resolve(await msg.args()[1].jsonValue());
    });
  });

  const wizard = await openWizard(page);
  const next = wizard.locator("#wizard-next");
  await descriptionBox(wizard).fill(IDEA);
  await aiButton(wizard).click();
  await expect(aiStatus(wizard)).toHaveAttribute("data-tone", "success");
  await next.click();

  await chip(wizard, "Pagos en línea").click(); // removes a suggestion
  await chip(wizard, "Panel administrativo").click(); // adds one
  await wizard.getByLabel("¿Para cuándo lo necesitas?").selectOption("1-3m"); // changes the timeline
  await next.click();

  await wizard.getByLabel(/Nombre completo/).fill("Ana Martínez");
  await wizard.getByLabel(/Correo electrónico/).fill("ana@example.com");
  await wizard.getByLabel(/Teléfono/).fill("442 123 4567");
  await next.click();
  await wizard.locator("label.check").click();
  await next.click();

  const sent = await payload;
  expect(sent.aiSuggestion).toEqual({ projectType: "system", features: ["users", "payments", "integrations"], timeline: "asap" });
  expect(sent.aiReview).toEqual({
    projectTypeAccepted: true,
    timelineAccepted: false,
    featuresKept: ["users", "integrations"],
    featuresRemoved: ["payments"],
    featuresAdded: ["admin"],
  });
  await expect(wizard.getByRole("heading", { name: "¡Solicitud enviada!" })).toBeVisible();
});

test("a too-short description does not call the server", async ({ page }) => {
  const requests = await mockApi(page, { body: okBody({ projectType: "web", features: [], timeline: null }) });
  const wizard = await openWizard(page);

  await descriptionBox(wizard).fill("web");
  await aiButton(wizard).click();

  await expect(aiStatus(wizard)).toHaveText("Escribe al menos 10 caracteres para que la IA pueda ayudarte.");
  await expect(aiStatus(wizard)).toHaveAttribute("data-tone", "error");
  expect(requests).toHaveLength(0);
});

test("if the AI is unavailable (503) the form can still be filled by hand", async ({ page }) => {
  await mockApi(page, { status: 503, body: { error: "not_configured" } });
  const wizard = await openWizard(page);

  await descriptionBox(wizard).fill(IDEA);
  await aiButton(wizard).click();
  await expect(aiStatus(wizard)).toHaveText("La IA no está disponible en este momento. Puedes llenar el asistente a mano.");
  await expect(aiButton(wizard)).toBeEnabled();

  await card(wizard, "Sistema web a medida").click();
  await wizard.locator("#wizard-next").click();
  await expect(wizard.locator("#wizard-counter")).toHaveText("Paso 2 de 4");
});

test("too many requests (429) shows a wait message", async ({ page }) => {
  await mockApi(page, { status: 429, body: { error: "rate_limited" } });
  const wizard = await openWizard(page);
  await descriptionBox(wizard).fill(IDEA);
  await aiButton(wizard).click();
  await expect(aiStatus(wizard)).toContainText("Espera un minuto");
});

test("an empty suggestion explains that nothing could be inferred", async ({ page }) => {
  await mockApi(page, { body: okBody({ projectType: null, features: [], timeline: null }) });
  const wizard = await openWizard(page);

  await descriptionBox(wizard).fill("Quiero algo para mi negocio, todavía no sé bien qué.");
  await aiButton(wizard).click();

  await expect(aiStatus(wizard)).toHaveText(
    "No pudimos deducir opciones con esa descripción. Agrega más detalles o elige las opciones a mano."
  );
  await expect(wizard.locator(".is-ai")).toHaveCount(0);
});

test("the status message is translated when the language changes", async ({ page }) => {
  await mockApi(page, { body: okBody({ projectType: "web", features: ["seo"], timeline: null }) });
  const wizard = await openWizard(page);
  await descriptionBox(wizard).fill(IDEA);
  await aiButton(wizard).click();
  await expect(aiStatus(wizard)).toHaveText(
    "Listo: llenamos el tipo de proyecto y 1 funcionalidad. Revisa y corrige lo que necesites antes de continuar."
  );

  // Change language from the page behind the dialog
  await page.evaluate(() => document.querySelector('[data-lang-option="en"]').click());

  await expect(aiStatus(wizard)).toHaveText(
    "Done: we filled in the project type and 1 feature. Review and fix anything you need before continuing."
  );
  await expect(wizard.getByRole("button", { name: "Fill in the form with AI" })).toBeVisible();
  // The CSS badge follows the page language too
  const badge = await card(wizard, "Business website").evaluate((el) => getComputedStyle(el, "::before").content);
  expect(badge).toBe('"AI"');
});
