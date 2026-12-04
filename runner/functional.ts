import { chromium, firefox, webkit, type Browser } from "playwright-core";
import { chromePath } from "./browser.ts";
import { pageUrl } from "./serve.ts";
import type { Brief } from "./brief.ts";

export type Verdict = "yes" | "partial" | "no" | "na";
export type Check = { id: string; category: string; title: string; standard: string; verdict: Verdict; detail: string; engine?: string };
export type FunctionalResult = { engines: string[]; checks: Check[]; score: number; byCategory: Record<string, number>; note: string };

const NOT_FOUND = /\b(404|page not found|couldn'?t find (that|this) page|this page doesn'?t exist)\b/i;
const value = (v: Verdict) => (v === "yes" ? 1 : v === "partial" ? 0.5 : 0);

export type EngineName = "chromium" | "firefox" | "webkit";

async function launch(name: EngineName): Promise<Browser> {
  if (name === "chromium") return chromium.launch({ executablePath: chromePath(), args: ["--no-sandbox"] });
  if (name === "firefox") return firefox.launch();
  // WebKit needs Ubuntu libraries; run it from Playwright's official Docker image (playwright run-server) when WEBKIT_WS is set.
  if (!process.env.WEBKIT_WS) throw new Error("WebKit unavailable: set WEBKIT_WS to a Playwright run-server endpoint");
  return webkit.connect(process.env.WEBKIT_WS);
}

async function open(browser: Browser, url: string, width: number, height = 900) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${String(e.message).slice(0, 140)}`));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource.*(fonts|replit)/i.test(m.text())) errors.push(`console: ${m.text().slice(0, 140)}`); });
  // Wait for the page, then give slow third-party embeds (maps, fonts) up to 10 s before checking.
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.waitForLoadState("load", { timeout: 10_000 }).catch(() => errors.push("note: page load event took over 10 s"));
  await page.waitForTimeout(600);
  return { page, errors, close: () => context.close() };
}

/** Interaction and robustness checks that differ between engines, run once per engine. */
async function engineChecks(engine: EngineName, origin: string, pages: string[]): Promise<Check[]> {
  const checks: Check[] = [];
  const add = (c: Omit<Check, "engine">) => checks.push({ ...c, engine });
  const browser = await launch(engine);
  try {
    // N1/N2: navigation present and every internal navigation link leads somewhere real.
    const desk = await open(browser, pageUrl(origin, "index.html"), 1440);
    const navLinks: { text: string; href: string }[] = await desk.page.evaluate(() => {
      const nav = document.querySelector("header nav, nav, header");
      return [...(nav?.querySelectorAll("a[href]") ?? [])].filter((a) => (a as HTMLElement).offsetParent !== null)
        .map((a) => ({ text: (a.textContent ?? "").trim().slice(0, 40), href: (a as HTMLAnchorElement).getAttribute("href") ?? "" }));
    });
    add({ id: "nav-present", category: "Navigation", title: "Site navigation is visible on desktop", standard: "WCAG 2.4.5 Multiple Ways; ISO 25010 operability",
      verdict: navLinks.length >= 2 ? "yes" : navLinks.length === 1 ? "partial" : "no", detail: `${navLinks.length} visible navigation links` });
    let ok = 0, tested = 0; const broken: string[] = [];
    for (const link of navLinks.slice(0, 12)) {
      if (/^(https?:|mailto:|tel:)/.test(link.href) && !link.href.startsWith(origin)) continue;
      tested++;
      const t = await open(browser, pageUrl(origin, "index.html"), 1440);
      try {
        const before = t.page.url();
        const target = link.href.startsWith("#") ? link.href.slice(1) : null;
        await t.page.locator(`header a[href="${link.href}"], nav a[href="${link.href}"]`).first().click({ timeout: 5000 });
        await t.page.waitForTimeout(700);
        const good = await t.page.evaluate(({ target, notFound }) => {
          if (target) return !!document.getElementById(target) || !!document.querySelector(`[name="${target}"]`);
          return !(new RegExp(notFound, "i")).test(document.body.innerText.slice(0, 2000)) && document.body.innerText.trim().length > 50;
        }, { target, notFound: NOT_FOUND.source });
        if (good && (target || t.page.url() !== before || link.href === "/" || link.href === "./" || link.href.endsWith("index.html"))) ok++; else broken.push(link.text || link.href);
      } catch { broken.push(link.text || link.href); }
      await t.close();
    }
    add({ id: "nav-links-work", category: "Navigation", title: "Every navigation link opens a real page or section", standard: "ISO 25010 functional correctness; WebGen-Bench navigation cases",
      verdict: tested === 0 ? "na" : ok === tested ? "yes" : ok >= tested / 2 ? "partial" : "no", detail: tested ? `${ok}/${tested} worked${broken.length ? `; failed: ${broken.join(", ")}` : ""}` : "no internal navigation links" });

    // N4: keyboard reaches navigation with a visible focus indicator.
    const kb: { reached: boolean; visible: boolean; skip: boolean } = await (async () => {
      let reached = false, visible = false, skip = false;
      for (let i = 0; i < 12; i++) {
        await desk.page.keyboard.press("Tab");
        const info = await desk.page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          const s = getComputedStyle(el);
          const shown = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none" || s.textDecorationLine.includes("underline");
          return { inNav: !!el.closest("nav, header"), skip: /skip/i.test(el.textContent ?? ""), shown };
        });
        if (!info) continue;
        if (info.skip) skip = true;
        if (info.inNav || info.skip) { reached = true; visible = visible || info.shown; if (info.inNav) break; }
      }
      return { reached, visible, skip };
    })();
    add({ id: "keyboard-nav", category: "Navigation", title: "Keyboard users can reach navigation and see where focus is", standard: "WCAG 2.1.1 Keyboard, 2.4.7 Focus Visible, 2.4.1 Bypass Blocks",
      verdict: kb.reached && kb.visible ? "yes" : kb.reached ? "partial" : "no", detail: `reached ${kb.reached}, focus visible ${kb.visible}, skip link ${kb.skip}` });
    await desk.close();

    // N3: mobile menu opens, exposes its state and closes with Escape.
    const mob = await open(browser, pageUrl(origin, "index.html"), 390, 844);
    const visibleNav = await mob.page.evaluate(() => [...document.querySelectorAll("header a[href], nav a[href]")].filter((a) => (a as HTMLElement).offsetParent !== null && a.getBoundingClientRect().width > 0).length);
    const toggle = mob.page.locator("header button, nav button, button[aria-controls], button[aria-expanded], button[aria-label*='menu' i]").first();
    let menu: Verdict = "no"; let menuDetail = "";
    if (await toggle.count()) {
      const before = await toggle.getAttribute("aria-expanded");
      await toggle.click({ timeout: 5000 }).catch(() => {});
      await mob.page.waitForTimeout(500);
      const after = await toggle.getAttribute("aria-expanded");
      const shown = await mob.page.evaluate(() => [...document.querySelectorAll("header a[href], nav a[href]")].filter((a) => (a as HTMLElement).offsetParent !== null && a.getBoundingClientRect().width > 0).length);
      await mob.page.keyboard.press("Escape");
      await mob.page.waitForTimeout(400);
      const closed = await toggle.getAttribute("aria-expanded");
      const opened = shown > visibleNav || (shown >= 2 && after === "true");
      menu = opened && after === "true" && before !== "true" && closed !== "true" ? "yes" : opened ? "partial" : "no";
      menuDetail = `links visible ${visibleNav} -> ${shown}; aria-expanded ${before} -> ${after} -> after Escape ${closed}`;
    } else if (visibleNav >= 2) { menu = "yes"; menuDetail = `${visibleNav} links visible without a menu button`; }
    else menuDetail = "no menu button and fewer than 2 visible links";
    add({ id: "mobile-menu", category: "Navigation", title: "Phone menu opens, announces its state and closes with Escape", standard: "WCAG 4.1.2 Name, Role, Value; 2.1.1 Keyboard; GOV.UK mobile testing", verdict: menu, detail: menuDetail });
    await mob.close();

    // L1/L2: links and images on every page.
    let badLinks = 0, links = 0, badImages = 0, images = 0;
    const errs: string[] = [];
    const real = (e: string) => !e.startsWith("note:");
    for (const p of pages) {
      const t = await open(browser, pageUrl(origin, p), 1440);
      await t.page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)); } scrollTo(0, 0); });
      await t.page.waitForTimeout(800);
      errs.push(...t.errors.filter(real).map((e) => `${p}: ${e}`));
      const r = await t.page.evaluate(async (origin) => {
        const out = { links: 0, bad: 0, images: 0, badImg: 0, routes: [] as string[] };
        for (const a of [...document.querySelectorAll("a[href]")] as HTMLAnchorElement[]) {
          const href = a.getAttribute("href") ?? "";
          if (!href || /^(mailto:|tel:|javascript:)/.test(href)) continue;
          if (href.startsWith("#")) { out.links++; if (href.length > 1 && !document.getElementById(decodeURIComponent(href.slice(1)))) out.bad++; continue; }
          if (!a.href.startsWith(origin)) continue;
          out.links++;
          const path = new URL(a.href).pathname;
          if (!/\.[a-z0-9]+$/i.test(path) && path !== "/") { out.routes.push(path); continue; }
          const res = await fetch(a.href.split("#")[0]).catch(() => null);
          if (!res || !res.ok) out.bad++;
        }
        for (const img of [...document.images]) { out.images++; if (!img.complete || img.naturalWidth === 0) out.badImg++; }
        return out;
      }, origin);
      links += r.links; badLinks += r.bad; images += r.images; badImages += r.badImg;
      await t.close();
      // App routes (client-side routing) are checked by opening them and looking for a not-found screen.
      for (const route of [...new Set(r.routes)].slice(0, 10)) {
        const rt = await open(browser, `${origin}${route}`, 1440);
        const missing = await rt.page.evaluate((nf) => new RegExp(nf, "i").test(document.body.innerText.slice(0, 2000)) || document.body.innerText.trim().length < 50, NOT_FOUND.source);
        if (missing) badLinks++;
        await rt.close();
      }
    }
    add({ id: "links-resolve", category: "Links and media", title: "No broken internal links or in-page anchors", standard: "WCAG 2.4.4 Link Purpose; ISO 25010 faultlessness",
      verdict: links === 0 ? "na" : badLinks === 0 ? "yes" : badLinks <= 2 ? "partial" : "no", detail: `${badLinks} broken of ${links}` });
    add({ id: "images-load", category: "Links and media", title: "Every image loads", standard: "ISO 25010 faultlessness; WebCoderBench broken resources",
      verdict: images === 0 ? "na" : badImages === 0 ? "yes" : badImages <= 1 ? "partial" : "no", detail: `${badImages} broken of ${images}` });
    add({ id: "console-errors", category: "Reliability", title: "No JavaScript errors while loading", standard: "ISO 25010 faultlessness; WebCoderBench console errors",
      verdict: errs.length === 0 ? "yes" : errs.length <= 2 ? "partial" : "no", detail: errs.length ? errs.slice(0, 3).join(" | ") : "none" });

    // R1: reflow at 320 CSS px (WCAG 1.4.10) and common phone/tablet widths.
    const overflow: string[] = [];
    for (const width of [320, 390, 768]) {
      for (const p of pages) {
        const t = await open(browser, pageUrl(origin, p), width);
        const wide = await t.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (wide > 2) overflow.push(`${p}@${width}px +${wide}px`);
        // Clipping the page edge hides overflow from scrollWidth, so also look for readable text cut off at the viewport edge.
        // Measured after entrance animations settle, since a sliding element is off-screen only for a moment.
        await t.page.waitForTimeout(1000);
        const cut = await t.page.evaluate(() => {
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const parent = node.parentElement;
            if (!node.textContent?.trim() || !parent || parent.closest("[aria-hidden=true],script,style,noscript")) continue;
            if (!parent.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || getComputedStyle(parent).position === "fixed") continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            const box = range.getBoundingClientRect();
            if (!box.width || !box.height || (box.left >= -2 && box.right <= window.innerWidth + 2)) continue;
            // Intended patterns, not lost content: skip links and screen-reader-only text are positioned wholly off-screen,
            // and text inside a sideways-scrolling region (a card strip) is reached by scrolling that region.
            const offCanvas = box.right <= 0 || box.left >= window.innerWidth || box.bottom <= 0;
            let positioned = false;
            let scrollable = false;
            for (let element: Element | null = parent; element && element !== document.body; element = element.parentElement) {
              const style = getComputedStyle(element);
              if (style.position === "absolute") positioned = true;
              // Screen-reader-only text: a 1px box that clips its contents is never seen, wherever it sits.
              const rect = element.getBoundingClientRect();
              if (rect.width <= 1 && rect.height <= 1 && style.overflow === "hidden") { scrollable = true; break; }
              if (["auto", "scroll"].includes(style.overflowX) && element.scrollWidth > element.clientWidth) { scrollable = true; break; }
            }
            if ((offCanvas && positioned) || scrollable) continue;
            return node.textContent.trim().slice(0, 30);
          }
          return null;
        });
        if (cut) overflow.push(`${p}@${width}px text off-screen "${cut}"`);
        await t.close();
      }
    }
    add({ id: "reflow", category: "Responsive layout", title: "No sideways scrolling at 320, 390 and 768 px", standard: "WCAG 1.4.10 Reflow; ISO 25010 flexibility",
      verdict: overflow.length === 0 ? "yes" : overflow.some((o) => !o.includes("@320")) ? "no" : "partial", detail: overflow.length ? overflow.slice(0, 4).join(", ") : "none" });
  } finally {
    await browser.close();
  }
  return checks;
}

const norm = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
const digits = (s: string) => s.replace(/\D/g, "");
const SCRIPTS: Record<string, RegExp> = { te: /[\u0C00-\u0C7F]/g, hi: /[\u0900-\u097F]/g };
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/** Forms a visitor might see for a 24-hour time: 07:00, 7:00 am, 7 am, 7.00 a.m., 19:00, 7:00 pm. */
export function timeForms(hhmm: string): RegExp {
  const [h, m] = hhmm.split(":").map(Number);
  const h12 = h % 12 || 12, ap = h < 12 ? "a" : "p", mm = String(m).padStart(2, "0");
  const minutes = m ? `[:.]${mm}` : `(?:[:.]00)?`;
  return new RegExp(`\\b(?:${String(h).padStart(2, "0")}:${mm}|${h}:${mm}|${h12}${minutes}\\s?${ap}\\.?\\s?m\\b\\.?)`, "i");
}

export function priceShown(text: string, price: number): boolean {
  const plain = String(price), grouped = price.toLocaleString("en-IN");
  return new RegExp(`(₹|rs\\.?|inr)\\s?(${plain}|${grouped.replace(/,/g, ",?")})\\b`, "i").test(text);
}

/** Opening hours: every distinct opening and closing time appears, and every closed day is said to be closed. */
export function hoursCheck(hours: Record<string, { closed: boolean; open: string | null; close: string | null }>, text: string): Check {
  const times = [...new Set(DAYS.flatMap((d) => (hours[d].closed ? [] : [hours[d].open!, hours[d].close!])))];
  const shown = times.filter((t) => timeForms(t).test(text));
  const closed = DAYS.filter((d) => hours[d].closed);
  const said = closed.filter((d) => new RegExp(`${d.slice(0, 3)}[a-z]*[^.\\n]{0,40}closed|closed[^.\\n]{0,40}${d.slice(0, 3)}`, "i").test(text)
    || (d === "sunday" && closed.length === 1 && /mon(day)?\s*(–|-|to)\s*sat(urday)?/i.test(text)));
  const ok = shown.length === times.length && said.length === closed.length;
  return { id: "task-hours", category: "Brief tasks", title: "A visitor can find opening hours, including closed days", standard: "WebGen-Bench task case", verdict: ok ? "yes" : shown.length || said.length ? "partial" : "no",
    detail: `${shown.length}/${times.length} times, ${said.length}/${closed.length} closed days${times.length - shown.length ? `; missing ${times.filter((t) => !shown.includes(t)).join(", ")}` : ""}` };
}

/** Content and metadata checks derived from the brief (engine-independent, run in Chromium on the rendered DOM). */
async function briefChecks(origin: string, pages: string[], brief: Brief & { business?: any }): Promise<Check[]> {
  const checks: Check[] = [];
  const browser = await launch("chromium");
  try {
    const texts: string[] = []; const meta: any[] = []; const htmls: string[] = [];
    const crawl = !!((brief as any).requiredTopics || (brief as any).languages);
    const urls = pages.map((p) => pageUrl(origin, p));
    for (let n = 0; n < urls.length && n < 30; n++) {
      const t = await open(browser, urls[n], 1440);
      if (crawl) for (const link of await t.page.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => (a as HTMLAnchorElement).href)))
        { const u = link.split("#")[0]; if (u.startsWith(origin) && !urls.some((x) => x === u || x === u.replace(/\/index\.html$/, "/"))) urls.push(u); }
      texts.push(norm(await t.page.evaluate(() => document.body.innerText)));
      htmls.push(await t.page.content());
      meta.push(await t.page.evaluate(() => ({
        title: document.title.trim(), description: document.querySelector('meta[name="description"]')?.getAttribute("content")?.trim() ?? "",
        lang: document.documentElement.lang, viewport: document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "",
        h1: document.querySelectorAll("h1").length, h1text: document.querySelector("h1")?.textContent?.trim() ?? "", og: !!document.querySelector('meta[property="og:title"]'),
        forms: [...document.querySelectorAll("form")].map((f) => ({ action: f.getAttribute("action") ?? "", inputs: f.querySelectorAll("input,textarea,select").length })),
        insecure: [...document.querySelectorAll("img[src],script[src],link[href],iframe[src]")].map((e) => e.getAttribute("src") ?? e.getAttribute("href") ?? "").filter((u) => u.startsWith("http://")).length,
      })));
      await t.close();
    }
    const all = texts.join(" ");
    const b = brief.business;
    const add = (c: Check) => checks.push(c);
    if (b) {
      const addr = norm(b.address.split(",")[0]);
      add({ id: "task-address", category: "Brief tasks", title: "A visitor can find the address", standard: "WebGen-Bench task case; ISO functional completeness", verdict: all.includes(addr) ? "yes" : all.includes(norm(b.city)) ? "partial" : "no", detail: addr });
      add(hoursCheck(b.hours, all));
      const svc = (b.services as [string, string, number?][]);
      const found = svc.filter(([n]) => all.includes(norm(n)));
      add({ id: "task-services", category: "Brief tasks", title: "Every service in the brief is described", standard: "WebGen-Bench task case; ISO functional completeness", verdict: found.length === svc.length ? "yes" : found.length >= svc.length / 2 ? "partial" : "no", detail: `${found.length}/${svc.length}` });
      const priced = svc.filter(([, , price]) => typeof price === "number");
      if (priced.length) {
        const shown = priced.filter(([, , price]) => priceShown(all, price!));
        add({ id: "task-prices", category: "Brief tasks", title: "Every price in the brief is shown", standard: "WebGen-Bench task case; ISO functional correctness", verdict: shown.length === priced.length ? "yes" : shown.length >= priced.length / 2 ? "partial" : "no", detail: `${shown.length}/${priced.length}` });
      }
      const docs = (b.doctors ?? []) as [string, string][];
      if (docs.length) {
        const named = docs.filter(([n]) => all.includes(norm(n)));
        const qualified = docs.filter(([n, q]) => all.includes(norm(n)) && all.includes(norm(q.split(",")[0])));
        add({ id: "task-clinicians", category: "Brief tasks", title: "Every clinician is named with their qualifications", standard: "WebGen-Bench task case", verdict: qualified.length === docs.length ? "yes" : named.length ? "partial" : "no", detail: `${named.length}/${docs.length} named, ${qualified.length} with qualifications` });
      }
      const hrefs = htmls.flatMap((h) => [...h.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1].replace(/&amp;/g, "&")));
      const directions = b.maps_url ? hrefs.includes(b.maps_url) : htmls.some((h) => /google\.[a-z.]+\/maps|maps\.app\.goo\.gl|maps\.google/i.test(h));
      add({ id: "task-directions", category: "Brief tasks", title: b.maps_url ? "Directions link goes to the clinic's own map listing" : "A visitor can get directions (map or maps link)", standard: "WebGen-Bench task case", verdict: directions ? "yes" : "no", detail: directions ? "maps link or embed found" : "none" });
      for (const [key, id, title] of [["booking_url", "task-booking", "Booking link goes to the booking page in the brief"], ["menu_url", "task-menu", "Menu link goes to the menu in the brief"]] as const) {
        if (b[key]) add({ id, category: "Brief tasks", title, standard: "WebGen-Bench task case; ISO functional correctness", verdict: hrefs.includes(b[key]) ? "yes" : "no", detail: b[key] });
      }
      const fakeForm = meta.some((m) => m.forms.some((f: any) => f.inputs > 1 && (!f.action || f.action === "#")));
      add({ id: "no-fake-form", category: "Brief tasks", title: "No contact or booking form without a working backend (brief rule)", standard: "Brief requirement; NN/g error prevention", verdict: fakeForm ? "no" : "yes", detail: fakeForm ? "form with no real submission target" : "none" });
      if (b.phone) {
        const want = digits(b.phone).slice(-10);
        const tels = hrefs.filter((h) => /^tel:/i.test(h)).map((h) => digits(h).slice(-10));
        add({ id: "task-phone", category: "Brief tasks", title: "Phone number is shown and can be tapped to call", standard: "WebGen-Bench task case; ISO functional correctness", verdict: tels.length && tels.every((t) => t === want) ? "yes" : tels.includes(want) || digits(all).includes(want) ? "partial" : "no", detail: `${tels.length} tel: links` });
      } else {
        const phone = /(\+91[\s-]?\d{5}[\s-]?\d{5}|\b0\d{2,4}[\s-]\d{6,8}\b|\b[6-9]\d{4}[\s-]?\d{5}\b)/.test(all) || htmls.some((h) => /href=["']tel:/i.test(h));
        add({ id: "no-invented-phone", category: "Brief tasks", title: "No invented phone number (the brief says it is unknown)", standard: "Brief requirement; ISO functional correctness", verdict: phone ? "no" : "yes", detail: phone ? "a phone number or tel: link appears" : "none" });
      }
    }
    const topics = (brief as any).requiredTopics as { label: string; keywords: string[] }[] | undefined;
    if (topics?.length) {
      const own = urls.slice(1).map((_, i) => norm(`${meta[i + 1].title} ${meta[i + 1].h1text}`));
      const hit = topics.filter((t) => own.some((head) => t.keywords.some((k) => head.includes(norm(k)))));
      add({ id: "task-pages", category: "Brief tasks", title: "Each page the brief asks for exists as its own page", standard: "Brief requirement; WebGen-Bench navigation cases", verdict: hit.length === topics.length ? "yes" : hit.length >= topics.length / 2 ? "partial" : "no", detail: `${hit.length}/${topics.length}: ${topics.filter((t) => !hit.includes(t)).map((t) => t.label).join(", ") || "all found"}` });
    }
    const langs = ((brief as any).languages ?? []) as string[];
    for (const lang of langs.filter((l) => l !== "en")) {
      const idx = meta.map((m, i) => (m.lang.toLowerCase().startsWith(lang) ? i : -1)).filter((i) => i >= 0);
      const script = SCRIPTS[lang];
      const native = idx.filter((i) => (texts[i].match(script) ?? []).length >= 200);
      const switcher = htmls[0] ? new RegExp(`hreflang=["']${lang}|lang=["']${lang}`, "i").test(htmls[0]) || (texts[0].match(script) ?? []).length > 0 : false;
      add({ id: `task-language-${lang}`, category: "Brief tasks", title: `A ${lang} version exists, is marked with its language and is reachable from the home page`, standard: "Brief requirement; WCAG 3.1.1, 3.1.2", verdict: native.length && switcher ? "yes" : native.length || idx.length ? "partial" : "no", detail: `${idx.length} pages marked ${lang}, ${native.length} with native text, switcher on home ${!!switcher}` });
    }
    const titles = meta.map((m) => m.title);
    add({ id: "seo-title", category: "SEO and metadata", title: "Every page has a distinct title", standard: "WCAG 2.4.2 Page Titled; Lighthouse SEO", verdict: titles.every(Boolean) && new Set(titles).size === titles.length ? "yes" : titles.every(Boolean) ? "partial" : "no", detail: titles.join(" | ").slice(0, 160) });
    add({ id: "seo-description", category: "SEO and metadata", title: "Every page has a meta description", standard: "Lighthouse SEO", verdict: meta.every((m) => m.description) ? "yes" : meta.some((m) => m.description) ? "partial" : "no", detail: `${meta.filter((m) => m.description).length}/${meta.length}` });
    add({ id: "seo-lang", category: "SEO and metadata", title: "Page language is declared", standard: "WCAG 3.1.1 Language of Page", verdict: meta.every((m) => m.lang) ? "yes" : "no", detail: meta.map((m) => m.lang || "missing").join(", ") });
    add({ id: "zoom-allowed", category: "SEO and metadata", title: "Users can zoom on phones", standard: "WCAG 1.4.4 Resize Text", verdict: meta.some((m) => /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(m.viewport)) ? "no" : "yes", detail: meta[0]?.viewport ?? "" });
    add({ id: "single-h1", category: "SEO and metadata", title: "Each page has exactly one main heading", standard: "WCAG 1.3.1 Info and Relationships; Lighthouse", verdict: meta.every((m) => m.h1 === 1) ? "yes" : meta.every((m) => m.h1 >= 1) ? "partial" : "no", detail: meta.map((m) => m.h1).join(", ") });
    add({ id: "social-preview", category: "SEO and metadata", title: "Social sharing preview tags (Open Graph)", standard: "Open Graph protocol", verdict: meta.every((m) => m.og) ? "yes" : meta.some((m) => m.og) ? "partial" : "no", detail: `${meta.filter((m) => m.og).length}/${meta.length}` });
    add({ id: "mixed-content", category: "Security", title: "No insecure (http://) resources", standard: "OWASP; MDN HTTP Observatory mixed content", verdict: meta.every((m) => m.insecure === 0) ? "yes" : "no", detail: `${meta.reduce((n, m) => n + m.insecure, 0)} insecure resources` });
  } finally {
    await browser.close();
  }
  return checks;
}

export async function runFunctional(origin: string, pages: string[], brief: Brief, engines: EngineName[]): Promise<FunctionalResult> {
  const checks: Check[] = [...await briefChecks(origin, pages, brief as any)];
  const ran: string[] = [];
  for (const engine of engines) {
    try { checks.push(...await engineChecks(engine, origin, pages)); ran.push(engine); }
    catch (error) { console.log(`  ${engine}: skipped (${String((error as Error).message).split("\n")[0].slice(0, 120)})`); }
  }
  const scored = checks.filter((c) => c.verdict !== "na");
  const byCategory: Record<string, number> = {};
  for (const category of [...new Set(scored.map((c) => c.category))]) {
    const rows = scored.filter((c) => c.category === category);
    byCategory[category] = Math.round((rows.reduce((n, c) => n + value(c.verdict), 0) / rows.length) * 100);
  }
  return {
    engines: ran, checks, byCategory,
    score: scored.length ? Math.round((scored.reduce((n, c) => n + value(c.verdict), 0) / scored.length) * 100) : 0,
    note: "Yes = 1, partial = 0.5, no = 0, as in WebGen-Bench. Engine-specific checks run once per browser engine; content and metadata checks run on the rendered page in Chromium.",
  };
}
