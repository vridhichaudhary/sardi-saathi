"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { istTime } from "@/lib/api";
import { Icon } from "@/components/Icon";

/* ---------- shell: dark sidebar (desktop) / top bar + bottom tabs (mobile) ---------- */
const NAV = [
  { href: "/dashboard/", label: "Dashboard", icon: "home" },
  { href: "/add/", label: "Add parent", icon: "plus" },
];

function Brand({ dark = true }: { dark?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="Sardi Saathi home">
      <span className="grid place-items-center w-8 h-8 rounded-lg bg-accent text-white"><Icon name="flame" className="w-[18px] h-[18px]" /></span>
      <span className={`font-semibold tracking-tight ${dark ? "text-white" : "text-ink"}`}>Sardi Saathi</span>
    </Link>
  );
}

export function Disclaimer() {
  return (
    <p className="text-xs text-muted leading-relaxed">
      Sardi Saathi shares suggested actions based on weather and air-quality data. It is not medical advice and not a medical
      device. <span className="font-medium text-ink">In an emergency call 112.</span>
    </p>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? "/";
  if (path === "/") return <>{children}</>; // landing page has its own top bar

  return (
    <div className="min-h-screen md:pl-60">
      {/* desktop sidebar */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-60 flex-col bg-side text-white/70 px-4 py-5">
        <div className="px-2 pb-6"><Brand /></div>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {NAV.map((n) => {
            const on = path.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                className={`relative flex items-center gap-3 rounded-lg px-3 h-10 text-sm font-medium transition-colors ${on ? "bg-white/[0.08] text-white" : "hover:bg-white/[0.05] hover:text-white"}`}>
                {on && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-accent" />}
                <Icon name={n.icon} className="w-[18px] h-[18px]" />{n.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto px-2 text-[11px] leading-relaxed text-white/45">
          Suggested actions only. Not medical advice.
          <div className="mt-1 text-white/70 font-medium">In an emergency call 112</div>
        </div>
      </aside>

      {/* mobile top bar */}
      <header className="md:hidden sticky top-0 z-20 bg-side px-4 h-14 flex items-center"><Brand /></header>

      <main className="max-w-[1040px] mx-auto px-4 sm:px-8 py-6 sm:py-9 pb-28 md:pb-12">
        {children}
        <div className="mt-12 pt-5 border-t border-line"><Disclaimer /></div>
      </main>

      {/* mobile bottom navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-side border-t border-white/10 grid grid-cols-2" aria-label="Main">
        {NAV.map((n) => {
          const on = path.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-1 h-16 text-[11px] font-medium ${on ? "text-white" : "text-white/55"}`}>
              <Icon name={n.icon} className="w-5 h-5" />{n.label}
              {on && <span className="absolute bottom-0 h-[3px] w-10 rounded-t bg-accent" />}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/* ---------- severity ---------- */
export const sevColor = (band?: string) =>
  band === "SEVERE" ? "#9B2F2F" : band === "HIGH" ? "#B94F2A" : band === "MODERATE" ? "#8A7440" : "#6C7A70";
export const sevLabel = (band?: string) =>
  band ? band.charAt(0) + band.slice(1).toLowerCase() : "";

export function ScoreRing({ score, band, size = 64 }: { score: number; band: string; size?: number }) {
  const r = 28, c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Risk score ${score} out of 100, ${sevLabel(band)}`}>
      <svg viewBox="0 0 64 64" className="w-full h-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" stroke="#E9EAE8" strokeWidth="4" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={sevColor(band)} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, score) / 100)} />
      </svg>
      <div className="absolute inset-0 grid place-items-center font-semibold tabular-nums" style={{ fontSize: size * 0.32 }}>{score}</div>
    </div>
  );
}

export function SeverityText({ band }: { band?: string }) {
  return <span className="inline-flex items-center gap-1.5 text-sm font-medium"><span className="w-2 h-2 rounded-full" style={{ background: sevColor(band) }} />{sevLabel(band)} risk</span>;
}

/* ---------- decisions ---------- */
export const DECISION: Record<string, { label: string; icon: string; tone: string }> = {
  SILENT: { label: "Silent", icon: "moon", tone: "#6C7A70" },
  NUDGE: { label: "Nudge", icon: "bell", tone: "#8A7440" },
  ESCALATE: { label: "Escalate", icon: "alert", tone: "#9B2F2F" },
};

export function DecisionLabel({ decision }: { decision: string }) {
  const d = DECISION[decision] ?? DECISION.SILENT;
  return <span className="inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: d.tone }}><Icon name={d.icon} className="w-4 h-4" />{d.label}</span>;
}

/* ---------- small primitives ---------- */
export function Tag({ children, title }: { children: React.ReactNode; title?: string }) {
  return <span title={title} className="inline-flex items-center rounded-md border border-line bg-soft px-1.5 py-0.5 text-[11px] font-medium text-muted tracking-wide">{children}</span>;
}
export const SimTag = () => <Tag title="Simulated data: the scorer, agent and emails are real">SIMULATED</Tag>;
export const LiveTag = () => <Tag title="Live Open-Meteo data">LIVE DATA</Tag>;

export function PathText({ path, reason }: { path?: string; reason?: string | null }) {
  if (!path) return null;
  return path === "agent"
    ? <span className="text-xs text-muted">Decided by AI agent</span>
    : <span className="text-xs text-muted" title={reason ?? ""}>Decided by rule-based fallback</span>;
}

export function Loading({ text = "Loading…" }: { text?: string }) {
  return <div className="flex items-center gap-3 text-muted text-sm py-10 justify-center"><span className="animate-spin h-4 w-4 rounded-full border-2 border-accent border-t-transparent" />{text}</div>;
}

export function ErrorBox({ msg, retry }: { msg: string; retry?: () => void }) {
  return (
    <div className="panel panel-pad border-sev-severe/30">
      <p className="font-medium flex items-center gap-2" style={{ color: "#9B2F2F" }}><Icon name="alert" className="w-4 h-4" />Something went wrong</p>
      <p className="text-sm text-muted mt-1">{msg}</p>
      {retry && <button className="btn btn-secondary mt-3" onClick={retry}>Try again</button>}
    </div>
  );
}

/** Same two timestamps everywhere: when the check ran, and how old the underlying data is. */
export function Stamps({ checkedAt, dataAt, simulated }: { checkedAt?: string | null; dataAt?: string | null; simulated?: boolean }) {
  return (
    <span className="text-xs text-muted">
      Checked {istTime(checkedAt)}{simulated ? "" : <> · data from {istTime(dataAt)}</>}
    </span>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><div className="dl-label">{label}</div><div className="dl-value mt-0.5">{children}</div></div>;
}
