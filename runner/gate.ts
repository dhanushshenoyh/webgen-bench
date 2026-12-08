import { readFile } from "node:fs/promises";

/** Checks a generation must pass outright. Soft checks (meta description, Open Graph) are reported but never gate. */
export const HARD_CHECKS = new Set([
  "nav-present", "nav-links-work", "keyboard-nav", "mobile-menu", "links-resolve", "images-load", "console-errors", "reflow",
  "no-fake-form", "no-invented-phone", "seo-title", "seo-lang", "zoom-allowed", "single-h1", "mixed-content",
]);
const isHard = (id: string) => HARD_CHECKS.has(id) || id.startsWith("task-");

export type Generation = { brief: string; run: string; passed: boolean; failures: string[] };
export type GateReport = { set: string; label: string; total: number; passed: number; passRate: number; generations: Generation[]; failuresByCheck: Record<string, number> };
export type GateSet = { briefs: string[]; runs: number };

/** One generation's hard failures from its stored run and functional results; a missing result is itself a failure. */
export function hardFailures(run: any | null, functional: any | null, layout: any | null = null): string[] {
  if (!run) return ["generation-missing"];
  const out: string[] = [];
  const c = run.content ?? {};
  if (c.missingPages?.length) out.push("content-pages");
  if (c.missingFacts?.length) out.push("content-facts");
  if (c.forbiddenFound?.length) out.push("content-forbidden");
  if ((run.axe?.violations ?? []).some((v: any) => v.impact === "critical" || v.impact === "serious")) out.push("axe-serious");
  if ((run.validator?.errors ?? 0) > 0) out.push("html-errors");
  // Layout results exist only for runs scored after the check was added (2026-12-08); older runs are not penalised.
  if (layout?.defects?.length) out.push("layout-defects");
  if (!functional) out.push("functional-missing");
  else for (const check of functional.checks) if (isHard(check.id) && (check.verdict === "no" || check.verdict === "partial")) out.push(check.id);
  return [...new Set(out)];
}

export function summarize(set: string, label: string, generations: Generation[]): GateReport {
  const failuresByCheck: Record<string, number> = {};
  for (const g of generations) for (const f of g.failures) failuresByCheck[f] = (failuresByCheck[f] ?? 0) + 1;
  const passed = generations.filter((g) => g.passed).length;
  return { set, label, total: generations.length, passed, passRate: generations.length ? passed / generations.length : 0, generations, failuresByCheck };
}

/**
 * Regression if the pass count drops by more than `allow` generations, or a hard check that never failed
 * in the baseline now fails in more than `allow` generations (a new systematic failure, not noise).
 */
export function compare(current: GateReport, baseline: GateReport | null, allow: number): string[] {
  if (!baseline) return [];
  const reasons: string[] = [];
  const scaled = Math.round((baseline.passRate * current.total));
  if (current.passed < scaled - allow) reasons.push(`pass count ${current.passed}/${current.total} is below baseline ${scaled}/${current.total} minus ${allow}`);
  for (const [check, n] of Object.entries(current.failuresByCheck))
    if (!baseline.failuresByCheck[check] && n > allow) reasons.push(`${check} now fails in ${n} generations (0 in baseline)`);
  return reasons;
}

export async function loadGeneration(brief: string, run: string): Promise<Generation> {
  const read = (path: string) => readFile(path, "utf8").then(JSON.parse).catch(() => null);
  const failures = hardFailures(await read(`results/${brief}/${run}.json`), await read(`results/${brief}/${run}.functional.json`), await read(`results/${brief}/${run}.layout.json`));
  return { brief, run, passed: failures.length === 0, failures };
}
