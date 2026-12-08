# Methodology

webgen-bench gives every website builder the same brief, keeps every output, and scores each one with the same published tools. Nothing is scored by a tool we wrote unless the table below says so.

## 1. Same input for every tool

A brief (`briefs/<id>.json`) holds the exact prompt, the required pages and the facts that must appear. Every tool receives the prompt verbatim. If a tool needs a manual step (Lovable, Bolt), the operator pastes the prompt unchanged and records the date and plan used. Outputs are stored as static files under `sites/<brief>--<tool>/`, and the run records a hash of the files so a score can always be traced to the exact output.

This answers the "different sections" objection: content is fixed by the brief, brief coverage is scored separately, and design is scored per site on an absolute rubric instead of section against section.

## 2. Objective standards (automated)

| Check | Tool and version | Standard it reports against | How it is run |
| --- | --- | --- | --- |
| Performance, Accessibility, Best Practices, SEO (0–100) | Google Lighthouse 13 | Lighthouse scoring (log-normal curves from HTTP Archive data) | Each page, mobile and desktop, 5 runs, median kept, runs never in parallel (quick re-scores may use 1 run; the result file records the run count) |
| Loading and stability (lab) | Lighthouse metrics | Core Web Vitals thresholds: LCP ≤ 2.5 s, CLS ≤ 0.1; TBT as the lab proxy for INP | From the same runs; labelled lab, not field data |
| Accessibility rules | axe-core 4.14 (Deque) | WCAG 2.0, 2.1, 2.2 at levels A and AA | Each page at 1440 px and 390 px, with reduced motion on so animations finish before checking |
| HTML conformance | W3C Nu HTML Checker (vnu.jar), offline | WHATWG HTML Living Standard | Each page |
| Brief coverage | webgen-bench (our script) | The brief's required pages and facts | Visible text of all pages |
| Functional checks: navigation, phone menu, keyboard, links, images, reflow, console errors | WCAG 2.1.1, 2.4.1, 2.4.4, 2.4.7, 4.1.2, 1.4.10; ISO/IEC 25010 | Pass / partial / fail, as in WebGen-Bench | Playwright in Chromium, Firefox and WebKit |
| Layout defects: text squeezed to one or two words per line, text drawn over text, text cut off by its box, on-screen controls under 24 px in both directions | WCAG 1.4.10, 1.4.12, 2.5.8 (target size) | Count of defects; any defect fails | `runner/layout.ts` in Chromium at 390 and 1440 px, after scrolling to trigger reveals, reduced motion |
| Brief-derived tasks: address, hours, services, clinicians, directions, no fake form, no invented phone | WebGen-Bench task cases; ISO/IEC 25010 functional suitability | Pass / partial / fail | Rendered page |
| Metadata: titles, descriptions, language, one main heading, zoom allowed, Open Graph, no insecure resources | WCAG 2.4.2, 3.1.1, 1.4.4; Lighthouse SEO; OWASP | Pass / partial / fail | Rendered page |

Coverage is organised by the ISO/IEC 25010:2023 product quality model, tested the way W3C WCAG-EM 2.0 recommends (every page and key states such as an open menu), across the engines GOV.UK browser guidance calls for (Chromium, Firefox, WebKit; WebKit runs from Playwright's official Docker image). The dashboard's [What we check](https://webgen-bench.vercel.app/coverage) page lists every check, its standard, and what still needs a person or is not covered.

Every site is served by the same local static server, so hosting differences do not affect scores. The home page is loaded at the site root (`/`), the address a visitor uses; client-side routers in framework apps show a not-found page at `/index.html`. Brief coverage and HTML conformance are checked on the rendered page after JavaScript runs, so framework apps are judged on what visitors see, not their empty HTML shell. Published framework apps are mirrored from their public URL with all JavaScript, CSS and images they reference; scripts the platform injects (for example Replit's `i.replit.com/script.js`) are kept, because visitors receive them too.

## 3. Design quality (rubric and people) — in progress

- **Absolute rubric per site:** each site is scored on its own against a fixed checklist, using full-page screenshots at desktop (1440 px) and phone (390 px) widths. The method follows ArtifactsBench (Tencent Hunyuan, 2025), which reported over 90% agreement with human experts.
- **Several judges:** models from different vendors (currently Claude Opus 5.5 and GPT-5.5, called through the Vercel AI Gateway; `pnpm bench design` needs `GATEWAY_API_KEY`). A judge from the same vendor as a tool's own model is reported separately. Agreement between judges is reported as Krippendorff's alpha. Gemini was dropped as a judge on 2026-12-01: it gave near-identical high scores to every site, so it added no signal.
- **Supporting signal only:** model-judge scores never gate a build and are not the headline. Design claims rest on outside instruments: the published VisAWI-S (Moshagen and Thielsch, 2013) and UEQ-S (Schrepp et al., 2017) questionnaires, which the `/rate` panel uses unchanged, and Aalto Interface Metrics (`pnpm bench aim`: seven screenshot-only measures of clutter, contrast and colour, run with AIM's own code at a pinned commit on the first 1280 x 800 screen of each home page; reported as measurements, since AIM sets no pass marks). SUS needs people to complete tasks, so it is planned for moderated sessions.
- **Blind human panel:** raters see sites without tool names, in random order, and answer VisAWI-S (4 items) and UEQ-S (8 items) for each, then pick the one they would choose. Preferences will be combined with a Bradley–Terry model with confidence intervals, the method used by Arena. As of 2026-12-05 no human ratings have been collected yet, so no human design result is reported.

- **Status (2026-12-05):** model judges have scored one gate brief (Little Steps); the other five are pending. AIM has been run on earlier runtimes, not yet on the latest one.

## 4. Held-out briefs and repeated runs

Briefs marked `heldOut` were written after the generator under test was last tuned and are never used to tune it. Each builder generates each held-out brief at least twice; results report the average and the range across runs. The Demo Clinic A brief was used while tuning Radial Pulse, so it is labelled a tuning brief and kept out of the held-out averages.

## 5. Headline metric and build gate

The headline number is the share of generations, across a fixed set of held-out briefs (`gate/sets.json`), that pass every hard check: all brief facts present, no serious or critical axe-core violations, no HTML errors, and no failed or partial result on any hard functional check (navigation, phone menu, keyboard, links, images, console errors, reflow including readable text pushed off-screen (visually hidden screen-reader text, clipped to 1 px, is exempt), every brief task, titles, language, zoom, one main heading, no insecure resources), and no measured layout defect (added 8 Dec 2026 after a squeezed services list passed every other check; runs scored before then have no layout result and are not penalised, and the gate-v1 baseline was rescored with it: rt137 10/12 → 9/12). Meta descriptions and Open Graph tags are reported but do not gate. A generation that fails to produce a site counts as a failure.

`pnpm bench gate --tool <run prefix>` computes it and compares it with the stored baseline. It reports a regression, and exits with an error, when the pass count drops by more than one generation, or when a hard check that never failed in the baseline fails in more than one generation. The one-generation allowance absorbs normal run-to-run variation; it is not a significance test.

Three harder briefs sit in the set: Harbour Dental (12 priced services, four dentists, FAQ, known phone, booking and map links, separate pages required), Saffron Table (a restaurant with uneven hours and a closed Monday), and Vasavi Eye Care (full English and Telugu versions, half-hour opening times). Their brief tasks check prices, tap-to-call, booking, menu and map links, every opening and closing time, closed days, required separate pages and the second language.

## 6. What the numbers do not claim

- axe-core finds about 57% of accessibility issues by volume (Deque's own study), not full WCAG conformance. Manual review is still needed for a conformance claim.
- Lighthouse lab scores vary between runs; medians of 5 runs reduce but do not remove that. Small differences (a few points) are not meaningful.
- Security headers depend on hosting, not the generated files, so they are reported separately for hosted sites only.
- A result covers one brief and one generation per tool unless stated. Builders are not deterministic; repeated generations are needed to measure spread.

## Sources

- Lighthouse 13: https://developer.chrome.com/blog/lighthouse-13-0 · scoring: https://developer.chrome.com/docs/lighthouse/performance/performance-scoring · variability: https://github.com/GoogleChrome/lighthouse/blob/main/docs/variability.md
- Core Web Vitals: https://web.dev/articles/vitals
- axe-core: https://github.com/dequelabs/axe-core · coverage study: https://www.deque.com/automated-accessibility-coverage-report/
- Nu HTML Checker: https://validator.github.io/validator/
- ArtifactsBench: https://github.com/Tencent-Hunyuan/ArtifactsBenchmark (arXiv 2507.04952)
- Arena method: https://arena.ai/blog/webdev-arena
- VisAWI: https://aupsy.uni-wuppertal.de/en/instrumente/visawi/
- Closest precedent comparing builders with human raters: arXiv 2512.18080
