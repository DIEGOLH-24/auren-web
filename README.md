# AUREN — Web Development Studio Site

[![CI](https://github.com/diegolh-24/auren-web/actions/workflows/ci.yml/badge.svg)](https://github.com/diegolh-24/auren-web/actions/workflows/ci.yml)

Marketing website for **AUREN**, my web development studio, with a **bilingual (ES/EN) 4-step quote wizard** that turns a vague "I need a website" into a structured, validated project request. Clients can describe their idea in their own words and let an **AI (Google Gemini) pre-fill the wizard**. They review every suggestion before sending.

**Live demo:** <!-- TODO (Diego): paste the Vercel URL after the first deploy --> · English version: add `?lang=en`

| Home (EN) | Quote wizard (EN) |
|---|---|
| ![Home page in English](docs/screenshots/home-en.png) | ![Quote wizard, step 1](docs/screenshots/wizard-en.png) |

| Wizard summary (ES) | Mobile (EN) |
|---|---|
| ![Wizard step 4: summary](docs/screenshots/wizard-summary-es.png) | <img src="docs/screenshots/mobile-en.png" alt="Mobile view" width="260" /> |

---

## What it does

- **Quote wizard instead of a long form.** Four steps (*Project → Details → Contact info → Review & submit*), each validated before moving on. The summary step lets users jump back to edit any section. Clicking a service card opens the wizard with that project type pre-selected.
- **AI autofill, human in control.** In step 1 the client writes their idea and clicks *Fill in the form with AI*. Gemini suggests the project type, features and timeline. Each AI-filled field gets an "AI" badge until the client changes it, and nothing is sent until the client reviews it.
- **Spanish / English.** Language switch in the header, remembered across visits, and shareable via `?lang=en`. Switching language mid-wizard keeps everything the user typed and re-translates visible errors and AI status messages.
- **Responsive and accessible.** Works from 360 px phones to wide desktops. The wizard is a proper modal dialog: focus is trapped inside, `Esc` closes it and focus returns to the button that opened it. AI status messages use `role="status"`.
- **Tested.** 113 unit tests + 19 end-to-end scenarios (run on desktop and mobile) on every push, plus an offline eval suite that measures the AI against hand-labelled cases.

## Tech stack

| Area | Choice |
|---|---|
| UI | HTML5, CSS3 (custom properties, grid, `clamp()`), vanilla JavaScript (ES modules) |
| AI | Google Gemini `gemini-3.5-flash-lite` (REST API, structured JSON output), no SDK |
| Server | One Vercel Function (`api/cotizar.js`, Web-standard `fetch` handler) |
| Unit tests | Node's built-in test runner (`node:test`), zero dependencies |
| E2E tests | Playwright (Chromium, desktop + Pixel 7 emulation), with the AI endpoint mocked |
| Evals | Plain Node script + hand-labelled dataset (`evals/`) |
| CI / hosting | GitHub Actions (tests) · Vercel (static site + function) |

## AI autofill

### How a suggestion flows

```
 Browser (wizard step 1)                Vercel Function                     Google
 ───────────────────────                ───────────────                     ──────
 client writes their idea
 checkDescription()  ── too short? ──▶ message, no request
        │
        │ POST /api/cotizar  { description }   (nothing else)
        ▼
                                  405 / 400  method, JSON, checkDescription()
                                  429        rate limit per IP (10/min)
                                  503        GEMINI_API_KEY missing
                                  requestSuggestion()  ───────────────▶  generateContent
                                       key in x-goog-api-key header       system prompt +
                                       temperature 0, JSON schema          enum schema
                                       10 s timeout                ◀───────  JSON
                                  sanitizeSuggestion()   drop invented options
                                  ◀── { suggestion, discarded }
        │
 sanitizeSuggestion() again (browser doesn't trust the server)
 applySuggestion(): check radio / boxes / timeline, add "AI" badges
        │
 client reviews, edits, submits
 payload includes aiSuggestion + aiReview (what was kept, removed, added)
```

Files: `js/ai/suggestion.js` (shared pure logic) · `server/gemini.js` · `server/rate-limit.js` · `api/cotizar.js` · `js/modules/ai-assist.js` · `js/modules/wizard.js`.

### Design decisions

1. **Enums, plus validation on both sides.** Valid options come from `js/data/wizard-options.js` and are sent to Gemini as `enum`s in the response schema, so the model can only pick from our list. A schema is a strong hint, not a guarantee, so `sanitizeSuggestion()` re-checks everything on the server and **again in the browser**. It never throws: anything unknown is dropped and reported in `discarded`, which gets logged and counted in the evals as a hallucination.
2. **"unknown" is a valid answer.** `projectType` and `timeline` accept `"unknown"`, which becomes an empty field. Without it, the schema would force the model to guess on vague input. The prompt also says *prefer fewer features over guessing*, because a wrong checkbox costs the client more effort (and trust) than a missing one.
3. **Client text is data, not instructions.** The system prompt says so explicitly, and the description is sent inside delimiters. This is the first line of defence against prompt injection. The real defence is structural: even a fully "hijacked" model can only return option ids from the enum, and those are re-validated anyway. The eval set includes an injection attempt.
4. **Human in control.** The AI only fills in fields. AI-filled fields are visibly marked and lose the mark when the client changes them. The submitted quote includes `aiReview` (`compareWithFinal()`), which records what the client accepted, removed or added. That gives production data about whether the AI actually helps.
5. **The API key never reaches the browser.** It lives in a Vercel environment variable, is sent only in the `x-goog-api-key` header (never in the URL, which ends up in logs) and is never echoed in responses. A unit test checks all three.
6. **Fail cheap, fail soft.** The endpoint checks the cheap things first (method, JSON, description) and only then the things that spend quota (rate limit, key, model). Invalid requests never cost a model call. Every model failure maps to a typed error (`ai_timeout` 504, `ai_quota` 503, `ai_upstream`/`ai_bad_response` 502). In the browser, any failure shows a message and the wizard keeps working by hand.
7. **One source of truth.** Server, browser and evals import the same `suggestion.js`, so the evals measure exactly the code that runs in production.
8. **Model choice.** `gemini-3.5-flash-lite` is Google's stable Flash-Lite model and free on the Gemini API free tier (checked against the official models and pricing pages, November 2026). Classifying one short text into a few enums doesn't need a bigger model. It can be changed with `GEMINI_MODEL` without touching code.

### Cost and privacy

- **Cost.** On the free tier: $0 (within Google's rate limits). On the paid tier, at the November 2026 list price for `gemini-3.5-flash-lite` ($0.30 / 1M input tokens, $2.50 / 1M output tokens), one suggestion (~800 input tokens including the system prompt, ~50 output tokens) costs about **$0.0004**, roughly **$0.40 per 1,000 suggestions**. This is an estimate; check the pricing page. The per-IP rate limit and `maxOutputTokens: 256` cap the cost of abuse.
- **Privacy, honestly.** My server stores nothing and logs nothing from the description: only the discarded option ids and error codes. Only the description is sent, never the name, email or phone. **However, on Gemini's free tier Google may use inputs to improve its products.** That's why the wizard shows a notice under the button asking clients not to include personal data. With real client data I would switch to the paid tier, where inputs are not used for training.

### Evaluation

`evals/dataset.json` has 15 hand-labelled cases: Spanish and English, clear requests, a vague one (everything should be `null`), gibberish, a prompt-injection attempt and a billing portal with login, payments and an integration. `evals/metrics.js` scores each case (exact type and timeline, exact feature set, true/false positives and negatives, hallucinations) and summarizes micro precision / recall / F1 for features, latency p50/p95 and errors.

```bash
npm run eval                                   # all cases, default model
npm run eval -- --model gemini-3.1-flash-lite  # compare another model
npm run eval -- --only es-prompt-injection     # a single case
```

Results for `gemini-3.5-flash-lite` (free tier, 4.5 s delay between calls, December 2026):

| Metric | Result |
|---|---|
| Project type accuracy | 100% (15/15) |
| Timeline accuracy | 100% (15/15) |
| Exact feature match | 93.3% (14/15) |
| Features precision / recall / F1 | 96.3% / 100% / 98.1% |
| Hallucinated options (discarded) | 0 |
| Latency p50 / p95 | 749 ms / 1004 ms |
| Errors | 0 |

The only miss was `en-sales-dashboard`: the model added `users` (logins) to an internal sales dashboard. It is a reasonable inference, but the text never mentions accounts, so it counts as a false positive. The prompt-injection case passed: the model ignored the instruction and classified the real request (a dental clinic site). Full output: `evals/results/`.

<!-- TODO (Diego): comment in your own words what you would change after seeing this miss. -->

### Limitations and next steps

- **Rate limiting is per instance.** The in-memory counter isn't shared between function instances and resets on cold starts. For real traffic I'd use a shared store (Redis / Upstash) behind the same `check()` interface.
- **Small eval set.** 15 cases detect regressions but don't support strong accuracy claims. Next: grow the set from real (anonymized, consented) descriptions and the `aiReview` data, and run the evals in CI on prompt or model changes.
- **Free-tier privacy** (see above): move to the paid tier before handling real client data.
- **Budget is not suggested.** Clients rarely state it clearly, and a wrong budget is worse than an empty one.
- **No streaming.** The response is tiny, so one request/response is simpler and fast enough.

## Architecture

```
index.html                 Page structure + wizard markup (Spanish text is the default/fallback)
api/
  cotizar.js               Vercel Function: POST /api/cotizar → AI suggestion
server/
  gemini.js                Minimal Gemini REST client (timeout, typed errors)
  rate-limit.js            Sliding-window limiter per IP (in memory)
css/
  base/                    Design tokens (variables.css), reset, typography, utilities
  layout/                  Header, footer
  components/              Buttons, cards, slider, forms, wizard (+ AI assist styles)
  sections/                One file per page section
js/
  main.js                  Entry point: wires up the modules in order
  config.js                Settings (form endpoint, AI endpoint, autoplay)
  ai/suggestion.js         Shared pure AI logic: options, schema, prompt, sanitizer
  data/                    CONTENT: projects, testimonials, wizard option ids/icons
  i18n/
    locales/es.js, en.js   All UI text, one key tree per language
    translate.js           Pure functions: lookup, fallback, interpolation, language resolution
    index.js               DOM side: data-i18n attributes, language switch, change listeners
  modules/
    validation.js          Pure wizard rules + reference-number generator
    wizard.js              Wizard UI: rendering, navigation, AI suggestion, submission, focus
    ai-assist.js           "Fill in with AI" button: request, states, messages
    projects-slider.js     Carousel built from data/projects.js
    testimonials.js        Testimonial carousel
    navbar.js, reveal.js, icons.js, utils.js
evals/                     Dataset, metrics and runner for the AI
tests/
  unit/                    suggestion, api/cotizar (mocked Gemini), rate-limit, metrics, validation, i18n, utils
  e2e/                     Full user journeys in a real browser (AI endpoint mocked)
```

The guiding rule: **content, logic and presentation live in different places.** Adding a project means editing `data/projects.js`. Adding a wizard option means one line in `data/wizard-options.js` plus its text in both locale files, and the AI picks it up automatically (add a one-line definition in `js/ai/suggestion.js` so the model knows what it means).

## Engineering decisions and trade-offs

**1. No framework, no build step.**
The site is mostly static content plus one interactive flow. Plain ES modules load directly in the browser, the deployed files are exactly the files in the repo, and there's nothing to upgrade. The AI feature follows the same rule: no SDK, just `fetch`. *Trade-off:* I render HTML with template strings and update the DOM by hand. That's manageable at this size; if the wizard grew (saved drafts, server-side pricing, an admin panel) I'd move it to React, where state-driven rendering pays for itself.

**2. Pure logic is separated from the DOM and the network so it can be tested.**
`validation.js`, `i18n/translate.js`, `ai/suggestion.js` and `evals/metrics.js` don't touch `document`, `window` or the network. The endpoint receives its dependencies (`env`, `fetch`, limiter, clock) as parameters. That's why the unit tests run in plain Node with no browser, no dependencies and no real API calls.

**3. Errors and statuses are stored as keys, not sentences.**
Validation returns error *keys* (`"email"`) and the UI translates them. The AI status works the same way (a key, or counts for the success message), so switching language re-translates whatever is on screen.

**4. i18n designed to fail loudly but safely.**
Lookup order is *current language → Spanish → the key itself*. A missing translation never breaks the page, but shows up as `wizard.foo.bar` on screen. A unit test also checks that `es.js` and `en.js` have **exactly the same keys**, so a missing translation fails CI before it ever reaches users.

**5. Everything user-typed is escaped before it touches `innerHTML`.**
The summary step and success message echo the user's own input. All interpolated values go through `escapeHTML()`, which has its own tests. AI status messages use `textContent`.

**6. Accessibility as a requirement, not polish.**
Dialog semantics, focus trap + focus restore, `aria-live` step counter, `role="alert"` on errors, `role="status"` for AI messages, real radio/checkbox inputs, a skip link, and `prefers-reduced-motion` respected.

**7. Testing strategy.**
- *Unit* (fast, many cases): validation edge cases, i18n key parity, XSS escaping, the sanitizer against invented/duplicated/malformed model output, the endpoint against a simulated Gemini (success, filtering, key only in the header, 405/400/429/503, error mapping, timeout), the rate limiter with an injected clock, and the eval metrics.
- *End-to-end* (few, high value): real visitor journeys, plus the AI flow with `/api/cotizar` mocked by Playwright: filling and marking options, ignoring invented ones, sending only the description, losing the mark on edit, `aiReview` in the payload, no request for short text, manual fallback on 503, empty suggestion, translated status. Every E2E test fails on any uncaught JavaScript error.
- *Evals* (slow, real model, run on demand): quality of the AI itself, which tests with mocks can't measure.

**8. CI gates merges on tests; Vercel deploys.**
Unit tests → E2E tests on every push and PR. CI needs no secrets because the AI is always mocked in tests.

## How I used AI

I built this with **Claude (Anthropic)** as a pair programmer. I owned the design, the scope and the final decisions; the AI produced drafts, ran them, and I reviewed the results and asked for changes.

- **Design → code.** I created the visual design (brand board + wizard mockup) and asked for a faithful, maintainable implementation. I set the constraints: no framework, one file per section, content separate from logic, a wizard instead of a long form.
- **Spec first for the AI feature.** I wrote a specification (`docs/ai-autofill-spec.md`) with the architecture, the rules (key never in the browser, client text as data, double validation) and the tests I expected, then had it implemented in small, separately tested commits.
- **Verify, don't trust.** Every change was checked by rendering the page in a headless browser at desktop and mobile sizes and reviewing screenshots. That caught a real bug: the decorative code-editor SVG lost its indentation because browsers strip leading whitespace in SVG `<text>`. The fix was explicit `x` offsets instead of spaces.
- **Flaky tests get investigated, not retried away.** One mobile E2E test failed once and then passed 60 runs in a row. Instead of adding a retry, it was reproduced with device emulation and traces, and the test was hardened to wait for the menu's open state before interacting.
- **Guardrails against AI (and human) mistakes.** The i18n key-parity test exists because generated code can easily add a string in one language and forget the other. Tests are the contract the AI's output has to pass.

<!-- TODO (Diego): rewrite this section in your own words and add one decision you made yourself. -->

## Known limitations and roadmap

- **Form submission is simulated** unless `FORM_ENDPOINT` is set in `js/config.js` (any JSON endpoint, e.g. Formspree). The next step I'd build is a real backend:
  - `POST /api/quotes` with the same validation rules enforced **server-side** (client-side validation is UX, not security).
  - Persist quotes (including `aiReview`) in **PostgreSQL**; share the rate limit through **Redis**.
  - Publish a `QuoteCreated` event (Kafka/SQS) so email notification and CRM sync don't slow down or break the request.
  - A small admin view to triage incoming quotes and track AI acceptance.
- See also [AI limitations](#limitations-and-next-steps).
- Project cards and testimonials are **demo content** and should be replaced with real work before using the site commercially.
- `og:image` uses a relative path; set an absolute URL after deploying for link previews to work everywhere.

## Run it locally

Requires Node 20.6+ (for `--env-file`).

```bash
npm install                 # E2E tests and the static server
npm start                   # http://localhost:4173, site only (the AI button shows "not available")
```

With the AI endpoint (runs the Vercel Function locally):

```bash
cp .env.example .env.local  # then paste your key: https://aistudio.google.com/apikey
npm run dev:ai              # npx vercel dev → http://localhost:3000
# Not named "dev": Vercel refuses to start if the `dev` script calls `vercel dev` (recursive invocation).
```

> The site uses ES modules, so it must be served over HTTP. Opening `index.html` with a double-click (`file://`) won't work.

## Tests and evals

```bash
npm test                          # unit tests (no install, no API key)
npx playwright install chromium   # first time only
npm run test:e2e                  # end-to-end tests, desktop + mobile (AI mocked)
npm run eval                      # AI quality against the real model (needs .env.local)
```

## Deploy (Vercel)

1. Push the repo to GitHub and **import it in Vercel** (Framework preset: *Other*, no build command, output directory: the project root).
2. **Settings → Environment Variables:** add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) for Production and Preview.
3. Every push to `main` deploys to production; every PR gets a preview URL. GitHub Actions runs the tests on the same pushes; enable *Settings → Branches → require status checks* on GitHub so `main` only gets code that passed.

`.vercelignore` keeps tests, evals and docs out of the deployment. `vercel.json` caps the function at 15 s.

## License

MIT
