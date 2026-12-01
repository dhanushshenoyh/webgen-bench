"use client";

import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { useState } from "react";
import raw from "@/data/results.json";
import { AGREEMENT, ITEMS } from "@/lib/questionnaires";

const data = raw as unknown as {
  briefs: Record<string, { id: string; title: string; prompt: string }>;
  panel: Record<string, { anonId: string; pages: string[] }[]>;
};
const ROLES = [
  { value: "designer", label: "Designer" },
  { value: "developer", label: "Developer" },
  { value: "product", label: "Product or business" },
  { value: "clinic-staff", label: "Clinic staff" },
  { value: "patient", label: "Patient or member of the public" },
  { value: "other", label: "Other" },
];
const LETTERS = "ABCDEFGH";

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function RatePanel() {
  const briefIds = Object.keys(data.panel);
  const [briefId] = useState(briefIds[0]);
  const [order, setOrder] = useState<{ anonId: string; pages: string[] }[]>([]);
  const [step, setStepState] = useState(-1);
  const [role, setRole] = useState("");
  const [initials, setInitials] = useState("");
  const [scores, setScores] = useState<Record<string, Record<string, number>>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [preferred, setPreferred] = useState("");
  const [page, setPage] = useState("index.html");
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const brief = data.briefs[briefId];
  const siteCount = data.panel[briefId]?.length ?? 0;
  const setStep = (next: number) => { setStepState(next); setPage("index.html"); };
  const start = () => { setOrder(shuffle(data.panel[briefId] ?? [])); setStep(0); };

  const site = step >= 0 && step < order.length ? order[step] : null;
  const letter = (anonId: string) => LETTERS[order.findIndex((s) => s.anonId === anonId)] ?? "?";
  const complete = (anonId: string) => ITEMS.every((item) => scores[anonId]?.[item.key]);
  const allComplete = order.length > 0 && order.every((s) => complete(s.anonId));

  async function submit() {
    setStatus("sending");
    setError("");
    const response = await fetch("/api/ratings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ brief: briefId, rater: { role, initials: initials || undefined }, preferred: preferred || undefined,
        sites: order.map((s) => ({ anonId: s.anonId, scores: scores[s.anonId], comment: comments[s.anonId] || undefined })) }),
    }).catch(() => null);
    if (response?.ok) { setStatus("done"); return; }
    const body = await response?.json().catch(() => null);
    setError(body?.error ?? "Your ratings could not be saved. Check your connection and try again.");
    setStatus("error");
  }

  if (status === "done") {
    return (
      <main className="mx-auto grid max-w-2xl gap-4 px-4 py-16">
        <h1 className="text-3xl font-semibold tracking-tight">Thank you</h1>
        <p className="text-muted-foreground">Your ratings were saved. They are combined with other raters&apos; scores; individual submissions are not shown.</p>
        <Link href="/" className="w-fit rounded-md border px-4 py-2 text-sm hover:bg-muted">See the results</Link>
      </main>
    );
  }

  return (
    <>
    <SiteHeader current="rate" />
    <main className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6">
      <header className="grid gap-3">
                <h1 className="wb-display text-4xl font-extrabold tracking-tight text-balance">Rate {siteCount} clinic websites</h1>
        <p className="max-w-3xl text-muted-foreground">
          Each website was built by a different AI tool from the same brief. The tools are hidden and the order is random. Browse each site, then answer two short published questionnaires about it: VisAWI-S on visual appeal and UEQ-S on the experience. It takes about 5 minutes per site.
        </p>
      </header>

      {step === -1 && (
        <section className="grid max-w-2xl gap-5 rounded-xl border bg-card p-6">
          <details className="text-sm">
            <summary className="cursor-pointer font-medium">The brief every tool received</summary>
            <p className="mt-2 leading-relaxed text-muted-foreground">{brief?.prompt}</p>
          </details>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Which best describes you?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {ROLES.map((r) => (
                <label key={r.value} className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${role === r.value ? "border-foreground" : ""}`}>
                  <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} />
                  {r.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="grid gap-1 text-sm" htmlFor="initials">
            <span className="font-medium">Initials (optional)</span>
            <input id="initials" value={initials} maxLength={8} onChange={(e) => setInitials(e.target.value)} className="w-32 rounded-md border bg-background px-3 py-1.5" />
          </label>
          <button disabled={!role || siteCount === 0} onClick={start} className="w-fit rounded-md bg-[var(--wb-ink)] px-5 py-2.5 text-sm font-semibold text-white rounded-full disabled:opacity-40">Start rating</button>
        </section>
      )}

      {site && (
        <section className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="grid min-w-0 content-start gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">Website {letter(site.anonId)} <span className="text-sm font-normal text-muted-foreground">({step + 1} of {order.length})</span></h2>
              <div className="flex flex-wrap gap-2">
                <div role="radiogroup" aria-label="Device" className="inline-flex rounded-md border p-0.5 text-sm">
                  {(["desktop", "phone"] as const).map((d) => (
                    <button key={d} role="radio" aria-checked={device === d} onClick={() => setDevice(d)} className={`rounded px-3 py-1 capitalize ${device === d ? "bg-foreground text-background" : "text-muted-foreground"}`}>{d}</button>
                  ))}
                </div>
                <select aria-label="Page" value={page} onChange={(e) => setPage(e.target.value)} className="rounded-md border bg-background px-2 py-1 text-sm">
                  {site.pages.map((p) => <option key={p} value={p}>{p.replace(".html", "")}</option>)}
                </select>
                <a href={`/sites/${site.anonId}/${page}`} target="_blank" rel="noopener" className="rounded-md border px-3 py-1 text-sm hover:bg-muted">Open full screen</a>
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border bg-muted/40">
              <iframe key={`${site.anonId}-${page}`} title={`Website ${letter(site.anonId)}`} src={`/sites/${site.anonId}/${page}`}
                className="mx-auto block h-[70vh] w-full bg-white" style={{ maxWidth: device === "phone" ? 390 : "100%" }} />
            </div>
          </div>
          <form className="grid content-start gap-4" onSubmit={(e) => { e.preventDefault(); setStep(step < order.length - 1 ? step + 1 : order.length); }}>
            <fieldset className="grid gap-3">
              <legend className="text-sm font-semibold">How much do you agree?</legend>
              {ITEMS.filter((item) => item.instrument === "visawi-s").map((item) => item.instrument === "visawi-s" && (
                <div key={item.key} role="radiogroup" aria-label={item.statement} className="grid gap-1.5">
                  <p className="text-sm">{item.statement}</p>
                  <div className="flex gap-1">
                    {AGREEMENT.map((label, i) => (
                      <label key={label} title={label} className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border text-sm tabular-nums ${scores[site.anonId]?.[item.key] === i + 1 ? "border-foreground bg-foreground text-background" : "hover:bg-muted"}`}>
                        <input type="radio" className="sr-only" name={`${site.anonId}-${item.key}`} value={i + 1} aria-label={label} checked={scores[site.anonId]?.[item.key] === i + 1}
                          onChange={() => setScores((prev) => ({ ...prev, [site.anonId]: { ...prev[site.anonId], [item.key]: i + 1 } }))} />
                        {i + 1}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground">1 is strongly disagree, 4 is neutral, 7 is strongly agree.</p>
            </fieldset>
            <fieldset className="grid gap-3">
              <legend className="text-sm font-semibold">This website is</legend>
              {ITEMS.filter((item) => item.instrument === "ueq-s").map((item) => item.instrument === "ueq-s" && (
                <div key={item.key} role="radiogroup" aria-label={`${item.left} to ${item.right}`} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-sm">
                  <span className="text-right text-muted-foreground">{item.left}</span>
                  <span className="flex gap-1">
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <label key={n} className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border ${scores[site.anonId]?.[item.key] === n ? "border-foreground bg-foreground" : "hover:bg-muted"}`}>
                        <input type="radio" className="sr-only" name={`${site.anonId}-${item.key}`} value={n} aria-label={`${n} of 7, from ${item.left} to ${item.right}`} checked={scores[site.anonId]?.[item.key] === n}
                          onChange={() => setScores((prev) => ({ ...prev, [site.anonId]: { ...prev[site.anonId], [item.key]: n } }))} />
                      </label>
                    ))}
                  </span>
                  <span className="text-muted-foreground">{item.right}</span>
                </div>
              ))}
            </fieldset>
            <label className="grid gap-1 text-sm" htmlFor={`comment-${site.anonId}`}>
              <span className="font-medium">Anything else? (optional)</span>
              <textarea id={`comment-${site.anonId}`} rows={3} maxLength={600} value={comments[site.anonId] ?? ""} onChange={(e) => setComments((prev) => ({ ...prev, [site.anonId]: e.target.value }))} className="rounded-md border bg-background px-3 py-2" />
            </label>
            <div className="flex gap-2">
              {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="rounded-md border px-4 py-2 text-sm">Back</button>}
              <button type="submit" disabled={!complete(site.anonId)} className="rounded-md bg-foreground px-4 py-2 text-sm text-background disabled:opacity-40">{step < order.length - 1 ? "Next website" : "Finish"}</button>
            </div>
          </form>
        </section>
      )}

      {step === order.length && order.length > 0 && (
        <section className="grid max-w-2xl gap-5 rounded-xl border bg-card p-6">
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">If you ran this clinic, which website would you choose?</legend>
            {order.map((s) => (
              <label key={s.anonId} className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${preferred === s.anonId ? "border-foreground" : ""}`}>
                <input type="radio" name="preferred" checked={preferred === s.anonId} onChange={() => setPreferred(s.anonId)} />
                Website {letter(s.anonId)}
              </label>
            ))}
          </fieldset>
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button onClick={() => setStep(order.length - 1)} className="rounded-md border px-4 py-2 text-sm">Back</button>
            <button disabled={!allComplete || !preferred || status === "sending"} onClick={submit} className="rounded-md bg-foreground px-4 py-2 text-sm text-background disabled:opacity-40">
              {status === "sending" ? "Saving…" : "Submit ratings"}
            </button>
          </div>
        </section>
      )}
    </main>
    </>
  );
}
