import { test } from "node:test";
import assert from "node:assert/strict";
import { compare, hardFailures, summarize } from "./gate.ts";

const run = { content: { missingPages: [], missingFacts: [], forbiddenFound: [] }, axe: { violations: [{ impact: "moderate" }] }, validator: { errors: 0 } };
const fn = (verdicts: Record<string, string>) => ({ checks: Object.entries(verdicts).map(([id, verdict]) => ({ id, verdict })) });

test("hard failures", () => {
  assert.deepEqual(hardFailures(null, null), ["generation-missing"]);
  assert.deepEqual(hardFailures(run, fn({ "nav-present": "yes", "social-preview": "no", "seo-description": "partial" })), []);
  assert.deepEqual(hardFailures(run, fn({ reflow: "partial", "task-prices": "no", "task-hours": "na" })), ["reflow", "task-prices"]);
  assert.deepEqual(hardFailures({ ...run, axe: { violations: [{ impact: "serious" }] } }, fn({})), ["axe-serious"]);
  assert.deepEqual(hardFailures(run, null), ["functional-missing"]);
  assert.deepEqual(hardFailures(run, fn({}), { defects: ["contact.html@390px squeezed text \"Address\""] }), ["layout-defects"]);
  assert.deepEqual(hardFailures(run, fn({}), { defects: [] }), []);
});

test("regression rules", () => {
  const g = (passed: boolean, failures: string[] = []) => ({ brief: "b", run: "r", passed, failures });
  const base = summarize("s", "base", [g(true), g(true), g(true), g(false, ["reflow"])]);
  assert.deepEqual(compare(summarize("s", "x", [g(true), g(true), g(false, ["reflow"]), g(false, ["reflow"])]), base, 1), []);
  assert.equal(compare(summarize("s", "x", [g(true), g(false, ["reflow"]), g(false, ["reflow"]), g(false, ["reflow"])]), base, 1).length, 1);
  assert.match(compare(summarize("s", "x", [g(true), g(true), g(false, ["mobile-menu"]), g(false, ["mobile-menu"])]), base, 1)[0], /mobile-menu now fails in 2/);
  assert.deepEqual(compare(summarize("s", "x", [g(true)]), null, 1), []);
});
