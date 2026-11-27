/* ==========================================================
   AUREN — Punto de entrada de JavaScript
   Cada funcionalidad vive en su propio módulo dentro de /modules.
   ========================================================== */
import { initI18n } from "./i18n/index.js";
import { renderIcons } from "./modules/icons.js";
import { initNavbar } from "./modules/navbar.js";
import { initReveal } from "./modules/reveal.js";
import { initProjectsSlider } from "./modules/projects-slider.js";
import { initTestimonials } from "./modules/testimonials.js";
import { initWizard } from "./modules/wizard.js";

document.documentElement.classList.remove("no-js");

// El orden importa: primero se genera el contenido dinámico,
// después se traduce todo y al final se pintan los iconos.
initProjectsSlider();
initTestimonials();
initWizard();
initI18n();
renderIcons();
initNavbar();
initReveal();

// Año actual en el footer
const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();
