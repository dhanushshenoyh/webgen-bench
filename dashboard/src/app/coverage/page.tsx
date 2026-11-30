import type { Metadata } from "next";

export const metadata: Metadata = { title: "What we check · webgen-bench", description: "Every check in webgen-bench, the standard it comes from, and what is not covered." };

type Row = { area: string; iso: string; checks: { name: string; standard: string; how: string; status: "automated" | "partial" | "manual" | "not-covered" }[] };

const ROWS: Row[] = [
  { area: "Navigation", iso: "Interaction capability: operability", checks: [
    { name: "Navigation visible on desktop", standard: "WCAG 2.4.5 Multiple Ways", how: "Playwright, 3 engines", status: "automated" },
    { name: "Every navigation link opens a real page or section", standard: "ISO 25010 functional correctness; WebGen-Bench", how: "Playwright clicks each link, checks for a not-found screen", status: "automated" },
    { name: "Phone menu opens, announces state, closes with Escape", standard: "WCAG 4.1.2, 2.1.1", how: "Playwright at 390 px", status: "automated" },
    { name: "Keyboard reaches navigation with visible focus; skip link", standard: "WCAG 2.1.1, 2.4.1, 2.4.7", how: "Playwright Tab presses", status: "automated" },
    { name: "Logical focus order through the whole page", standard: "WCAG 2.4.3 Focus Order", how: "Needs a person (WCAG-EM)", status: "manual" },
  ] },
  { area: "Links and media", iso: "Reliability: faultlessness", checks: [
    { name: "No broken internal links, anchors or app routes", standard: "WCAG 2.4.4; ISO faultlessness", how: "Playwright on every page, 3 engines", status: "automated" },
    { name: "Every image loads", standard: "ISO faultlessness; WebCoderBench", how: "Playwright after scrolling (lazy images)", status: "automated" },
    { name: "Images have alternative text", standard: "WCAG 1.1.1", how: "axe-core", status: "automated" },
    { name: "Alternative text and link text are meaningful", standard: "WCAG 1.1.1, 2.4.4", how: "Needs a person", status: "manual" },
  ] },
  { area: "Responsive layout", iso: "Flexibility: adaptability", checks: [
    { name: "No sideways scrolling at 320, 390, 768 px", standard: "WCAG 1.4.10 Reflow", how: "Playwright, 3 engines", status: "automated" },
    { name: "Users can zoom on phones", standard: "WCAG 1.4.4 Resize Text", how: "Viewport meta check", status: "automated" },
    { name: "Text spacing and 200%/400% zoom", standard: "WCAG 1.4.12, 1.4.4", how: "Not yet automated", status: "not-covered" },
  ] },
  { area: "Cross-browser", iso: "Compatibility", checks: [
    { name: "Chromium (Chrome, Edge), Firefox, WebKit (Safari engine)", standard: "GOV.UK browser guidance; Playwright engines", how: "Functional checks run in each engine", status: "automated" },
    { name: "Real iOS Safari, Samsung Internet devices", standard: "GOV.UK", how: "Needs a device cloud or real phones", status: "not-covered" },
  ] },
  { area: "Performance", iso: "Performance efficiency", checks: [
    { name: "Lighthouse Performance, mobile and desktop", standard: "Google Lighthouse 13", how: "Median of 5 runs", status: "automated" },
    { name: "Loading, layout shift, blocking time", standard: "Core Web Vitals (lab; TBT stands in for INP)", how: "Lighthouse metrics", status: "automated" },
  ] },
  { area: "Accessibility", iso: "Interaction capability: inclusivity", checks: [
    { name: "WCAG 2.2 A and AA automated rules", standard: "axe-core 4.14 (about 57% of issues by volume, per Deque)", how: "Desktop and phone width", status: "automated" },
    { name: "Lighthouse Accessibility score", standard: "Google Lighthouse", how: "Median of 5 runs", status: "automated" },
    { name: "Screen reader walk-through, focus order, error announcements", standard: "W3C WCAG-EM 2.0", how: "Needs a person", status: "manual" },
  ] },
  { area: "Forms", iso: "Interaction capability: user error protection", checks: [
    { name: "No fake form without a working backend (brief rule)", standard: "Brief requirement; NN/g error prevention", how: "Rendered DOM check", status: "automated" },
    { name: "Required fields, error messages, success state", standard: "WCAG 3.3.1–3.3.3, 4.1.3; Vision2Web form cases", how: "Only applies to briefs that ask for a working form", status: "not-covered" },
  ] },
  { area: "Content and brief", iso: "Functional suitability: completeness, correctness", checks: [
    { name: "Address, hours (incl. Sunday closed), services, clinicians findable", standard: "WebGen-Bench task cases derived from the brief", how: "Rendered text, scored yes / partial / no", status: "automated" },
    { name: "Directions available (map or maps link)", standard: "WebGen-Bench task case", how: "Rendered DOM", status: "automated" },
    { name: "No invented phone number", standard: "Brief requirement; ISO correctness", how: "Pattern and tel: link check", status: "automated" },
    { name: "No other invented claims (credentials, prices, reviews)", standard: "ISO correctness", how: "Partly; full check needs a person or an AI reviewer", status: "partial" },
  ] },
  { area: "HTML and SEO", iso: "Compatibility: interoperability", checks: [
    { name: "Valid HTML", standard: "W3C Nu HTML Checker", how: "Rendered DOM, offline", status: "automated" },
    { name: "Distinct titles, meta descriptions, language, one main heading", standard: "WCAG 2.4.2, 3.1.1; Lighthouse SEO", how: "Rendered DOM", status: "automated" },
    { name: "Social preview tags", standard: "Open Graph protocol", how: "Rendered DOM", status: "automated" },
  ] },
  { area: "Security", iso: "Security", checks: [
    { name: "No insecure (http://) resources", standard: "OWASP; MDN HTTP Observatory", how: "Rendered DOM", status: "automated" },
    { name: "Security headers (CSP, HSTS, ...)", standard: "OWASP headers; MDN Observatory", how: "Set by the host, not the builder; reported separately for hosted sites", status: "not-covered" },
  ] },
  { area: "Reliability", iso: "Reliability: faultlessness", checks: [
    { name: "No JavaScript errors while loading", standard: "WebCoderBench console errors", how: "Playwright, 3 engines", status: "automated" },
  ] },
  { area: "Design and usability", iso: "Interaction capability: user engagement", checks: [
    { name: "10-criterion design rubric", standard: "ArtifactsBench method", how: "3 blind AI judges from different vendors", status: "automated" },
    { name: "Blind human ratings on the same rubric", standard: "Arena-style blind rating", how: "Human panel at /rate", status: "partial" },
    { name: "Usability heuristics with real visitors", standard: "NN/g 10 heuristics", how: "Needs moderated user testing", status: "not-covered" },
  ] },
];

const STATUS = {
  automated: { label: "Automated", cls: "bg-emerald-100 text-emerald-800" },
  partial: { label: "Partial", cls: "bg-amber-100 text-amber-800" },
  manual: { label: "Needs a person", cls: "bg-sky-100 text-sky-800" },
  "not-covered": { label: "Not covered", cls: "bg-rose-100 text-rose-800" },
};

export default function Page() {
  const all = ROWS.flatMap((r) => r.checks);
  const count = (s: keyof typeof STATUS) => all.filter((c) => c.status === s).length;
  return (
    <>
      <div className="wb-hero text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
          <a href="/" className="wb-display flex items-center gap-2 text-lg font-bold tracking-tight">
            <svg aria-hidden viewBox="0 0 24 24" className="size-6"><rect x="2" y="4" width="20" height="3" rx="1.5" fill="#ffd23f" /><rect x="2" y="10.5" width="14" height="3" rx="1.5" fill="#ff5e3a" /><rect x="2" y="17" width="17" height="3" rx="1.5" fill="#16b39e" /></svg>
            webgen-bench
          </a>
          <a href="/" className="text-sm text-white/75 hover:text-white">Back to results</a>
        </div>
        <div className="mx-auto grid max-w-6xl gap-4 px-4 pb-14 pt-6 sm:px-6">
          <h1 className="wb-display text-[clamp(2rem,4.6vw,3.6rem)] font-extrabold leading-tight tracking-tight">What we check, and what we don&apos;t</h1>
          <p className="max-w-3xl text-lg text-white/75">
            Coverage is organised by the ISO/IEC 25010:2023 software quality model, tested the way W3C WCAG-EM 2.0 recommends, across the browser engines GOV.UK guidance calls for, with brief-derived task tests modelled on WebGen-Bench (NeurIPS 2025).
          </p>
          <div className="flex flex-wrap gap-2 text-sm">
            {(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((s) => <span key={s} className={`rounded-full px-3 py-1 font-medium ${STATUS[s].cls}`}>{count(s)} {STATUS[s].label.toLowerCase()}</span>)}
          </div>
        </div>
      </div>
      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-12 sm:px-6">
        {ROWS.map((row) => (
          <section key={row.area} className="overflow-hidden rounded-2xl border border-[var(--wb-line)] bg-white">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--wb-line)] px-5 py-4">
              <h2 className="wb-display text-xl font-semibold">{row.area}</h2>
              <span className="text-sm text-[var(--wb-muted)]">ISO 25010: {row.iso}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-left text-xs text-[var(--wb-muted)]">
                  <tr><th className="px-5 py-2 font-medium">Check</th><th className="px-5 py-2 font-medium">Standard</th><th className="px-5 py-2 font-medium">How</th><th className="px-5 py-2 font-medium">Status</th></tr>
                </thead>
                <tbody>
                  {row.checks.map((c) => (
                    <tr key={c.name} className="border-t border-[var(--wb-line)]">
                      <td className="px-5 py-3 font-medium">{c.name}</td>
                      <td className="px-5 py-3 text-[var(--wb-muted)]">{c.standard}</td>
                      <td className="px-5 py-3 text-[var(--wb-muted)]">{c.how}</td>
                      <td className="px-5 py-3"><span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS[c.status].cls}`}>{STATUS[c.status].label}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
        <section className="grid gap-2 rounded-2xl border border-[var(--wb-line)] bg-white p-5 text-sm text-[var(--wb-muted)]">
          <h2 className="wb-display text-lg font-semibold text-[var(--wb-ink)]">Sources</h2>
          <p>ISO/IEC 25010:2023 (iso.org/standard/78176.html) · W3C WCAG-EM 2.0 (w3.org/TR/wcag-em-2/) · WCAG 2.2 · GOV.UK Service Manual: browsers and devices · Google Lighthouse 13 and Core Web Vitals (web.dev) · Deque automated coverage report · WebGen-Bench (arXiv 2505.03733) · Vision2Web (arXiv 2603.26648) · ArtifactsBench (arXiv 2507.04952) · WebCoderBench (arXiv 2601.02430) · OWASP HTTP Headers cheat sheet · MDN HTTP Observatory · NN/g 10 usability heuristics.</p>
        </section>
      </main>
    </>
  );
}
