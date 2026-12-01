import Link from "next/link";

/** Shared top bar for every page; the current page is marked for assistive technology. */
export function SiteHeader({ current }: { current?: "results" | "coverage" | "rate" }) {
  const link = (href: string, label: string, page: string, hash = false) =>
    hash ? <a href={href} className="wb-navlink">{label}</a>
      : <Link href={href} className="wb-navlink" aria-current={current === page ? "page" : undefined}>{label}</Link>;
  return (
    <header className="border-b border-[var(--wb-line)] bg-white">
      <nav aria-label="Main" className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="wb-display flex items-center gap-2 text-lg font-bold tracking-tight" aria-current={current === "results" ? "page" : undefined}>
          <svg aria-hidden viewBox="0 0 24 24" className="size-6"><rect x="2" y="3" width="8" height="8" rx="1.5" fill="var(--wb-ultra)" /><rect x="14" y="3" width="8" height="8" rx="1.5" fill="var(--wb-ultra)" /><rect x="2" y="13" width="8" height="8" rx="1.5" fill="var(--wb-ultra)" /><rect x="14.75" y="13.75" width="6.5" height="6.5" rx="1" fill="none" stroke="var(--wb-fail)" strokeWidth="1.5" /></svg>
          webgen-bench
        </Link>
        <div className="flex items-center gap-1 text-sm">
          {current === "results" && link("#failures", "Why sites fail", "", true)}
          {current === "results" && link("#design", "Design", "", true)}
          {current !== "results" && link("/", "Results", "results")}
          {link("/coverage", "What we check", "coverage")}
          {current !== "rate" && <Link href="/rate" className="wb-button ml-1">Rate the sites</Link>}
        </div>
      </nav>
    </header>
  );
}
