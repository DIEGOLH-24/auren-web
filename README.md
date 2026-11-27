# AUREN — Web Development Studio Site

[![CI](https://github.com/diegolh-24/auren-web/actions/workflows/ci.yml/badge.svg)](https://github.com/diegolh-24/auren-web/actions/workflows/ci.yml)

Marketing website for **AUREN**, my web development studio, with a **bilingual (ES/EN) 4-step quote wizard** that turns a vague "I need a website" into a structured, validated project request.

**Live demo:** https://diegolh-24.github.io/auren-web/ · English version: [`?lang=en`](https://diegolh-24.github.io/auren-web/?lang=en)

| Home (EN) | Quote wizard (EN) |
|---|---|
| ![Home page in English](docs/screenshots/home-en.png) | ![Quote wizard, step 1](docs/screenshots/wizard-en.png) |

| Wizard summary (ES) | Mobile (EN) |
|---|---|
| ![Wizard step 4: summary](docs/screenshots/wizard-summary-es.png) | <img src="docs/screenshots/mobile-en.png" alt="Mobile view" width="260" /> |

---

## What it does

- **Quote wizard instead of a long form.** Four steps — *Project → Details → Contact info → Review & submit* — each validated before moving on. The summary step lets users jump back to edit any section. Clicking a service card opens the wizard with that project type pre-selected.
- **Spanish / English.** Language switch in the header, remembered across visits, and shareable via `?lang=en`. Switching language mid-wizard keeps everything the user typed and re-translates any visible error messages.
- **Responsive and accessible.** Works from 360 px phones to wide desktops. The wizard is a proper modal dialog: focus is trapped inside, `Esc` closes it and focus returns to the button that opened it.
- **Tested and continuously deployed.** 43 unit tests + 10 end-to-end scenarios on desktop and mobile run on every push; `main` deploys to GitHub Pages only if they pass.

## Tech stack

| Area | Choice |
|---|---|
| UI | HTML5, CSS3 (custom properties, grid, `clamp()`), vanilla JavaScript (ES modules) |
| Unit tests | Node's built-in test runner (`node:test`) — zero dependencies |
| E2E tests | Playwright (Chromium, desktop + Pixel 7 emulation) |
| CI/CD | GitHub Actions → GitHub Pages |

## Architecture

```
index.html                 Page structure + wizard markup (Spanish text is the default/fallback)
css/
  base/                    Design tokens (variables.css), reset, typography, utilities
  layout/                  Header, footer
  components/              Buttons, cards, slider, forms, wizard
  sections/                One file per page section
js/
  main.js                  Entry point: wires up the modules in order
  config.js                Settings (form endpoint, autoplay)
  data/                    CONTENT: projects, testimonials, wizard option ids/icons
  i18n/
    locales/es.js, en.js   All UI text, one key tree per language
    translate.js           Pure functions: lookup, fallback, interpolation, language resolution
    index.js               DOM side: data-i18n attributes, language switch, change listeners
  modules/
    validation.js          Pure wizard rules + reference-number generator
    wizard.js              Wizard UI: rendering, navigation, submission, focus management
    projects-slider.js     Carousel built from data/projects.js
    testimonials.js        Testimonial carousel
    navbar.js, reveal.js, icons.js, utils.js
tests/
  unit/                    validation, i18n, utils
  e2e/                     Full user journeys in a real browser
```

The guiding rule: **content, logic and presentation live in different places.** Adding a project means editing `data/projects.js`; adding a wizard option means one line in `data/wizard-options.js` plus its text in both locale files. No HTML changes needed.

## Engineering decisions and trade-offs

**1. No framework, no build step.**
The site is mostly static content plus one interactive flow. Plain ES modules load directly in the browser, the deployed files are exactly the files in the repo, and there's nothing to upgrade. *Trade-off:* I render HTML with template strings and update the DOM by hand. That's manageable at this size; if the wizard grew (saved drafts, server-side pricing, an admin panel) I'd move it to React, where state-driven rendering pays for itself.

**2. Pure logic is separated from the DOM so it can be tested.**
`validation.js` and `i18n/translate.js` don't touch `document` or `window`. The wizard asks `validateStep(step, data)` and gets back `{ errors, isValid, firstInvalid }`; it only decides *how to show* the result. That's why the unit tests run in plain Node with no browser and no dependencies.

**3. Errors are stored as keys, not sentences.**
Validation returns error *keys* (`"email"`), and the UI translates them. Each error element remembers its key, so if the user switches language while an error is visible, it gets re-translated instead of staying in the old language.

**4. i18n designed to fail loudly but safely.**
Lookup order is *current language → Spanish → the key itself*. A missing translation never breaks the page, but shows up as `wizard.foo.bar` on screen. A unit test also checks that `es.js` and `en.js` have **exactly the same keys**, so a missing translation fails CI before it ever reaches users.
Initial language: `?lang=` in the URL → saved choice in `localStorage` → browser language → Spanish. `localStorage` access is wrapped in `try/catch` because it throws in some privacy modes.

**5. Everything user-typed is escaped before it touches `innerHTML`.**
The summary step and success message echo the user's own input. All interpolated values go through `escapeHTML()`, which has its own tests (including an `onerror` payload).

**6. Accessibility as a requirement, not polish.**
Dialog semantics (`role="dialog"`, `aria-modal`, labelled title), focus trap + focus restore, `aria-live` step counter, `role="alert"` on errors, radio cards that are real `<input type="radio">` elements (keyboard and screen-reader friendly), service cards operable with Enter/Space, a skip link, and `prefers-reduced-motion` respected (animations and carousel autoplay turn off).

**7. Testing strategy.**
- *Unit* (fast, many cases): validation edge cases (emails, phone formats, whitespace-only descriptions, unknown steps throw), i18n key parity, fallback rules, XSS escaping.
- *End-to-end* (few, high value): the journeys a real visitor takes — default language, language persistence, blocked navigation on empty fields, the full happy path through all 4 steps, switching language mid-flow without losing data, `Esc` + focus return, mobile menu. Every E2E test also fails on any uncaught JavaScript error.

**8. CI/CD gates deployment on tests.**
Unit tests → E2E tests → deploy. Only the site files (`index.html`, `assets`, `css`, `js`) are published; tests and tooling never reach production.

## How I used AI

I built this with **Claude (Anthropic)** as a pair programmer. I owned the design, the scope and the final decisions; the AI produced drafts, ran them, and I reviewed the results and asked for changes.

- **Design → code.** I created the visual design (brand board + wizard mockup) and asked for a faithful, maintainable implementation. I set the constraints: no framework, one file per section, content separate from logic, a wizard instead of a long form.
- **Verify, don't trust.** Every change was checked by rendering the page in a headless browser at desktop and mobile sizes and reviewing screenshots. That caught a real bug: the decorative code-editor SVG lost its indentation because browsers strip leading whitespace in SVG `<text>`. The fix was explicit `x` offsets instead of spaces.
- **Flaky tests get investigated, not retried away.** One mobile E2E test failed once and then passed 60 runs in a row. Instead of adding a retry, it was reproduced with device emulation and traces, and the test was hardened to wait for the menu's open state before interacting.
- **Guardrails against AI (and human) mistakes.** The i18n key-parity test exists because generated code can easily add a string in one language and forget the other. Tests are the contract the AI's output has to pass.

<!-- TODO (Diego): rewrite this section in your own words and add one decision you made yourself. -->

## Known limitations and roadmap

- **Form submission is simulated** unless `FORM_ENDPOINT` is set in `js/config.js` (any JSON endpoint, e.g. Formspree). The next step I'd build is a real backend:
  - `POST /api/quotes` in **Spring Boot**, with the same validation rules enforced **server-side** (client-side validation is UX, not security).
  - Persist quotes in **PostgreSQL**; rate-limit submissions per IP with **Redis**.
  - Publish a `QuoteCreated` event (Kafka/SQS) so email notification and CRM sync don't slow down or break the request.
  - A small React admin view to triage incoming quotes.
- Project cards and testimonials are **demo content** and should be replaced with real work before using the site commercially.
- `og:image` uses a relative path; set an absolute URL after deploying for link previews to work everywhere.

## Run it locally

Requires Node 20+.

```bash
npm install          # only needed for E2E tests and the local server
npm start            # http://localhost:4173
```

> The site uses ES modules, so it must be served over HTTP — opening `index.html` with a double-click (`file://`) won't work. In VS Code, the **Live Server** extension also works.

## Tests

```bash
npm test                          # unit tests (no install needed)
npx playwright install chromium   # first time only
npm run test:e2e                  # end-to-end tests, desktop + mobile
```

## Deploy

1. Push the repo to GitHub as `auren-web`.
2. **Settings → Pages → Source: GitHub Actions.**
3. Every push to `main` runs the tests and, if they pass, publishes the site.

## License

MIT
