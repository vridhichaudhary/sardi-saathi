"use client";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, CONDITION_LABEL, HEATING_LABEL, istTime } from "@/lib/api";
import { ConfidenceBadge, DecisionPill, ErrorBox, Loading, PathBadge, ScoreRing, SimBadge, Updated } from "@/components/ui";
import { AlertTimeline } from "@/components/Timeline";

const SIMS = [
  { kind: "quiet", label: "😴 Quiet night", help: "Mild, clear night. The agent should stay SILENT.", cls: "btn-frost" },
  { kind: "cold_wave", label: "🥶 Simulate cold wave tonight", help: "3°C, AQI ~350, dense fog → real alert + live escalation (1 min ack timeout).", cls: "btn-primary" },
  { kind: "moderate", label: "🌫️ Moderate night (run twice)", help: "First run nudges. Run it again to watch alert-fatigue protection.", cls: "btn-ghost" },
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

  return (
    <div className="space-y-5">
      <Link href="/dashboard/" className="text-sm font-semibold text-frost">← All parents</Link>
      <div>
        <h1 className="text-3xl font-bold text-emberdark">{p.name}, {p.age}</h1>
        <p className="text-ink/70">{p.city}{p.state ? `, ${p.state}` : ""}</p>
        <div className="flex flex-wrap gap-2 mt-2">
          {p.conditions.map((c: string) => <span key={c} className="bg-mist text-frost text-sm font-semibold px-3 py-1 rounded-full">{CONDITION_LABEL[c]}</span>)}
          <span className="bg-sand text-sm font-semibold px-3 py-1 rounded-full">{HEATING_LABEL[p.heating]}</span>
          <span className="bg-sand text-sm font-semibold px-3 py-1 rounded-full">{p.ventilated ? "Ventilated room" : "Closed room"}</span>
        </div>
        {p.story && <p className="mt-2 text-sm italic">{p.story}</p>}
      </div>

      <section className="card space-y-3">
        <h2 className="font-bold text-lg">Check tonight</h2>
        <button className="btn btn-ghost w-full" disabled={!!running} onClick={() => run(`/parents/${id}/check`, {}, "real")}>
          📡 Check now with live Open-Meteo data
        </button>
        <div className="border-t border-sand pt-3">
          <p className="text-sm font-bold text-yellow-800 mb-2">Demo mode · the data below is SIMULATED, but the scorer, agent and emails are real</p>
          <div className="grid sm:grid-cols-3 gap-2">
            {SIMS.map((s) => (
              <button key={s.kind} className={`btn ${s.cls} flex-col !items-start text-left`} disabled={!!running}
                onClick={() => run(`/parents/${id}/simulate`, { kind: s.kind }, s.kind)}>
                <span>{s.label}</span><span className="text-xs font-normal opacity-90">{s.help}</span>
              </button>
            ))}
          </div>
        </div>
        {running && <Loading text="The agent is reading the forecast, scoring risk and deciding…" />}
        {err && <p className="text-bad text-sm font-semibold">{err}</p>}
      </section>

      {!d ? (
        <div className="card text-center py-8"><div className="text-4xl">🌙</div><p className="mt-2">No check has run yet. Try a simulation above, or check live data.</p></div>
      ) : (
        <section className={`card border-2 ${d.decision === "ESCALATE" ? "border-bad/60" : d.decision === "NUDGE" ? "border-amber-400" : "border-frost/30"}`}>
          <div className="flex items-start gap-4">
            <ScoreRing score={d.score} band={d.band} />
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <DecisionPill decision={d.decision} /><ConfidenceBadge level={d.confidence} /><PathBadge path={d.path} reason={d.fallback_reason} />
                {d.simulated && <SimBadge />}
              </div>
              <div className="mt-1"><Updated iso={d.data_updated_at} simulated={d.simulated} /></div>
            </div>
          </div>

          {d.decision === "SILENT" ? (
            <div className="mt-4 rounded-xl bg-mist p-4">
              <p className="font-bold text-frost">🤫 No alert sent. Staying quiet is the right call.</p>
              <p className="mt-1">{d.reasoning}</p>
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              <p className="text-lg leading-snug">{d.message}</p>
              {d.message_hi && <p className="text-lg">{d.message_hi}</p>}
              {d.actions?.length > 0 && (<div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                <p className="font-bold text-sm mb-1">Suggested actions</p>
                <ul className="list-disc ml-5 text-[15px] space-y-1">{d.actions.map((a: string) => <li key={a}>{a}</li>)}</ul></div>)}
              <p className="text-sm text-ink/70">Suggested actions only. This is not medical advice. In an emergency call 112.</p>
              <details className="text-sm"><summary className="cursor-pointer font-semibold">Why the agent chose {d.decision}</summary>
                <p className="mt-1">{d.reasoning}</p>
                {d.fallback_reason && <p className="mt-1 text-bad">Fallback used: {d.fallback_reason}</p>}
                <p className="mt-1 text-ink/60">Tools called: {(d.tool_calls ?? []).join(", ") || "none (rule-based)"}</p></details>
            </div>
          )}

          <div className="mt-5">
            <h3 className="font-bold">Why this score <span className="font-normal text-sm text-ink/60">(top factors)</span></h3>
            <ul className="mt-2 space-y-2">
              {d.factors.map((f: any) => (
                <li key={f.key}>
                  <div className="flex justify-between text-sm"><span><b>{f.label}</b>: {f.detail}{f.notes?.length ? ` · ${f.notes.join(", ")}` : ""}</span><b>+{Math.round(f.points)}</b></div>
                  <div className="h-2 rounded-full bg-sand overflow-hidden"><div className="h-full bg-ember" style={{ width: `${Math.min(100, f.points * 2.2)}%` }} /></div>
                </li>
              ))}
              {d.factors.length === 0 && <li className="text-sm text-ink/70">No risk factors above threshold tonight.</li>}
            </ul>
            {d.confidence_reasons?.length > 0 && <p className="text-sm mt-3 text-warn font-semibold">Confidence notes: {d.confidence_reasons.join("; ")}</p>}
          </div>

          {d.snapshot && (
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              {[["Low tonight", `${Math.round(d.snapshot.min_temp_c)}°C`], ["Feels like", `${Math.round(d.snapshot.min_apparent_c)}°C`],
                ["Indian AQI", `${d.snapshot.aqi} · ${d.snapshot.aqi_category}`], ["Visibility", `${Math.round(d.snapshot.min_visibility_m)} m`]].map(([k, v]) => (
                <div key={k} className="bg-cream rounded-xl border border-sand p-2"><div className="text-xs text-ink/60">{k}</div><div className="font-bold">{v}</div></div>))}
            </div>
          )}
        </section>
      )}

      {shownAlert && <section className="card"><AlertTimeline alertId={shownAlert} key={shownAlert} /></section>}

      {decisions.length > 1 && (
        <section className="card">
          <h2 className="font-bold text-lg mb-2">Recent decisions</h2>
          <ul className="divide-y divide-sand">
            {decisions.map((x: any) => (
              <li key={x.id} className="py-2 flex flex-wrap items-center gap-2 text-sm">
                <DecisionPill decision={x.decision} /><span>score {x.score}</span>{x.simulated && <SimBadge />}
                <span className="text-ink/60">{istTime(x.created_at)}</span>
                <span className="basis-full text-ink/80">{x.reasoning}</span>
              </li>))}
          </ul>
        </section>
      )}
      <button onClick={remove} className="text-sm text-bad underline">Remove this parent</button>
    </div>
  );
}
export default function ParentPage() { return <Suspense fallback={<Loading />}><Detail /></Suspense>; }
