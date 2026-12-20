"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { istTime } from "@/lib/api";
import { Icon } from "@/components/Icon";

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? "/";
  const home = path === "/";
  const link = (href: string, label: string) => {
    const on = path.startsWith(href);
    return <Link href={href} className={`px-3 py-2 rounded-lg text-sm font-semibold transition ${on ? "bg-ember/10 text-emberdark" : "hover:bg-sand/70"}`}>{label}</Link>;
  };
  return (
    <div className="min-h-screen flex flex-col">
      <header className={`sticky top-0 z-20 border-b backdrop-blur ${home ? "bg-night/85 border-white/10 text-white" : "bg-cream/90 border-sand"}`}>
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-display text-lg font-bold">
            <span className="grid place-items-center w-8 h-8 rounded-lg bg-gradient-to-br from-glow to-ember text-white"><Icon name="flame" className="w-5 h-5" /></span>
            <span className={home ? "text-white" : "text-emberdark"}>Sardi Saathi</span>
          </Link>
          <nav className={`flex items-center gap-1 ${home ? "[&_a]:text-white/90 [&_a:hover]:bg-white/10" : ""}`}>
            {link("/dashboard/", "Dashboard")}{link("/add/", "Add parent")}
          </nav>
        </div>
      </header>
      <main className={home ? "flex-1" : "max-w-3xl mx-auto w-full px-4 py-6 flex-1"}>{children}</main>
      <footer className="border-t border-sand bg-white/60 text-xs text-ink/70 px-4 py-6 text-center leading-relaxed">
        Sardi Saathi shares <b>suggested actions</b> from weather and air-quality data. It is not medical advice and not a medical device.
        <br /><span className="inline-flex items-center gap-1 font-bold text-bad mt-1"><Icon name="phone" className="w-3.5 h-3.5" /> In an emergency call 112</span>
      </footer>
    </div>
  );
}

export function ConfidenceBadge({ level }: { level: string }) {
  const c = level === "high" ? "bg-ok/10 text-ok border-ok/30" : level === "medium" ? "bg-warn/10 text-warn border-warn/30" : "bg-bad/10 text-bad border-bad/30";
  return <span className={`${c} border inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full uppercase tracking-wide`}><Icon name="shield" className="w-3.5 h-3.5" />{level} confidence</span>;
}

export function SimBadge() {
  return <span className="bg-yellow-100 text-yellow-900 border border-yellow-400 text-xs font-bold px-2.5 py-1 rounded-full tracking-wide">SIMULATED</span>;
}

export function PathBadge({ path, reason }: { path?: string; reason?: string | null }) {
  if (!path) return null;
  return path === "agent"
    ? <span title="Decided by the Strands agent on Amazon Bedrock" className="bg-frost/10 text-frost border border-frost/30 inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full"><Icon name="brain" className="w-3.5 h-3.5" />AI agent</span>
    : <span title={reason ?? ""} className="bg-slate-100 text-slate-700 border border-slate-300 inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full"><Icon name="sparkle" className="w-3.5 h-3.5" />Rule-based fallback</span>;
}

export const bandColor = (band?: string) =>
  band === "SEVERE" ? "bg-bad text-white" : band === "HIGH" ? "bg-ember text-white" : band === "MODERATE" ? "bg-warn text-white" : "bg-ok text-white";

export function ScoreRing({ score, band, size = "md" }: { score: number; band: string; size?: "md" | "lg" }) {
  const r = 34, c = 2 * Math.PI * r;
  const col = band === "SEVERE" ? "#b83232" : band === "HIGH" ? "#b4491f" : band === "MODERATE" ? "#b7791f" : "#1f7a4d";
  const dim = size === "lg" ? "w-28 h-28" : "w-20 h-20";
  return (
    <div className={`relative ${dim} shrink-0`} role="img" aria-label={`Risk score ${score} of 100, ${band}`}>
      <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="#f3e6d3" strokeWidth="8" />
        <circle cx="40" cy="40" r={r} fill="none" stroke={col} strokeWidth="8" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, score) / 100)} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div><div className={`${size === "lg" ? "text-3xl" : "text-2xl"} font-bold leading-none`} style={{ color: col }}>{score}</div>
          <div className={`${size === "lg" ? "text-[10px] tracking-widest" : "text-[8px] tracking-wide"} font-bold mt-0.5 text-ink/60`}>{band}</div></div>
      </div>
    </div>
  );
}

export const DECISION_STYLE: Record<string, { label: string; icon: string; chip: string; band: string; blurb: string }> = {
  SILENT: { label: "Silent", icon: "moon", chip: "bg-mist text-frost border-frost/30", band: "from-dusk to-frost", blurb: "No alert sent" },
  NUDGE: { label: "Nudge", icon: "bell", chip: "bg-amber-100 text-amber-900 border-amber-400", band: "from-warn to-glow", blurb: "A gentle heads-up" },
  ESCALATE: { label: "Escalate", icon: "alert", chip: "bg-red-100 text-bad border-bad/40", band: "from-bad to-ember", blurb: "Needs action now" },
};

export function DecisionPill({ decision }: { decision: string }) {
  const s = DECISION_STYLE[decision] ?? DECISION_STYLE.SILENT;
  return <span className={`${s.chip} border inline-flex items-center gap-1.5 font-bold px-3 py-1 rounded-full text-sm`}><Icon name={s.icon} className="w-4 h-4" />{decision}</span>;
}

export function Loading({ text = "Loading…" }: { text?: string }) {
  return <div className="flex items-center gap-3 text-ink/70 py-8 justify-center"><span className="animate-spin h-5 w-5 rounded-full border-2 border-ember border-t-transparent" />{text}</div>;
}

export function ErrorBox({ msg, retry }: { msg: string; retry?: () => void }) {
  return (
    <div className="card border-bad/40 bg-red-50">
      <p className="font-semibold text-bad flex items-center gap-2"><Icon name="alert" className="w-5 h-5" />Something went wrong</p>
      <p className="text-sm mt-1">{msg}</p>
      {retry && <button className="btn btn-ghost mt-3" onClick={retry}>Try again</button>}
    </div>
  );
}

export function Updated({ iso, simulated }: { iso?: string | null; simulated?: boolean }) {
  return <span className="inline-flex items-center gap-1.5 text-sm text-ink/70"><Icon name="clock" className="w-4 h-4" />Data last updated <b className="text-ink">{istTime(iso)}</b>{simulated ? " · SIMULATED" : ""}</span>;
}

export function StatTile({ icon, label, value, sub }: { icon: string; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-sand bg-cream/60 p-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-ink/60"><Icon name={icon} className="w-4 h-4 text-frost" />{label}</div>
      <div className="text-xl font-bold mt-1 leading-tight">{value}</div>
      {sub && <div className="text-xs text-ink/60">{sub}</div>}
    </div>
  );
}
