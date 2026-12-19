"use client";
import Link from "next/link";
import { istTime } from "@/lib/api";

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-sand bg-white/70 backdrop-blur sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link href="/" className="font-display text-xl font-bold text-emberdark">🔥 Sardi Saathi</Link>
          <nav className="flex gap-4 text-sm font-semibold">
            <Link href="/dashboard/" className="hover:text-ember">Dashboard</Link>
            <Link href="/add/" className="hover:text-ember">Add parent</Link>
          </nav>
        </div>
      </header>
      <main className="max-w-3xl mx-auto w-full px-4 py-6 flex-1">{children}</main>
      <footer className="border-t border-sand text-xs text-ink/70 px-4 py-5 text-center">
        Sardi Saathi shares <b>suggested actions</b> from weather and air-quality data. It is not medical advice and not a medical device.
        <br /><b>In an emergency call 112.</b>
      </footer>
    </div>
  );
}

export function ConfidenceBadge({ level }: { level: string }) {
  const c = level === "high" ? "bg-ok" : level === "medium" ? "bg-warn" : "bg-bad";
  return <span className={`${c} text-white text-xs font-bold px-2.5 py-1 rounded-full uppercase tracking-wide`}>{level} confidence</span>;
}

export function SimBadge() {
  return <span className="bg-yellow-200 text-yellow-900 border border-yellow-500 text-xs font-bold px-2.5 py-1 rounded-full">SIMULATED</span>;
}

export function PathBadge({ path, reason }: { path?: string; reason?: string | null }) {
  if (!path) return null;
  return path === "agent"
    ? <span title="Decided by the Strands agent on Amazon Bedrock" className="bg-frost text-white text-xs font-bold px-2.5 py-1 rounded-full">🤖 AI agent</span>
    : <span title={reason ?? ""} className="bg-slate-500 text-white text-xs font-bold px-2.5 py-1 rounded-full">⚙️ Rule-based fallback</span>;
}

export const bandColor = (band?: string) =>
  band === "SEVERE" ? "bg-bad text-white" : band === "HIGH" ? "bg-ember text-white" : band === "MODERATE" ? "bg-warn text-white" : "bg-ok text-white";

export function ScoreRing({ score, band }: { score: number; band: string }) {
  return (
    <div className={`${bandColor(band)} rounded-2xl px-4 py-3 text-center min-w-[88px]`}>
      <div className="text-3xl font-bold leading-none">{score}</div>
      <div className="text-[11px] font-semibold tracking-wider mt-1">{band}</div>
    </div>
  );
}

export function DecisionPill({ decision }: { decision: string }) {
  const m: Record<string, string> = {
    SILENT: "bg-mist text-frost border-frost/30", NUDGE: "bg-amber-100 text-amber-900 border-amber-400",
    ESCALATE: "bg-red-100 text-bad border-bad/50" };
  const icon: Record<string, string> = { SILENT: "🤫", NUDGE: "🔔", ESCALATE: "🚨" };
  return <span className={`${m[decision]} border-2 font-bold px-3 py-1 rounded-full text-sm`}>{icon[decision]} {decision}</span>;
}

export function Loading({ text = "Loading…" }: { text?: string }) {
  return <div className="flex items-center gap-3 text-ink/70 py-8 justify-center"><span className="animate-spin h-5 w-5 rounded-full border-2 border-ember border-t-transparent" />{text}</div>;
}

export function ErrorBox({ msg, retry }: { msg: string; retry?: () => void }) {
  return (
    <div className="card border-bad/40 bg-red-50">
      <p className="font-semibold text-bad">Something went wrong</p>
      <p className="text-sm mt-1">{msg}</p>
      {retry && <button className="btn btn-ghost mt-3" onClick={retry}>Try again</button>}
    </div>
  );
}

export function Updated({ iso, simulated }: { iso?: string | null; simulated?: boolean }) {
  return <span className="text-sm text-ink/70">Data last updated: <b>{istTime(iso)}</b>{simulated ? " (SIMULATED)" : ""}</span>;
}
