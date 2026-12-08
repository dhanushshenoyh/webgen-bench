import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { parseArgs, promisify } from "node:util";
import { execFile, spawn } from "node:child_process";
import { chromium } from "playwright-core";
import { chromePath } from "./browser.ts";
import { runAxe } from "./axe.ts";
import { checkBrief, sitePages, type Brief } from "./brief.ts";
import { runLighthouse } from "./lighthouse.ts";
import { pageUrl, serveSite } from "./serve.ts";
import { runValidator } from "./validator.ts";
import { runFunctional, type EngineName } from "./functional.ts";
import { captureSite } from "./capture.ts";
import { layoutDefects } from "./layout.ts";
import { compare, loadGeneration, summarize, type GateSet } from "./gate.ts";
import { judgeSite, krippendorffAlpha, type Rubric, type Verdict } from "./judge.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { engines: { type: "string", default: "chromium,firefox,webkit" }, judges: { type: "string" }, rubric: { type: "string", default: "design-v1" }, brief: { type: "string" }, tool: { type: "string" }, site: { type: "string" }, runs: { type: "string", default: "5" }, generated: { type: "string" }, notes: { type: "string" }, set: { type: "string", default: "gate-v1" }, label: { type: "string" }, baseline: { type: "string" }, allow: { type: "string", default: "1" }, "write-baseline": { type: "boolean" }, only: { type: "string" } },
});

const execFileAsync = promisify(execFile);
const AIM_COMMIT = "89cee07f5809a7fb26d11d16822ed0738318b377";
const AIM_PACKAGES = ["numpy<2", "pillow", "opencv-python-headless<4.11", "scikit-image", "scipy", "pydantic<2", "pyrtools", "loguru", "python-resize-image"];

async function hashDir(dir: string): Promise<string> {
  const hash = createHash("sha256");
  for (const file of (await readdir(dir, { recursive: true })).sort()) {
    const content = await readFile(join(dir, file)).catch(() => null);
    if (content) hash.update(file).update(content);
  }
  return hash.digest("hex").slice(0, 16);
}

async function run() {
  if (!values.brief || !values.tool || !values.site) throw new Error("Usage: pnpm bench run --brief <id> --tool <name> --site <dir> [--runs 5] [--generated YYYY-MM-DD] [--notes text]");
  const brief = JSON.parse(await readFile(`briefs/${values.brief}.json`, "utf8")) as Brief;
  const dir = resolve(values.site);
  const pages = await sitePages(dir);
  const runs = Number(values.runs);
  const server = await serveSite(dir);
  console.log(`${values.tool}: ${pages.length} pages, ${runs} Lighthouse runs per page and form factor`);
  try {
    const siteHash = await hashDir(dir);
    const previous = JSON.parse(await readFile(`results/${brief.id}/${values.tool}.json`, "utf8").catch(() => "null"));
    const reuse = previous?.siteHash === siteHash && previous?.lighthouseUrl === "root" && previous?.lighthouse?.length && previous.lighthouse[0].runs === runs;
    const lighthouse = reuse ? previous.lighthouse : [];
    if (reuse) console.log("  lighthouse: reusing results for identical site files");
    else if (runs === 0) console.log("  lighthouse: skipped (--runs 0)");
    for (const page of reuse || runs === 0 ? [] : pages) {
      for (const formFactor of ["mobile", "desktop"] as const) {
        lighthouse.push({ page, ...(await runLighthouse(pageUrl(server.origin, page), formFactor, runs)) });
        console.log(`  lighthouse ${page} ${formFactor} done`);
      }
    }
    const axe = await runAxe(server.origin, pages);
    console.log(`  axe: ${axe.violations.length} violations`);
    // Validate the rendered DOM so framework apps are checked on what they actually show, not their empty shell.
    const renderedDir = await mkdtemp(join(tmpdir(), "wb-rendered-"));
    for (const item of axe.rendered) await writeFile(join(renderedDir, item.page), item.html);
    const validator = await runValidator(renderedDir, axe.rendered.map((item) => item.page));
    console.log(`  validator: ${validator.errors} errors`);
    const content = await checkBrief(dir, brief, axe.rendered.map((item) => item.text));
    const result = {
      schema: 1, brief: brief.id, briefVersion: brief.version, tool: values.tool, generated: values.generated ?? null, notes: values.notes ?? null,
      evaluatedAt: new Date().toISOString(), siteHash, pages, lighthouse, axe: { ...axe, rendered: undefined }, validator, content, checkedOn: "rendered DOM (text and HTML) after JavaScript runs", lighthouseUrl: "root",
      environment: { node: process.version, platform: process.platform },
    };
    await mkdir(`results/${brief.id}`, { recursive: true });
    await writeFile(`results/${brief.id}/${values.tool}.json`, JSON.stringify(result, null, 2));
    console.log(`  wrote results/${brief.id}/${values.tool}.json`);
  } finally {
    await server.close();
  }
}

const DEFAULT_JUDGES = ["anthropic/claude-opus-5.5", "openai/gpt-5.5"];

/** Scores every stored site for a brief with several judge models on the design rubric, blind and absolute. */
async function design() {
  if (!values.brief) throw new Error("Usage: pnpm bench design --brief <id> [--judges a,b,c] [--rubric design-v1] [--only toolPrefix,toolPrefix]");
  const brief = JSON.parse(await readFile(`briefs/${values.brief}.json`, "utf8")) as Brief;
  const rubric = JSON.parse(await readFile(`rubric/${values.rubric}.json`, "utf8")) as Rubric;
  const judges = values.judges?.split(",").map((judge) => judge.trim()).filter(Boolean) ?? DEFAULT_JUDGES;
  const tools = (await readdir("sites")).filter((name) => name.startsWith(`${brief.id}--`)).map((name) => name.slice(brief.id.length + 2)).filter((tool) => !values.only || values.only.split(",").some((prefix) => tool.startsWith(prefix.trim()))).sort();
  type SiteDesign = { anonId: string; siteHash: string; shots: string[]; verdicts: Verdict[]; errors: string[] };
  const previous = JSON.parse(await readFile(`results/${brief.id}/design.json`, "utf8").catch(() => "{}")) as { rubric?: string; sites?: Record<string, SiteDesign>; judges?: string[] };
  const sites: Record<string, SiteDesign> = {};
  for (const tool of tools) {
    const dir = resolve(`sites/${brief.id}--${tool}`);
    const anonId = createHash("sha256").update(`${brief.id}:${tool}:${await hashDir(dir)}`).digest("hex").slice(0, 8);
    const server = await serveSite(dir);
    const shots = await captureSite(server.origin, await sitePages(dir));
    await server.close();
    const shotDir = `dashboard/public/panel/${brief.id}`;
    await mkdir(shotDir, { recursive: true });
    const shotNames: string[] = [];
    for (const shot of shots) {
      const name = `${anonId}-${shot.page.replace(/\.html$/, "")}-${shot.width}-${shot.index}.jpg`;
      await writeFile(`${shotDir}/${name}`, shot.jpeg);
      shotNames.push(name);
    }
    console.log(`${tool}: ${shots.length} screenshots, judging with ${judges.length} models`);
    const settled = await Promise.allSettled(judges.map((judge) => judgeSite(judge, rubric, brief.prompt, shots)));
    const siteHash = await hashDir(dir);
    const kept = previous.rubric === rubric.id && previous.sites?.[tool]?.siteHash === siteHash ? previous.sites[tool].verdicts.filter((v) => !judges.includes(v.judge)) : [];
    sites[tool] = { anonId, siteHash, shots: shotNames, verdicts: kept, errors: [] };
    settled.forEach((result, index) => {
      if (result.status === "fulfilled") sites[tool].verdicts.push(result.value);
      else sites[tool].errors.push(`${judges[index]}: ${String(result.reason?.message ?? result.reason).slice(0, 300)}`);
    });
    for (const verdict of sites[tool].verdicts) console.log(`  ${verdict.judge}: mean ${(Object.values(verdict.scores).reduce((a, b) => a + b, 0) / rubric.criteria.length).toFixed(2)}`);
    for (const error of sites[tool].errors) console.log(`  failed ${error}`);
  }
  const allJudges = [...new Set([...(previous.judges ?? []), ...judges])].filter((judge) => tools.some((tool) => sites[tool].verdicts.some((v) => v.judge === judge)));
  const alpha = (filter: (judge: string) => boolean) => {
    const items: (number | null)[][] = [];
    for (const tool of tools) for (const criterion of rubric.criteria)
      items.push(allJudges.filter(filter).map((judge) => sites[tool].verdicts.find((v) => v.judge === judge)?.scores[criterion.key] ?? null));
    return krippendorffAlpha(items);
  };
  const result = {
    schema: 1, brief: brief.id, rubric: rubric.id, judges: allJudges, evaluatedAt: new Date().toISOString(), sites,
    agreement: { allJudges: alpha(() => true), withoutAnthropic: alpha((judge) => !judge.startsWith("anthropic/")) },
    note: "Each site is scored on its own (absolute), from screenshots, with tool names hidden. Radial Pulse generates with an Anthropic model, so scores are also reported without the Anthropic judge.",
  };
  await mkdir(`results/${brief.id}`, { recursive: true });
  await writeFile(`results/${brief.id}/design.json`, JSON.stringify(result, null, 2));
  console.log(`agreement (Krippendorff alpha): all ${result.agreement.allJudges?.toFixed(2)}, without Anthropic ${result.agreement.withoutAnthropic?.toFixed(2)}`);
}

/** Standards-mapped functional checks (navigation, links, reflow, brief tasks, metadata) across browser engines. */
async function functional() {
  if (!values.brief || !values.tool || !values.site) throw new Error("Usage: pnpm bench functional --brief <id> --tool <name> --site <dir> [--engines chromium,firefox,webkit]");
  const brief = JSON.parse(await readFile(`briefs/${values.brief}.json`, "utf8")) as Brief;
  const dir = resolve(values.site);
  const server = await serveSite(dir);
  try {
    const result = await runFunctional(server.origin, await sitePages(dir), brief, (values.engines ?? "").split(",").filter(Boolean) as EngineName[]);
    await mkdir(`results/${brief.id}`, { recursive: true });
    await writeFile(`results/${brief.id}/${values.tool}.functional.json`, JSON.stringify({ schema: 1, brief: brief.id, tool: values.tool, siteHash: await hashDir(dir), evaluatedAt: new Date().toISOString(), ...result }, null, 2));
    const fails = result.checks.filter((c) => c.verdict === "no" || c.verdict === "partial");
    console.log(`  functional ${result.score}/100 on ${result.engines.join(", ")}; ${fails.length} not fully passed${fails.length ? ": " + fails.map((c) => `${c.id}${c.engine ? "@" + c.engine : ""}=${c.verdict}`).join(", ") : ""}`);
  } finally {
    await server.close();
  }
}

/** Visible layout defects (squeezed columns, overlapping or clipped text, tiny tap targets) at phone and desktop widths. */
async function layout() {
  if (!values.brief || !values.tool || !values.site) throw new Error("Usage: pnpm bench layout --brief <id> --tool <name> --site <dir>");
  const dir = resolve(values.site);
  const server = await serveSite(dir);
  const browser = await chromium.launch({ executablePath: chromePath(), args: ["--no-sandbox"] });
  const defects: string[] = [];
  try {
    for (const width of [390, 1440]) for (const page of await sitePages(dir)) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
      const tab = await context.newPage();
      await tab.goto(pageUrl(server.origin, page), { waitUntil: "load", timeout: 30_000 }).catch(() => {});
      await tab.waitForTimeout(1200);
      for (const defect of await layoutDefects(tab)) defects.push(`${page}@${width}px ${defect}`);
      await context.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
  await mkdir(`results/${values.brief}`, { recursive: true });
  await writeFile(`results/${values.brief}/${values.tool}.layout.json`, JSON.stringify({ schema: 1, brief: values.brief, tool: values.tool, siteHash: await hashDir(dir), evaluatedAt: new Date().toISOString(), widths: [390, 1440], defects }, null, 2));
  console.log(`  layout: ${defects.length ? defects.length + " defects: " + defects.slice(0, 4).join("; ") : "no defects"}`);
}

/** Headline metric: share of generations in a fixed held-out set that pass every hard check. Exits 1 on regression. */
async function gate() {
  if (!values.tool) throw new Error("Usage: pnpm bench gate --tool <run prefix, e.g. radialpulse-b5142269> [--set gate-v1] [--label text] [--baseline gate/baseline-<set>.json] [--allow 1] [--write-baseline]");
  const set = (JSON.parse(await readFile("gate/sets.json", "utf8")) as Record<string, GateSet>)[values.set!];
  if (!set) throw new Error(`unknown set ${values.set}`);
  const generations = [];
  for (const brief of set.briefs) for (let r = 1; r <= set.runs; r++) generations.push(await loadGeneration(brief, `${values.tool}-r${r}`));
  const report = summarize(values.set!, values.label ?? values.tool, generations);
  const baselinePath = values.baseline ?? `gate/baseline-${values.set}.json`;
  const baseline = JSON.parse(await readFile(baselinePath, "utf8").catch(() => "null"));
  const reasons = compare(report, baseline, Number(values.allow));
  for (const g of generations) console.log(`  ${g.passed ? "pass" : "FAIL"} ${g.brief} ${g.run}${g.failures.length ? ": " + g.failures.join(", ") : ""}`);
  console.log(`${report.label}: ${report.passed}/${report.total} generations pass all hard checks (${Math.round(report.passRate * 100)}%)` + (baseline ? `; baseline ${baseline.label} ${Math.round(baseline.passRate * 100)}%` : "; no baseline"));
  await mkdir("gate/reports", { recursive: true });
  await writeFile(`gate/reports/${report.label}.json`, JSON.stringify({ schema: 1, evaluatedAt: new Date().toISOString(), regression: reasons, ...report }, null, 2));
  if (values["write-baseline"]) { await writeFile(baselinePath, JSON.stringify(report, null, 2)); console.log(`  wrote ${baselinePath}`); }
  if (reasons.length) { for (const reason of reasons) console.error(`  regression: ${reason}`); process.exit(1); }
}

/** Aalto Interface Metrics on the first desktop screen of every stored home page, using AIM's own code at a pinned commit. */
async function aim() {
  const dir = resolve(".cache/aim");
  const head = await new Promise<string>((done) => execFile("git", ["-C", dir, "rev-parse", "HEAD"], (error, out) => done(error ? "" : out.trim())));
  if (head !== AIM_COMMIT) {
    await execFileAsync("git", ["clone", "--quiet", "https://github.com/aalto-ui/aim.git", dir]).catch(() => {});
    await execFileAsync("git", ["-C", dir, "fetch", "--quiet", "origin", AIM_COMMIT]);
    await execFileAsync("git", ["-C", dir, "checkout", "--quiet", AIM_COMMIT]);
  }
  const names = (await readdir("sites")).filter((name) => name.includes("--") && (!values.brief || name.startsWith(`${values.brief}--`))).sort();
  const shots = await mkdtemp(join(tmpdir(), "wb-aim-"));
  const manifest: Record<string, string> = {};
  const browser = await chromium.launch({ executablePath: chromePath(), args: ["--no-sandbox"] });
  try {
    for (const name of names) {
      const server = await serveSite(`sites/${name}`);
      // AIM's reference data uses 1280 x 800 desktop screenshots of the first screen.
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce", deviceScaleFactor: 1 });
      const page = await context.newPage();
      await page.goto(`${server.origin}/`, { waitUntil: "load", timeout: 30_000 });
      await page.waitForTimeout(1500);
      manifest[name] = join(shots, `${name}.png`);
      await page.screenshot({ path: manifest[name] });
      await context.close();
      await server.close();
    }
  } finally {
    await browser.close();
  }
  await writeFile(join(shots, "manifest.json"), JSON.stringify(manifest));
  const python = ["run", "--quiet", "--python", "3.12", ...AIM_PACKAGES.flatMap((p) => ["--with", p]), "python", "runner/aim.py", dir, join(shots, "manifest.json")];
  console.log(`measuring ${names.length} screenshots with AIM (the clutter metrics take a few seconds per site)`);
  const stdout = await new Promise<string>((done, fail) => {
    // Progress lines from the Python side go straight to the terminal; only stdout (the JSON) is captured.
    const child = spawn("uv", python, { stdio: ["ignore", "pipe", "inherit"] });
    let out = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.on("error", fail);
    child.on("close", (code) => (code === 0 ? done(out) : fail(new Error(`AIM exited with code ${code}`))));
  });
  const measured = JSON.parse(stdout) as Record<string, Record<string, number | null>>;
  const byBrief: Record<string, Record<string, Record<string, number | null>>> = {};
  for (const [name, metrics] of Object.entries(measured)) {
    const [brief, tool] = name.split("--");
    (byBrief[brief] ??= {})[tool] = metrics;
  }
  for (const [brief, tools] of Object.entries(byBrief)) {
    await writeFile(`results/${brief}/aim.json`, JSON.stringify({ schema: 1, tool: "Aalto Interface Metrics", commit: AIM_COMMIT, screenshot: "home page, first 1280 x 800 screen, reduced motion", evaluatedAt: new Date().toISOString(), sites: tools }, null, 2));
    console.log(`wrote results/${brief}/aim.json (${Object.keys(tools).length} sites)`);
  }
}

const commands: Record<string, () => Promise<void>> = { run, design, functional, layout, gate, aim };
const command = commands[positionals[0] ?? ""];
if (command) command().catch((error) => { console.error(error); process.exit(1); });
else console.log("Commands: run, design, functional, layout, gate, aim");
