"use client";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, CONDITION_LABEL, HEATING_LABEL, istTime } from "@/lib/api";
import { ConfidenceBadge, DECISION_STYLE, DecisionPill, ErrorBox, Loading, PathBadge, ScoreRing, SimBadge, StatTile, Updated } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { AlertTimeline } from "@/components/Timeline";

const SIMS = [
  { kind: "quiet", icon: "moon", title: "Quiet night", help: "Mild and clear. Watch the agent stay SILENT, and say why.", tone: "bg-frost/10 text-frost" },
  { kind: "cold_wave", icon: "thermo", title: "Cold wave tonight", help: "3°C, AQI ~358, dense fog. Real alert, live escalation (1-min timeout).", tone: "bg-bad/10 text-bad" },
  { kind: "moderate", icon: "bell", title: "Moderate night", help: "Run it twice: the first nudges, the second is suppressed.", tone: "bg-warn/10 text-warn" },
];

function Detail() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const [view, setView] = useState<any>(null);
  const [err, setErr] = useState("");
  const [running, setRunning] = useState<string | null>(null);
  const [selAlert, setSelAlert] = useState<string | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try { const v = await api(`/parents/${id}`); if (alive.current) { setView(v); setErr(""); } } catch (e: any) { setErr(e.message); }
  }, [id]);
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; }; }, [load]);

  async function run(path: string, body: unknown, label: string) {
    setRunning(label); setErr("");
    try {
      const { runId } = await api(path, { method: "POST", body });
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const r = await api(`/runs/${runId}`);
        if (r.status === "done") { await load(); if (r.alert_id) setSelAlert(r.alert_id); else setSelAlert(null); break; }
        if (r.status === "error") throw new Error(r.error ?? "run failed");
        if (i === 59) throw new Error("Timed out waiting for the agent");
      }
    } catch (e: any) { setErr(e.message); }
    setRunning(null);
  }

  async function remove() {
    if (!confirm("Remove this parent?")) return;
    await api(`/parents/${id}`, { method: "DELETE" }); router.push("/dashboard/");
  }

  if (err && !view) return <ErrorBox msg={err} retry={load} />;
  if (!view) return <Loading />;
  const { parent: p, latest_decision: d, decisions, alerts, latest_snapshot: snap } = view;
  const shownAlert = selAlert ?? (d && d.decision !== "SILENT" ? alerts[0]?.id : null) ?? null;

  const ds = d ? DECISION_STYLE[d.decision] : null;
  return (
    <div className="space-y-6">
      <Link href="/dashboard/" className="inline-flex items-center gap-1 text-sm font-semibold text-frost hover:underline"><Icon name="arrow" className="w-4 h-4 rotate-180" />All parents</Link>

      {/* profile */}
      <section className="rounded-2xl bg-gradient-to-br from-night to-dusk text-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold">{p.name}, {p.age}</h1>
            <p className="text-white/75 inline-flex items-center gap-1 mt-0.5"><Icon name="pin" className="w-4 h-4" />{p.city}{p.state ? `, ${p.state}` : ""}</p>
          </div>
          <span className="text-xs font-bold tracking-wide bg-white/10 rounded-full px-3 py-1">PRIMARY: {p.primary?.name?.toUpperCase()}</span>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          {p.conditions.map((c: string) => <span key={c} className="bg-white/15 text-sm font-semibold px-3 py-1 rounded-full">{CONDITION_LABEL[c]}</span>)}
          <span className="bg-glow/90 text-night text-sm font-semibold px-3 py-1 rounded-full inline-flex items-center gap-1"><Icon name="flame" className="w-4 h-4" />{HEATING_LABEL[p.heating]}</span>
          <span className="bg-white/15 text-sm font-semibold px-3 py-1 rounded-full">{p.ventilated ? "Ventilated room" : "Closed room"}</span>
        </div>
        {p.story && <p className="mt-3 text-sm italic text-white/75">{p.story}</p>}
      </section>

      {/* run */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3 flex-wrap">
          <div><p className="eyebrow text-ember">Step 1</p><h2 className="section-title">Check tonight</h2></div>
          <button className="btn btn-ghost !min-h-[44px]" disabled={!!running} onClick={() => run(`/parents/${id}/check`, {}, "real")}>
            <Icon name="radar" className="w-5 h-5" />Check with live Open-Meteo data</button>
        </div>
        <div className="rounded-2xl border border-yellow-400/60 bg-yellow-50 p-3 sm:p-4">
          <p className="text-sm font-bold text-yellow-900 flex items-center gap-2 mb-3"><span className="bg-yellow-300 rounded px-1.5 py-0.5 text-[11px]">DEMO MODE</span>Data is SIMULATED. The scorer, agent, emails and escalation are real.</p>
          <div className="grid sm:grid-cols-3 gap-3">
            {SIMS.map((x) => (
              <button key={x.kind} disabled={!!running} onClick={() => run(`/parents/${id}/simulate`, { kind: x.kind }, x.kind)}
                className="text-left bg-white rounded-xl border border-sand p-4 hover:border-ember hover:shadow-md transition disabled:opacity-50 min-h-[120px]">
                <span className={`grid place-items-center w-10 h-10 rounded-lg ${x.tone}`}><Icon name={x.icon} className="w-5 h-5" /></span>
                <span className="block font-bold mt-2">{x.title}</span>
                <span className="block text-[13px] text-ink/65 leading-snug mt-0.5">{x.help}</span>
              </button>
            ))}
          </div>
        </div>
        {running && <div className="rounded-xl bg-white border border-sand"><Loading text="The agent is reading the forecast, scoring risk and deciding…" /></div>}
        {err && <p className="text-bad text-sm font-semibold">{err}</p>}
      </section>

      {/* decision */}
      <section className="space-y-3">
        <div><p className="eyebrow text-ember">Step 2</p><h2 className="section-title">The agent&apos;s decision</h2></div>
        {!d ? (
          <div className="card text-center py-10"><span className="grid place-items-center w-14 h-14 rounded-2xl bg-frost/10 text-frost mx-auto"><Icon name="moon" className="w-7 h-7" /></span>
            <p className="mt-3 font-semibold">No check has run yet</p><p className="text-ink/65 text-sm">Pick a night above, or check live data.</p></div>
        ) : (
          <div className="card !p-0 overflow-hidden">
            <div className={`bg-gradient-to-r ${ds!.band} text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2`}>
              <span className="flex items-center gap-2 text-lg font-bold"><Icon name={ds!.icon} className="w-6 h-6" />{d.decision} <span className="font-normal opacity-90">· {ds!.blurb}</span></span>
              <span className="flex items-center gap-2">{d.simulated && <SimBadge />}<PathBadge path={d.path} reason={d.fallback_reason} /></span>
            </div>
            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex items-center gap-4 flex-wrap">
                <ScoreRing score={d.score} band={d.band} size="lg" />
                <div className="space-y-2">
                  <ConfidenceBadge level={d.confidence} />
                  <div><Updated iso={d.data_updated_at} simulated={d.simulated} /></div>
                </div>
              </div>

              {d.decision === "SILENT" ? (
                <div className="rounded-xl bg-mist border border-frost/20 p-4">
                  <p className="font-bold text-frost flex items-center gap-2"><Icon name="moon" className="w-5 h-5" />No alert sent. Staying quiet is the right call.</p>
                  <p className="mt-1.5 text-[15px]">{d.reasoning}</p>
                </div>
              ) : (
                <>
                  <div>
                    <p className="text-xl leading-snug font-display">{d.message}</p>
                    {d.message_hi && <p className="text-lg mt-2 text-ink/80">{d.message_hi}</p>}
                  </div>
                  {d.actions?.length > 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-4">
                      <p className="font-bold text-sm uppercase tracking-wide text-amber-900 mb-2">Suggested actions</p>
                      <ul className="space-y-2">{d.actions.map((a: string) => (
                        <li key={a} className="flex gap-2.5 text-[15px]"><Icon name="check" className="w-5 h-5 text-ok shrink-0 mt-0.5" />{a}</li>))}</ul>
                    </div>
                  )}
                  <p className="text-xs text-ink/60">Suggested actions only, not medical advice. In an emergency call 112.</p>
                  <details className="text-sm rounded-lg border border-sand px-3 py-2"><summary className="cursor-pointer font-semibold">Why the agent chose {d.decision}</summary>
                    <p className="mt-2">{d.reasoning}</p>
                    {d.fallback_reason && <p className="mt-1 text-bad">Fallback used: {d.fallback_reason}</p>}
                    <p className="mt-1 text-ink/60">Tools called: {(d.tool_calls ?? []).join(" → ") || "none (rule-based)"}</p></details>
                </>
              )}

              {d.snapshot && (
                <div>
                  <h3 className="font-bold mb-2">Tonight&apos;s conditions</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <StatTile icon="thermo" label="Low tonight" value={`${Math.round(d.snapshot.min_temp_c)}°C`} sub={`feels ${Math.round(d.snapshot.min_apparent_c)}°C`} />
                    <StatTile icon="cloud" label="Indian AQI" value={`${d.snapshot.aqi}`} sub={d.snapshot.aqi_category} />
                    <StatTile icon="eye" label="Visibility" value={`${Math.round(d.snapshot.min_visibility_m)} m`} sub={d.snapshot.min_visibility_m < 1000 ? "fog" : "clear"} />
                    <StatTile icon="wind" label="Wind" value={`${Math.round(d.snapshot.max_wind_kmh)} km/h`} />
                  </div>
                </div>
              )}

              <div>
                <h3 className="font-bold mb-2">Why this score <span className="font-normal text-sm text-ink/55">· top factors</span></h3>
                <ul className="space-y-3">
                  {d.factors.map((f: any) => (
                    <li key={f.key}>
                      <div className="flex justify-between gap-3 text-sm">
                        <span><b>{f.label}</b> <span className="text-ink/70">{f.detail}{f.notes?.length ? ` · ${f.notes.join(", ")}` : ""}</span></span>
                        <b className="text-ember shrink-0">+{Math.round(f.points)}</b></div>
                      <div className="h-2.5 rounded-full bg-sand mt-1 overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-glow to-ember" style={{ width: `${Math.min(100, f.points * 2.2)}%` }} /></div>
                    </li>))}
                  {d.factors.length === 0 && <li className="text-sm text-ink/70">No risk factors above threshold tonight.</li>}
                </ul>
                {d.confidence_reasons?.length > 0 && <p className="text-sm mt-3 text-warn font-semibold">Confidence notes: {d.confidence_reasons.join("; ")}</p>}
              </div>
            </div>
          </div>
        )}
      </section>

      {shownAlert && (
        <section className="space-y-3">
          <div><p className="eyebrow text-ember">Step 3</p><h2 className="section-title">Escalation</h2></div>
          <div className="card"><AlertTimeline alertId={shownAlert} key={shownAlert} /></div>
        </section>
      )}

      {decisions.length > 1 && (
        <section className="card">
          <h2 className="font-bold text-lg mb-1">Decision history</h2>
          <ul className="divide-y divide-sand">
            {decisions.map((x: any) => (
              <li key={x.id} className="py-3 grid gap-1">
                <div className="flex flex-wrap items-center gap-2 text-sm"><DecisionPill decision={x.decision} /><span className="font-semibold">score {x.score}</span>{x.simulated && <SimBadge />}
                  <span className="text-ink/55 ml-auto">{istTime(x.created_at)}</span></div>
                <p className="text-sm text-ink/80">{x.reasoning}</p>
              </li>))}
          </ul>
        </section>
      )}
      <button onClick={remove} className="text-sm text-bad underline">Remove this parent</button>
    </div>
  );
}
export default function ParentPage() { return <Suspense fallback={<Loading />}><Detail /></Suspense>; }
