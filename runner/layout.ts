import type { Page } from "playwright-core";

/**
 * Visible layout defects that pass accessibility and HTML checks but look broken to a visitor:
 * squeezed text columns (1-2 words per line), text overlapping other text, text cut off inside a box,
 * and controls too small to tap. Runs in the page; returns short descriptions, at most a few per kind.
 */
const SOURCE = String.raw`(() => {
    const out = [];
    const seen = new Set();
    const push = (kind, text) => {
      if (seen.has(kind + text) || out.filter((o) => o.startsWith(kind)).length >= 3) return;
      seen.add(kind + text); out.push(kind + ' "' + text.replace(/\s+/g, " ").trim().slice(0, 32) + '"');
    };
    const hiddenish = (el) => !!el.closest("[aria-hidden=true],script,style,noscript,svg,[hidden]") ||
      !el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const srOnly = (el) => {
      for (let e = el; e && e !== document.body; e = e.parentElement) {
        const r = e.getBoundingClientRect(), s = getComputedStyle(e);
        if (r.width <= 2 && r.height <= 2 && s.overflow !== "visible") return true;
        if (s.clip && s.clip !== "auto" && s.position === "absolute") return true;
      }
      return false;
    };
    const inScroller = (el) => {
      for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (["auto", "scroll"].includes(s.overflowX) && e.scrollWidth > e.clientWidth + 2) return true;
        if (/marquee|ticker|track|loop/i.test(e.className?.toString() ?? "")) return true;
      }
      return false;
    };
    const lines = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement, text = node.textContent ?? "";
      if (!el || text.trim().length < 2 || hiddenish(el) || srOnly(el)) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
      for (const r of rects) lines.push({ el, r });
      // Squeezed column: a long run of prose wrapped into many very short lines.
      const words = text.trim().split(/\s+/).length;
      if (words >= 5 && rects.length >= 4 && words / rects.length < 2 && !inScroller(el)) {
        const widest = Math.max(...rects.map((r) => r.width));
        if (widest < Math.min(160, 0.3 * window.innerWidth)) push("squeezed text", text);
      }
    }
    // Text drawn on top of other text (different elements, real overlap, both visible in normal flow).
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i], b = lines[j];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (x <= 4 || y <= 4) continue;
      const small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
      if ((x * y) / small > 0.35) { push("overlapping text", a.el.textContent + " / " + b.el.textContent); }
    }
    // Text cut off by a box that hides overflow (not an intended line clamp, scroller or visually-hidden text).
    for (const el of document.querySelectorAll("body *")) {
      const s = getComputedStyle(el);
      if (!["hidden", "clip"].includes(s.overflowY) || s.webkitLineClamp !== "none" && s.webkitLineClamp !== "" ) continue;
      if (hiddenish(el) || srOnly(el) || !(el.textContent ?? "").trim() || el.clientHeight < 8) continue;
      if (el.scrollHeight <= el.clientHeight + 6 || /marquee|ticker|track|accordion|collapse|faq|details/i.test(el.className?.toString() ?? "")) continue;
      if (el.closest("details:not([open])") || el.getAttribute("aria-expanded") === "false" || el.closest("[aria-expanded=false]")) continue;
      const box = el.getBoundingClientRect();
      const cut = lines.find((l) => el.contains(l.el) && l.r.top < box.bottom && l.r.bottom > box.bottom + 2 && l.r.left < box.right && l.r.right > box.left);
      if (cut) push("clipped text", cut.el.textContent ?? "");
    }
    // On-screen tap targets smaller than 24 px in BOTH directions (WCAG 2.5.8; wide text links usually meet its spacing exception) that are not inline links inside running text (WCAG 2.5.8).
    if (window.innerWidth < 600) for (const el of document.querySelectorAll("a[href],button,[role=button],input:not([type=hidden]),select")) {
      if (hiddenish(el) || srOnly(el)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || r.left < 0 || r.right > window.innerWidth || r.bottom < 0) continue;
      if (r.width >= 24 || r.height >= 24) continue;
      if (el.closest("p,li p,dd,td,figcaption") || getComputedStyle(el).display === "inline" && el.parentElement && (el.parentElement.textContent ?? "").trim().length > (el.textContent ?? "").trim().length + 20) continue;
      push("small tap target", (el.textContent ?? "").trim() || el.getAttribute("aria-label") || el.tagName.toLowerCase());
    }
    return out;
})()`;

export async function layoutDefects(page: Page): Promise<string[]> {
  return page.evaluate(SOURCE) as Promise<string[]>;
}
