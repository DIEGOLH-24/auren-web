/* ==========================================================
   CARRUSEL DE TESTIMONIOS
   Los datos vienen de js/data/testimonials.js
   ========================================================== */
import { TESTIMONIALS } from "../data/testimonials.js";
import { CONFIG } from "../config.js";
import { t, localized, onLanguageChange } from "../i18n/index.js";
import { escapeHTML, initials, onSwipe, prefersReducedMotion } from "./utils.js";

function testimonialTemplate(item, i) {
  const avatar = item.avatar
    ? `<img src="${escapeHTML(item.avatar)}" alt="" />`
    : escapeHTML(initials(item.name));

  return `
    <figure class="testimonial" data-index="${i}" aria-hidden="true">
      <span class="testimonial__quote-mark" aria-hidden="true">“</span>
      <blockquote class="testimonial__text">“${escapeHTML(localized(item.quote))}”</blockquote>
      <figcaption class="testimonial__author">
        <span class="testimonial__avatar">${avatar}</span>
        <span>
          <span class="testimonial__name">${escapeHTML(item.name)}</span><br />
          <span class="testimonial__role">${escapeHTML(localized(item.role))}</span>
        </span>
      </figcaption>
    </figure>`;
}

export function initTestimonials() {
  const root = document.getElementById("testimonials");
  if (!root || !TESTIMONIALS.length) return;

  const viewport = root.querySelector(".testimonials__viewport");
  const dotsBox = root.querySelector("[data-testimonial-dots]");
  const prev = root.querySelector("[data-testimonial-prev]");
  const next = root.querySelector("[data-testimonial-next]");

  let current = 0;
  let timer = null;

  function render() {
    viewport.innerHTML = TESTIMONIALS.map(testimonialTemplate).join("");
    dotsBox.innerHTML = TESTIMONIALS.map(
      (_, i) => `<button class="slider__dot" type="button" data-index="${i}" aria-label="${escapeHTML(t("testimonials.item", { n: i + 1 }))}"></button>`
    ).join("");
    show(current);
  }

  function show(i) {
    current = (i + TESTIMONIALS.length) % TESTIMONIALS.length;
    [...viewport.children].forEach((slide, idx) => {
      const active = idx === current;
      slide.classList.toggle("is-active", active);
      slide.setAttribute("aria-hidden", String(!active));
    });
    [...dotsBox.children].forEach((dot, idx) => dot.classList.toggle("is-active", idx === current));
  }

  function startAutoplay() {
    if (!CONFIG.TESTIMONIALS_AUTOPLAY || prefersReducedMotion()) return;
    stopAutoplay();
    timer = setInterval(() => show(current + 1), CONFIG.TESTIMONIALS_AUTOPLAY);
  }

  function stopAutoplay() {
    clearInterval(timer);
  }

  prev.addEventListener("click", () => { show(current - 1); startAutoplay(); });
  next.addEventListener("click", () => { show(current + 1); startAutoplay(); });
  dotsBox.addEventListener("click", (e) => {
    const dot = e.target.closest(".slider__dot");
    if (dot) { show(Number(dot.dataset.index)); startAutoplay(); }
  });

  onSwipe(viewport, { onLeft: () => show(current + 1), onRight: () => show(current - 1) });

  root.addEventListener("mouseenter", stopAutoplay);
  root.addEventListener("mouseleave", startAutoplay);
  root.addEventListener("focusin", stopAutoplay);

  onLanguageChange(render);

  render();
  startAutoplay();
}
