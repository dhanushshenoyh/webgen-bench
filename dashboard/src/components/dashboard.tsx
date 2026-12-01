"use client";

import { useEffect, useMemo, useState } from "react";
import raw from "@/data/results.json";
import { SiteHeader } from "@/components/site-header";

type Check = { id: string; category: string; title: string; standard: string; verdict: "yes" | "partial" | "no" | "na"; detail: string; engine?: string };
type Rule = { id: string; impact: string | null; help: string; wcag: string[]; nodes: number; pages: string[] };
type Lh = { scores: Record<"performance" | "accessibility" | "best-practices" | "seo", number | null>; runs: number; version: string };
type Run = {
  brief: string; tool: string; generated: string | null; notes: string | null; pages: string[];
  lighthouse: Record<"mobile" | "desktop", Lh>;
  axe: { version: string; rules: Rule[] };
  validator: { name: string; errors: number; top: { page: string; message: string }[] };
  content: { missingPages: string[]; missingFacts: string[] };
  functional: { score: number; engines: string[]; checks: Check[] } | null;
  hardFailures: string[];
};
type Brief = { id: string; title: string; prompt: string; requiredFacts: string[]; heldOut: boolean; difficulty: string | null };
type Verdict = { judge: string; scores: Record<string, number> };
type DesignBrief = { judges: string[]; sites: Record<string, { verdicts: Verdict[] }> };
type Panel = { raters: number };
const data = raw as unknown as {
  collectedAt: string; briefs: Record<string, Brief>; runs: Run[]; design: Record<string, DesignBrief>;
  aim?: Record<string, { commit: string; sites: Record<string, Record<string, number | null>> }>;
  rubric: { criteria: { key: string; label: string }[] };
  gate: { sets: Record<string, { briefs: string[]; runs: number; note: string }>; baselines: Record<string, string> };
};

const SET = "gate-v1";
const AIM_MEASURES = [
  { key: "colorfulness", label: "Colourfulness", source: "Hasler and Süsstrunk" },
  { key: "contourDensity", label: "Contour density", source: "edge pixels share" },
  { key: "featureCongestion", label: "Feature congestion", source: "Rosenholtz clutter" },
  { key: "subbandEntropy", label: "Subband entropy", source: "Rosenholtz clutter" },
  { key: "figureGroundContrast", label: "Figure-ground contrast", source: "" },
  { key: "luminanceSd", label: "Luminance spread", source: "" },
];
const set = data.gate.sets[SET];

/** A builder version is everything before the run suffix, e.g. radialpulse-rt126 or replit. */
const versionOf = (tool: string) => tool.replace(/-r\d+$/, "");
const runOf = (tool: string) => Number(tool.match(/-r(\d+)$/)?.[1] ?? 1);
function versionName(version: string) {
  const runtime = version.match(/^radialpulse-rt(\d+)$/);
  if (runtime) return { name: "Radial Pulse", detail: `runtime ${runtime[1]}` };
  if (version === "radialpulse") return { name: "Radial Pulse", detail: "earlier build" };
  const names: Record<string, string> = { replit: "Replit", lovable: "Lovable", v0: "v0", bolt: "Bolt" };
  return { name: names[version] ?? version, detail: "" };
}
const fullName = (version: string) => { const v = versionName(version); return v.detail ? `${v.name}, ${v.detail}` : v.name; };
const briefName = (id: string) => data.briefs[id]?.title.replace(/\s*\(.*\)$/, "") ?? id;
const briefKind = (id: string) => data.briefs[id]?.title.match(/\((?:fictional )?(.*)\)$/)?.[1] ?? "";

const FAILURE_LABELS: Record<string, string> = {
  "generation-missing": "Generation crashed, no site",
  "functional-missing": "Not tested yet",
  "content-pages": "A required page is missing",
  "content-facts": "A fact from the brief is missing",
  "content-forbidden": "Contains content the brief forbids",
  "axe-serious": "Serious or critical accessibility errors",
  "html-errors": "HTML does not validate",
  "task-language-te": "Telugu pages missing or not linked",
};
function failureLabel(id: string) {
  if (FAILURE_LABELS[id]) return FAILURE_LABELS[id];
  const check = data.runs.flatMap((r) => r.functional?.checks ?? []).find((c) => c.id === id);
  return check?.title ?? id;
}

type Cell = { brief: string; tool: string; run: Run | null };

function useBoard() {
  return useMemo(() => {
    const inSet = data.runs.filter((r) => set.briefs.includes(r.brief) && /-r\d+$/.test(r.tool));
    const all = [...new Set(inSet.map((r) => versionOf(r.tool)))].filter((v) => v !== "radialpulse");
    // Our latest runtime and the gate baseline, then every other builder; older runtimes stay in the repository.
    const ours = all.filter((v) => v.startsWith("radialpulse-rt")).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    const baseline = data.gate.baselines[SET];
    const versions = [...new Set([ours[0], ours.includes(baseline) ? baseline : undefined].filter((v): v is string => Boolean(v))),
      ...all.filter((v) => !v.startsWith("radialpulse")).sort()];
    const cells = (version: string, brief: string): Cell[] => Array.from({ length: set.runs }, (_, i) => {
      const tool = `${version}-r${i + 1}`;
      return { brief, tool, run: inSet.find((r) => r.brief === brief && r.tool === tool) ?? null };
    });
    // A version is only compared on the briefs it attempted; Replit was run on the first three.
    const attempted = (version: string) => set.briefs.filter((b) => inSet.some((r) => r.brief === b && versionOf(r.tool) === version) || version.startsWith("radialpulse-rt"));
    const tally = (version: string) => {
      const all = attempted(version).flatMap((b) => cells(version, b));
      const passed = all.filter((c) => c.run && c.run.hardFailures.length === 0).length;
      const failures: Record<string, number> = {};
      for (const c of all) for (const f of c.run ? c.run.hardFailures : ["generation-missing"]) failures[f] = (failures[f] ?? 0) + 1;
      return { total: all.length, passed, failures };
    };
    return { versions, cells, attempted, tally };
  }, []);
}

function Tile({ cell, selected, onSelect }: { cell: Cell; selected: boolean; onSelect: () => void }) {
  const failures = cell.run ? cell.run.hardFailures : ["generation-missing"];
  const pass = failures.length === 0;
  const missing = !cell.run;
  const label = `${briefName(cell.brief)}, run ${runOf(cell.tool)}: ${pass ? "passes every hard check" : failures.map(failureLabel).join("; ")}`;
  return (
    <button type="button" onClick={onSelect} aria-pressed={selected} aria-label={label} title={label}
      className={`wb-tile ${pass ? "wb-tile-pass" : missing ? "wb-tile-missing" : "wb-tile-fail"} ${selected ? "wb-tile-selected" : ""}`}>
      {pass ? (
        <svg viewBox="0 0 16 16" aria-hidden className="size-4"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      ) : missing ? (
        <span className="text-[11px] font-semibold">none</span>
      ) : (
        <span className="wb-num text-sm font-bold">{failures.length}</span>
      )}
    </button>
  );
}

function Score({ label, value, good = 90, poor = 50, lowerIsBetter = false }: { label: string; value: number | null | undefined; good?: number; poor?: number; lowerIsBetter?: boolean }) {
  const tone = value == null ? "" : lowerIsBetter ? (value <= good ? "wb-good" : value >= poor ? "wb-poor" : "wb-fair") : value >= good ? "wb-good" : value < poor ? "wb-poor" : "wb-fair";
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-[var(--wb-muted)]">{label}</dt>
      <dd className={`wb-num text-xl font-semibold ${tone}`}>{value ?? "not run"}</dd>
    </div>
  );
}

function Inspector({ cell }: { cell: Cell }) {
  const run = cell.run;
  const brief = data.briefs[cell.brief];
  const version = versionOf(cell.tool);
  if (!run) {
    return (
      <div className="grid gap-2">
        <h3 className="wb-display text-2xl font-bold">{briefName(cell.brief)}, run {runOf(cell.tool)}</h3>
        <p className="text-[var(--wb-muted)]">{fullName(version)} did not produce a site for this run. A missing site counts as a failed generation.</p>
      </div>
    );
  }
  const failing = (run.functional?.checks ?? []).filter((c) => c.verdict === "no" || c.verdict === "partial");
  const engines = (id: string) => failing.filter((c) => c.id === id);
  const lh = run.lighthouse.mobile.scores;
  const site = `/sites/${cell.brief}--${cell.tool}/`;
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <p className="text-sm text-[var(--wb-muted)]">{fullName(version)}{run.generated ? `, generated ${run.generated}` : ""}</p>
          <h3 className="wb-display text-2xl font-bold">{briefName(cell.brief)}, run {runOf(cell.tool)}</h3>
        </div>
        <a href={site} target="_blank" rel="noreferrer" className="wb-button">
          Open the site
          <svg viewBox="0 0 16 16" aria-hidden className="size-3.5"><path d="M6 3h7v7M13 3 4 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </a>
      </div>

      {run.hardFailures.length === 0 ? (
        <p className="wb-verdict wb-verdict-pass">Passes every hard check.</p>
      ) : (
        <div className="grid gap-3">
          <p className="wb-verdict wb-verdict-fail">Fails {run.hardFailures.length} hard check{run.hardFailures.length === 1 ? "" : "s"}.</p>
          <ul className="grid gap-3">
            {run.hardFailures.map((id) => (
              <li key={id} className="grid gap-1 border-l-2 border-[var(--wb-fail)] pl-3">
                <span className="font-semibold">{failureLabel(id)}</span>
                <span className="text-sm text-[var(--wb-muted)]">
                  {id === "axe-serious" ? run.axe.rules.filter((r) => r.impact === "serious" || r.impact === "critical").map((r) => `${r.help} (${r.nodes} element${r.nodes === 1 ? "" : "s"})`).join("; ")
                    : id === "html-errors" ? `${run.validator.errors} error${run.validator.errors === 1 ? "" : "s"}. ${run.validator.top[0]?.message ?? ""}`
                    : id === "content-facts" ? `Missing: ${run.content.missingFacts.join(", ")}`
                    : id === "content-pages" ? `Missing: ${run.content.missingPages.join(", ")}`
                    : engines(id).map((c) => `${c.engine ? `${c.engine}: ` : ""}${c.detail}`).join(" · ") || ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[var(--wb-line)] pt-5 sm:grid-cols-4">
        <Score label="Functional checks" value={run.functional?.score} />
        <Score label="Accessibility errors (axe)" value={run.axe.rules.length} good={0} poor={1} lowerIsBetter />
        <Score label="HTML errors" value={run.validator.errors} good={0} poor={1} lowerIsBetter />
        <Score label="Brief facts present" value={brief ? brief.requiredFacts.length - run.content.missingFacts.length : null} good={brief?.requiredFacts.length ?? 0} poor={(brief?.requiredFacts.length ?? 0)} />
        <Score label="Mobile performance" value={lh.performance} />
        <Score label="Mobile accessibility" value={lh.accessibility} />
        <Score label="Best practices" value={lh["best-practices"]} />
        <Score label="SEO" value={lh.seo} />
      </dl>
      <p className="text-xs text-[var(--wb-muted)]">
        {run.lighthouse.mobile.runs ? `Lighthouse scores are out of 100, on mobile, the median of ${run.lighthouse.mobile.runs} runs per page.` : "Lighthouse has not been run on this site yet."}
      </p>
    </div>
  );
}

export function Dashboard() {
  const board = useBoard();
  const firstFail = board.versions.flatMap((v) => set.briefs.flatMap((b) => board.cells(v, b))).find((c) => c.run && c.run.hardFailures.length) ?? board.cells(board.versions[0], set.briefs[0])[0];
  const [selected, setSelected] = useState<Cell>(firstFail);
  const [panel, setPanel] = useState<Panel | null>(null);
  useEffect(() => {
    fetch("/api/ratings?brief=demo-clinic-a").then((r) => (r.ok ? r.json() : null)).then(setPanel).catch(() => setPanel(null));
  }, []);
  const select = (cell: Cell) => {
    setSelected(cell);
    if (window.matchMedia("(max-width: 1023px)").matches) document.getElementById("inspect")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const tallies = board.versions.map((v) => ({ version: v, ...board.tally(v) }));
  const allFailures = [...new Set(tallies.flatMap((t) => Object.keys(t.failures)))].sort((a, b) => Math.max(...tallies.map((t) => t.failures[b] ?? 0)) - Math.max(...tallies.map((t) => t.failures[a] ?? 0)));
  const maxFail = Math.max(1, ...tallies.map((t) => t.total));
  const design = data.design["demo-clinic-a"];
  // Compare versions only on briefs every measured version attempted, so averages cover the same businesses.
  const aimVersions = tallies.map((t) => t.version).filter((v) => set.briefs.some((b) => Object.keys(data.aim?.[b]?.sites ?? {}).some((tool) => versionOf(tool) === v)));
  const aimBriefs = set.briefs.filter((b) => aimVersions.every((v) => Object.keys(data.aim?.[b]?.sites ?? {}).some((tool) => versionOf(tool) === v)));
  const aimRows = tallies.map((t) => {
    const sites = aimBriefs.flatMap((b) => Object.entries(data.aim?.[b]?.sites ?? {}).filter(([tool]) => versionOf(tool) === t.version).map(([, v]) => v));
    const values = Object.fromEntries(AIM_MEASURES.map((m) => { const v = sites.map((s) => s[m.key]).filter((x): x is number => typeof x === "number"); return [m.key, v.length ? v.reduce((a, b) => a + b, 0) / v.length : null]; }));
    return { version: t.version, count: sites.length, values };
  }).filter((r) => r.count > 0);

  return (
    <div className="min-h-screen">
      <SiteHeader current="results" />

      <main className="mx-auto grid max-w-6xl gap-20 px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
        <section aria-labelledby="board-title" className="grid gap-8">
          <div className="grid max-w-3xl gap-4">
            <h1 id="board-title" className="wb-display text-[clamp(2rem,4.6vw,3.4rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-balance">
              How many generated websites work on the first try?
            </h1>
            <p className="text-lg leading-relaxed text-[var(--wb-muted)]">
              Each builder gets the same written brief for {set.briefs.length} fictional businesses, {set.runs} times each. A site passes only if it has every fact from the brief, no serious accessibility errors, valid HTML, and every working-site check passes in Chrome, Firefox and Safari&apos;s engine.
            </p>
          </div>

          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <div className="wb-panel overflow-x-auto p-4 sm:p-6">
              <table className="wb-board w-full sm:min-w-[30rem]">
                <caption className="sr-only">Pass or fail for every generation. Select a square to inspect that site.</caption>
                <thead>
                  <tr>
                    <th scope="col" className="w-[38%] pb-3 text-left text-sm font-medium text-[var(--wb-muted)]">Brief</th>
                    {tallies.map((t) => (
                      <th key={t.version} scope="col" className="pb-3 text-left align-bottom">
                        <span className="wb-display block font-bold leading-tight">{versionName(t.version).name}</span>
                        <span className="block text-xs font-normal text-[var(--wb-muted)]">{versionName(t.version).detail ? `${versionName(t.version).detail}${t.version === data.gate.baselines[SET] ? ", baseline" : ""}` : "\u00a0"}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {set.briefs.map((b) => (
                    <tr key={b} className="border-t border-[var(--wb-line)]">
                      <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                        <span className="block text-sm font-semibold leading-tight">{briefName(b)}</span>
                        <span className="block text-xs text-[var(--wb-muted)]">{briefKind(b)}</span>
                      </th>
                      {tallies.map((t) => (
                        <td key={t.version} className="py-2.5 pr-2">
                          {board.attempted(t.version).includes(b) ? (
                            <span className="flex gap-1.5">
                              {board.cells(t.version, b).map((c) => <Tile key={c.tool} cell={c} selected={selected.tool === c.tool && selected.brief === c.brief} onSelect={() => select(c)} />)}
                            </span>
                          ) : <span className="text-xs text-[var(--wb-muted)]">not run</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[var(--wb-ink)]">
                    <th scope="row" className="pt-3 text-left text-sm font-semibold">Pass every check</th>
                    {tallies.map((t) => (
                      <td key={t.version} className="pt-3">
                        <span className="wb-num text-2xl font-bold">{t.passed}</span>
                        <span className="text-sm text-[var(--wb-muted)]"> of {t.total}</span>
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
              <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--wb-muted)]" aria-label="Legend">
                <li className="flex items-center gap-2"><span className="wb-tile wb-tile-pass wb-tile-sm" aria-hidden><svg viewBox="0 0 16 16" className="size-3"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Passes</li>
                <li className="flex items-center gap-2"><span className="wb-tile wb-tile-fail wb-tile-sm wb-num text-[11px] font-bold" aria-hidden>2</span>Fails, with the number of failed checks</li>
                <li className="flex items-center gap-2"><span className="wb-tile wb-tile-missing wb-tile-sm" aria-hidden /> Crashed, no site</li>
              </ul>
            </div>

            <div id="inspect" className="wb-panel scroll-mt-4 p-5 sm:p-7" aria-live="polite">
              <Inspector cell={selected} />
            </div>
          </div>
        </section>

        <section id="failures" aria-labelledby="failures-title" className="grid scroll-mt-6 gap-6">
          <div className="grid max-w-3xl gap-2">
            <h2 id="failures-title" className="wb-display text-3xl font-bold tracking-tight">Why sites fail</h2>
            <p className="text-[var(--wb-muted)]">How many generations fail each check. One site can fail several. Bars are out of all generations that builder attempted.</p>
          </div>
          <div className="wb-panel overflow-x-auto p-4 sm:p-6">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="text-left text-[var(--wb-muted)]">
                  <th scope="col" className="pb-3 font-medium">Check</th>
                  {tallies.map((t) => <th key={t.version} scope="col" className="pb-3 font-medium">{fullName(t.version)}</th>)}
                </tr>
              </thead>
              <tbody>
                {allFailures.map((id) => (
                  <tr key={id} className="border-t border-[var(--wb-line)]">
                    <th scope="row" className="py-2.5 pr-4 text-left font-medium">{failureLabel(id)}</th>
                    {tallies.map((t) => {
                      const n = t.failures[id] ?? 0;
                      return (
                        <td key={t.version} className="py-2.5 pr-4">
                          <span className="flex items-center gap-2">
                            <span className="h-2.5 rounded-sm bg-[var(--wb-fail)]" style={{ width: `${(n / maxFail) * 6}rem`, opacity: n ? 1 : 0 }} aria-hidden />
                            <span className={`wb-num ${n ? "font-semibold" : "text-[var(--wb-muted)]"}`}>{n ? `${n} of ${t.total}` : "none"}</span>
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="design" aria-labelledby="design-title" className="grid scroll-mt-6 gap-6">
          <div className="grid max-w-3xl gap-2">
            <h2 id="design-title" className="wb-display text-3xl font-bold tracking-tight">Design</h2>
            <p className="text-[var(--wb-muted)]">
              Design is not part of the pass rate. It is measured separately with published instruments: Aalto Interface Metrics for visual clutter and colour, and the VisAWI-S and UEQ-S questionnaires answered by people. AI judges are a supporting signal only, so far on the tuning brief.
            </p>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            {aimRows.length > 0 && (
              <div className="wb-panel p-5 sm:p-6 lg:col-span-2">
                <h3 className="wb-display font-bold">Aalto Interface Metrics</h3>
                <p className="mt-1 text-sm text-[var(--wb-muted)]">Computed by AIM&apos;s published code, unchanged, on the first desktop screen of each home page; averaged over the {aimBriefs.length} briefs every builder here attempted. These are measurements, not grades: AIM sets no pass mark. Lower clutter (feature congestion, subband entropy) and higher figure-ground contrast generally mean an easier-to-scan page.</p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[34rem] text-sm">
                    <thead><tr className="text-left text-[var(--wb-muted)]"><th scope="col" className="pb-2 font-medium">Measure</th>{aimRows.map((r) => <th key={r.version} scope="col" className="pb-2 font-medium">{fullName(r.version)}</th>)}</tr></thead>
                    <tbody>
                      {AIM_MEASURES.map((m) => (
                        <tr key={m.key} className="border-t border-[var(--wb-line)]">
                          <th scope="row" className="py-2 pr-3 text-left font-normal">{m.label}{m.source && <span className="block text-xs text-[var(--wb-muted)]">{m.source}</span>}</th>
                          {aimRows.map((r) => <td key={r.version} className="wb-num py-2 font-semibold">{r.values[m.key] == null ? "none" : r.values[m.key]!.toFixed(2)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {design && (
              <div className="wb-panel p-5 sm:p-6">
                <h3 className="wb-display font-bold">AI judges on Demo Clinic A</h3>
                <p className="mt-1 text-sm text-[var(--wb-muted)]">Scale 1 to 5, scored blind from screenshots by {design.judges.length} models from different vendors.</p>
                <table className="mt-4 w-full text-sm">
                  <thead><tr className="text-left text-[var(--wb-muted)]"><th scope="col" className="pb-2 font-medium">Criterion</th>{Object.keys(design.sites).map((tool) => <th key={tool} scope="col" className="pb-2 font-medium">{versionName(tool).name}</th>)}</tr></thead>
                  <tbody>
                    {data.rubric.criteria.map((c) => (
                      <tr key={c.key} className="border-t border-[var(--wb-line)]">
                        <th scope="row" className="py-2 pr-3 text-left font-normal">{c.label}</th>
                        {Object.entries(design.sites).map(([tool, s]) => {
                          const v = s.verdicts.map((x) => x.scores[c.key]).filter((x) => typeof x === "number");
                          return <td key={tool} className="wb-num py-2 font-semibold">{v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : "none"}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="wb-panel wb-panel-ultra grid content-start gap-4 p-5 sm:p-6">
              <h3 className="wb-display text-xl font-bold">Rate the sites yourself</h3>
              <p className="text-white/80">You see each site without the builder&apos;s name, in random order, and answer two short published questionnaires: VisAWI-S for visual appeal and UEQ-S for the experience. About five minutes per site.</p>
              <p className="text-sm text-white/70">{panel === null ? "" : panel.raters === 0 ? "No ratings yet." : `${panel.raters} ${panel.raters === 1 ? "person has" : "people have"} rated so far.`}</p>
              <a href="/rate" className="wb-button wb-button-light w-fit">Start rating</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--wb-line)] bg-white">
        <div className="mx-auto grid max-w-6xl gap-3 px-4 py-10 text-sm text-[var(--wb-muted)] sm:px-6 md:grid-cols-[1fr_auto]">
          <div className="grid gap-1">
            <p>Tools: Lighthouse {data.runs.find((r) => r.lighthouse.mobile.version)?.lighthouse.mobile.version}, axe-core {data.runs[0]?.axe.version}, {data.runs[0]?.validator.name}, Playwright in Chromium, Firefox and WebKit. Every site is served from the same local static server.</p>
            <p>The pass rate is compared against {fullName(data.gate.baselines[SET] ?? "")} as the baseline. Updated {new Date(data.collectedAt).toUTCString()}.</p>
          </div>
          <div className="flex gap-4 md:items-end">
            <a className="underline-offset-2 hover:text-[var(--wb-ink)] hover:underline" href="https://github.com/dhanushshenoyh/webgen-bench/blob/main/METHODOLOGY.md">Methodology</a>
            <a className="underline-offset-2 hover:text-[var(--wb-ink)] hover:underline" href="https://github.com/dhanushshenoyh/webgen-bench">Source</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
