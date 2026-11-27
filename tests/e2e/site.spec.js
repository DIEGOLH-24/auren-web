import { test, expect } from "@playwright/test";

// Fails the test if the page logs any JavaScript error.
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

test.describe("Home page", () => {
  test("loads in Spanish by default for a Spanish-speaking browser", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Desarrollo Web Full Stack/);
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Convertimos tus ideas");
  });

  test("renders projects and testimonials from the data files", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".project-card")).toHaveCount(6);
    await expect(page.locator(".testimonial.is-active")).toHaveCount(1);
  });

  test("?lang=en opens the English version directly", async ({ page }) => {
    await page.goto("/?lang=en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("We turn your ideas");
  });
});

test.describe("Language switch", () => {
  test("switches to English and remembers the choice after reloading", async ({ page, isMobile }) => {
    await page.goto("/");
    if (isMobile) await page.locator("#nav-toggle").click();

    await page.getByRole("button", { name: "EN", exact: true }).click();

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle(/Full Stack Web Development/);
    await expect(page.locator(".project-card__text").first()).toHaveText("Restaurant management system");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});

test.describe("Quote wizard", () => {
  test("does not advance while required fields are empty", async ({ page }) => {
    await page.goto("/");
    await page.locator(".hero__actions [data-open-wizard]").click();

    const wizard = page.getByRole("dialog");
    await expect(wizard).toBeVisible();
    await wizard.getByRole("button", { name: "Siguiente" }).click();

    await expect(wizard.locator("#wizard-counter")).toHaveText("Paso 1 de 4");
    await expect(wizard.locator('[data-error-for="projectType"]')).toHaveText("Selecciona el tipo de proyecto.");
    await expect(wizard.locator('[data-error-for="description"]')).not.toBeEmpty();
  });

  test("a service card pre-selects the matching project type", async ({ page }) => {
    await page.goto("/");
    await page.locator('.service-card[data-open-wizard="ecommerce"]').click();
    await expect(page.locator('input[name="projectType"][value="ecommerce"]')).toBeChecked();
  });

  test("completes the 4 steps and shows a reference number", async ({ page }) => {
    await page.goto("/");
    await page.locator(".hero__actions [data-open-wizard]").click();
    const wizard = page.getByRole("dialog");
    const next = wizard.locator("#wizard-next");

    // 1. Project
    await wizard.locator("label.option-card").filter({ hasText: "Sistema web a medida" }).click();
    // By role, not by label: the "Otro" card also says "Cuéntanos tu idea"
    await wizard.getByRole("textbox", { name: /Cuéntanos tu idea/ }).fill("Sistema de pedidos para mi restaurante con menú digital.");
    await next.click();

    // 2. Details
    await expect(wizard.locator("#wizard-counter")).toHaveText("Paso 2 de 4");
    await wizard.locator("label.chip").filter({ hasText: "Pagos en línea" }).click();
    await wizard.locator("label.chip").filter({ hasText: "Panel administrativo" }).click();
    await wizard.getByLabel("Presupuesto estimado").selectOption("15k-40k");
    await next.click();

    // 3. Contact info (with one invalid email first)
    await wizard.getByLabel(/Nombre completo/).fill("Ana Martínez");
    await wizard.getByLabel(/Correo electrónico/).fill("ana@");
    await wizard.getByLabel(/Teléfono/).fill("442 123 4567");
    await next.click();
    await expect(wizard.locator('[data-error-for="email"]')).not.toBeEmpty();
    await wizard.getByLabel(/Correo electrónico/).fill("ana@example.com");
    await next.click();

    // 4. Summary shows what the user entered
    const summary = wizard.locator("#wizard-summary");
    await expect(summary).toContainText("Sistema web a medida");
    await expect(summary).toContainText("Pagos en línea");
    await expect(summary).toContainText("ana@example.com");

    // Can't send without consent
    await next.click();
    await expect(wizard.locator('[data-error-for="privacy"]')).not.toBeEmpty();
    await wizard.locator("label.check").click();
    await next.click();

    // Success
    await expect(wizard.getByRole("heading", { name: "¡Solicitud enviada!" })).toBeVisible();
    await expect(wizard.locator("#success-folio")).toHaveText(/^AUR-\d{6}-[0-9A-Z]{4}$/);
  });

  test("keeps the entered data when switching language mid-flow", async ({ page }) => {
    await page.goto("/");
    await page.locator(".hero__actions [data-open-wizard]").click();
    await page.locator("label.option-card").first().click();
    await page.locator("#wizard-next").click(); // triggers the description error

    // Change language from the page behind the dialog (the dialog doesn't trap programmatic clicks)
    await page.evaluate(() => document.querySelector('[data-lang-option="en"]').click());

    await expect(page.locator("#wizard-counter")).toHaveText("Step 1 of 4");
    await expect(page.locator('[data-error-for="description"]')).toHaveText("Tell us a bit more (at least 10 characters).");
    await expect(page.locator('input[name="projectType"]').first()).toBeChecked();
  });

  test("closes with Escape and returns focus to the button that opened it", async ({ page }) => {
    await page.goto("/");
    const opener = page.locator(".hero__actions [data-open-wizard]");
    await opener.click();
    await expect(page.getByRole("dialog")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(opener).toBeFocused();
  });
});

test.describe("Mobile navigation", () => {
  test("the menu button opens and closes the navigation", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Only relevant on small screens");
    await page.goto("/");
    const toggle = page.locator("#nav-toggle");

    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    // Wait until the menu has finished opening before tapping a link
    const nav = page.locator("#nav");
    await expect(nav).toHaveClass(/is-open/);
    const servicesLink = nav.getByRole("link", { name: "Servicios" });
    await expect(servicesLink).toBeVisible();

    await servicesLink.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(nav).not.toHaveClass(/is-open/);
  });
});
