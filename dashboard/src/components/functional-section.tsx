"use client";

import { CountUp } from "@/components/viz";

type Check = { id: string; category: string; title: string; standard: string; verdict: "yes" | "partial" | "no" | "na"; detail: string; engine?: string };
type Functional = { score: number; engines: string[]; byCategory: Record<string, number>; checks: Check[] } | null;

function Cell({ verdict, detail }: { verdict: Check["verdict"] | undefined; detail?: string }) {
  const style = verdict === "yes" ? { bg: "#10a37f", path: "M4.5 8.2 7 10.5 11.5 5.8", label: "pass" }
    : verdict === "partial" ? { bg: "#e8a200", path: "M5 8h6", label: "partial" }
    : verdict === "no" ? { bg: "#e5484d", path: "M5.5 5.5 10.5 10.5M10.5 5.5 5.5 10.5", label: "fail" }
    : null;
  if (!style) return <span className="text-xs text-[var(--wb-muted)]" title={detail}>n/a</span>;
  return (
    <span title={`${style.label}: ${detail ?? ""}`} className="inline-flex transition-transform hover:scale-125">
      <svg viewBox="0 0 16 16" className="size-5" aria-label={style.label}><circle cx="8" cy="8" r="8" fill={style.bg} /><path d={style.path} fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}

export function FunctionalSection({ runs, name, color }: { runs: { tool: string; functional?: Functional }[]; name: (tool: string) => string; color: (tool: string) => string }) {
  const withData = runs.filter((r) => r.functional);
  if (!withData.length) return null;
  const engines = [...new Set(withData.flatMap((r) => r.functional!.engines))];
  const rows = new Map<string, { title: string; category: string; standard: string; perEngine: boolean }>();
  for (const r of withData) for (const c of r.functional!.checks) rows.set(c.id, { title: c.title, category: c.category, standard: c.standard, perEngine: Boolean(c.engine) });
  const categories = [...new Set([...rows.values()].map((r) => r.category))];

  return (
    <section id="functional" className="grid scroll-mt-8 gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <h2 className="wb-display text-3xl font-bold tracking-tight">Does everything work?</h2>
          <p className="max-w-2xl text-[var(--wb-muted)]">
            Navigation, phone menu, keyboard, links, images, layout, errors, metadata and tasks taken from the brief, checked in {engines.join(", ")}. Scored like WebGen-Bench: pass 1, partial 0.5, fail 0. <a href="/coverage" className="font-medium text-[var(--wb-ink)] underline underline-offset-2">See every check and its standard</a>.
          </p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {withData.map((r) => (
          <div key={r.tool} className="grid gap-3 rounded-2xl border border-[var(--wb-line)] bg-white p-5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="wb-display flex items-center gap-2 font-semibold"><span className="size-2.5 rounded-full" style={{ background: color(r.tool) }} />{name(r.tool)}</span>
              <span><CountUp value={r.functional!.score} className="wb-num text-2xl font-bold" /><span className="text-xs text-[var(--wb-muted)]"> /100</span></span>
            </div>
            {categories.map((cat) => {
              const v = r.functional!.byCategory[cat];
              return (
                <div key={cat} className="grid grid-cols-[8.5rem_1fr_2.2rem] items-center gap-2 text-xs">
                  <span className="truncate text-[var(--wb-muted)]">{cat}</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-[var(--wb-paper)]"><span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${v ?? 0}%`, background: color(r.tool) }} /></span>
                  <span className="wb-num text-right font-semibold">{v ?? "—"}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <details className="rounded-2xl border border-[var(--wb-line)] bg-white">
        <summary className="cursor-pointer px-5 py-4 font-semibold">Every check, per site and browser engine</summary>
        <div className="overflow-x-auto border-t border-[var(--wb-line)]">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-[var(--wb-muted)]">
              <tr>
                <th className="px-4 py-2 font-medium">Check</th>
                {withData.map((r) => <th key={r.tool} className="px-2 py-2 text-center font-medium">{name(r.tool)}</th>)}
              </tr>
            </thead>
            <tbody>
              {categories.map((cat) => (
                <>
                  <tr key={cat}><td colSpan={withData.length + 1} className="bg-[var(--wb-paper)] px-4 py-1.5 text-xs font-semibold text-[var(--wb-muted)]">{cat}</td></tr>
                  {[...rows.entries()].filter(([, row]) => row.category === cat).map(([id, row]) => (
                    <tr key={id} className="border-t border-[var(--wb-line)]">
                      <td className="px-4 py-2"><span className="font-medium">{row.title}</span><span className="block text-xs text-[var(--wb-muted)]">{row.standard}</span></td>
                      {withData.map((r) => (
                        <td key={r.tool} className="px-2 py-2 text-center">
                          {row.perEngine
                            ? <span className="inline-flex gap-1">{engines.map((e) => { const c = r.functional!.checks.find((x) => x.id === id && x.engine === e); return <span key={e} title={e}><Cell verdict={c?.verdict} detail={`${e}: ${c?.detail ?? "not run"}`} /></span>; })}</span>
                            : (() => { const c = r.functional!.checks.find((x) => x.id === id); return <Cell verdict={c?.verdict} detail={c?.detail} />; })()}
                        </td>
                      ))}
                    </tr>
                  ))}
                </>
              ))}
            </tbody>
          </table>
          <p className="px-4 py-3 text-xs text-[var(--wb-muted)]">Engine checks show one mark per engine, in the order {engines.join(", ")}. Hover a mark for the measured detail.</p>
        </div>
      </details>
    </section>
  );
}
