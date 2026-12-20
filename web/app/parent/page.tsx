"use client";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, CONDITION_LABEL, HEATING_LABEL, fmtDuration, istTime } from "@/lib/api";
import { DECISION, DecisionLabel, ErrorBox, Field, Loading, LiveTag, PathText, ScoreRing, SeverityText, SimTag, Stamps } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { AlertTimeline } from "@/components/Timeline";

const SCENARIOS = [
  { kind: "quiet", title: "Quiet night", help: "Mild and clear. The agent should stay silent and explain why." },
  { kind: "moderate", title: "Moderate night", help: "Run it twice: the first run nudges, the repeat is suppressed for 12 hours." },
  { kind: "cold_wave", title: "Cold wave tonight", help: "3°C, AQI about 358, dense fog. Sends a real alert and starts the escalation timer." },
];

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section>
      <div className="flex items-center justify-between mb-2.5"><h2 className="section-label">{title}</h2>{aside}</div>
      {children}
    </section>
  );
}

function nextStep(d: any, alert: any, primary: string, backup: string) {
  if (d.decision === "SILENT") return "Nothing to do. The next scheduled check runs within 3 hours.";
  if (d.decision === "NUDGE") return "No further action. Repeat nudges for the same condition are held back for 12 hours.";
  if (alert?.status === "ACKED") return "Acknowledged. The escalation has stopped.";
  if (alert?.status === "BACKUP_ALERTED") return `${backup} has been alerted because nobody acknowledged.`;
  const w = alert ? fmtDuration(alert.ack_wait_s) : "the acknowledgement window";
  return `Awaiting acknowledgement. If there is none within ${w}, ${primary} is reminded; after another ${w}, ${backup} is alerted.`;
}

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
        if (r.status === "done") { await load(); setSelAlert(r.alert_id ?? null); break; }
        if (r.status === "error") throw new Error(r.error ?? "run failed");
        if (i === 59) throw new Error("Timed out waiting for the agent");
      }
    } catch (e: any) { setErr(e.message); }
    setRunning(null);
  }
  async function remove() {
    if (!confirm("Remove this parent and stop monitoring?")) return;
    await api(`/parents/${id}`, { method: "DELETE" }); router.push("/dashboard/");
  }

  if (err && !view) return <ErrorBox msg={err} retry={load} />;
  if (!view) return <Loading />;
  const { parent: p, latest_decision: d, decisions, alerts } = view;
  const alertFor = (dec: any) => alerts.find((a: any) => a.decision_id === dec.id);
  const alert = d ? alertFor(d) : null;
  const shownAlert = selAlert ?? alert?.id ?? null;
  const primary = p.primary?.name ?? "the primary contact";
  const backup = p.backup?.name ?? "the backup contact";
  const sum = d ? Math.round(d.factors.reduce((a: number, f: any) => a + f.points, 0) * 10) / 10 : 0;

  return (
    <div className="space-y-8">
      <nav aria-label="Breadcrumb" className="text-sm text-muted flex items-center gap-1.5">
        <Link href="/dashboard/" className="hover:text-ink">Family</Link><span>/</span><span className="text-ink">{p.name}</span>
      </nav>

      {/* profile */}
      <header className="panel panel-pad">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl">{p.name}</h1>
            <p className="text-muted mt-0.5">{p.age} years · {p.city}{p.state && p.state !== p.city ? `, ${p.state}` : ""}</p>
          </div>
          <button onClick={remove} className="text-xs text-muted hover:text-ink underline underline-offset-2">Remove parent</button>
        </div>
        <dl className="mt-5 pt-5 border-t border-line grid gap-x-8 gap-y-4 grid-cols-2 lg:grid-cols-4">
          <Field label="Health conditions">{p.conditions.length ? p.conditions.map((c: string) => CONDITION_LABEL[c]).join(", ") : "None listed"}</Field>
          <Field label="Heating">{HEATING_LABEL[p.heating]}</Field>
          <Field label="Ventilation">{p.ventilated ? "Ventilated room" : "Closed room"}</Field>
          <Field label="Primary contact">{p.primary?.name}<div className="text-xs text-muted font-normal break-all">{p.primary?.email}</div></Field>
        </dl>
        {p.story && <p className="mt-4 text-sm text-muted">{p.story}</p>}
      </header>

      {/* monitoring */}
      <Section title="Run a check">
        <div className="panel divide-line">
          <div className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-md"><h3 className="text-sm font-semibold">Live check <LiveTag /></h3>
              <p className="text-sm text-muted mt-0.5">Fetches tonight&apos;s forecast and air quality from Open-Meteo, then runs the scorer and the agent.</p></div>
            <button className="btn btn-secondary" disabled={!!running} onClick={() => run(`/parents/${id}/check`, {}, "live")}>
              <Icon name="radar" className="w-4 h-4" />Run live check</button>
          </div>
          <div className="p-5">
            <div className="flex items-center gap-2"><h3 className="text-sm font-semibold">Simulate a scenario</h3><SimTag /></div>
            <p className="text-sm text-muted mt-0.5">Uses synthetic weather, always labelled. The scoring, agent decision and emails are real.</p>
            <div className="mt-3 border border-line rounded-xl divide-line overflow-hidden">
              {SCENARIOS.map((x) => (
                <div key={x.kind} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0"><div className="text-sm font-medium">{x.title}</div><div className="text-xs text-muted">{x.help}</div></div>
                  <button className="btn btn-secondary !h-9 shrink-0" disabled={!!running} onClick={() => run(`/parents/${id}/simulate`, { kind: x.kind }, x.kind)}>Run</button>
                </div>
              ))}
            </div>
          </div>
        </div>
        {running && <div className="panel mt-3"><Loading text="The agent is reading the forecast, scoring the risk and deciding…" /></div>}
        {err && <p className="mt-3 text-sm font-medium" style={{ color: "#9B2F2F" }}>{err}</p>}
      </Section>

      {/* decision */}
      <Section title="Agent decision">
        {!d ? (
          <div className="panel panel-pad text-center text-muted py-10">No check has run yet. Run a live check or a scenario above.</div>
        ) : (
          <div className="panel divide-line">
            <div className="p-5 sm:p-6 flex flex-wrap items-center gap-5">
              <ScoreRing score={d.score} band={d.band} size={88} />
              <div className="flex-1 min-w-[220px]">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-xl font-semibold" style={{ color: DECISION[d.decision].tone }}>{DECISION[d.decision].label}</span>
                  {d.simulated ? <SimTag /> : <LiveTag />}
                </div>
                <div className="mt-1 flex items-center gap-x-3 gap-y-1 flex-wrap text-sm">
                  <SeverityText band={d.band} />
                  <span className="text-muted">Score {d.score} of 100</span>
                  <span className="text-muted capitalize">{d.confidence} data confidence</span>
                </div>
                <div className="mt-1 flex gap-3 flex-wrap"><Stamps checkedAt={d.created_at} dataAt={d.data_updated_at} simulated={d.simulated} /><PathText path={d.path} reason={d.fallback_reason} /></div>
              </div>
            </div>

            <dl className="p-5 sm:p-6 grid gap-5 sm:grid-cols-[150px_1fr]">
              <dt className="dl-label pt-0.5">Alert</dt>
              <dd className="text-sm font-medium">
                {d.decision === "SILENT" ? "No alert sent" : alert ? `Alert emailed to ${primary}` : "Alert sent"}
              </dd>
              <dt className="dl-label pt-0.5">{d.decision === "SILENT" ? "Why it stayed quiet" : "Why this decision"}</dt>
              <dd className="text-sm">{d.reasoning}{d.fallback_reason && <span className="block text-muted mt-1">Fallback used: {d.fallback_reason}</span>}
                {d.confidence_reasons?.length > 0 && <span className="block text-muted mt-1">Confidence notes: {d.confidence_reasons.join("; ")}.</span>}</dd>
              {d.decision !== "SILENT" && (<>
                <dt className="dl-label pt-0.5">Message</dt>
                <dd className="text-sm"><p>{d.message}</p>{d.message_hi && <p className="mt-1.5 text-muted">{d.message_hi}</p>}</dd>
                {d.actions?.length > 0 && (<>
                  <dt className="dl-label pt-0.5">Suggested actions</dt>
                  <dd><ul className="space-y-1.5">{d.actions.map((a: string) => (
                    <li key={a} className="flex gap-2 text-sm"><Icon name="check" className="w-4 h-4 mt-0.5 text-muted shrink-0" />{a}</li>))}</ul>
                    <p className="text-xs text-muted mt-2">Suggested actions only, not medical advice. In an emergency call 112.</p></dd>
                </>)}
              </>)}
              <dt className="dl-label pt-0.5">What happens next</dt>
              <dd className="text-sm">{nextStep(d, alert, primary, backup)}</dd>
            </dl>

            {d.snapshot && (
              <div className="p-5 sm:p-6">
                <h3 className="section-label mb-3">Conditions</h3>
                <dl className="grid grid-cols-2 sm:grid-cols-5 gap-x-6 gap-y-4">
                  <Field label="Low tonight">{Math.round(d.snapshot.min_temp_c)}°C</Field>
                  <Field label="Feels like">{Math.round(d.snapshot.min_apparent_c)}°C</Field>
                  <Field label="Indian AQI">{d.snapshot.aqi} <span className="text-muted font-normal">{d.snapshot.aqi_category}</span></Field>
                  <Field label="Visibility">{Math.round(d.snapshot.min_visibility_m)} m</Field>
                  <Field label="Wind">{Math.round(d.snapshot.max_wind_kmh)} km/h</Field>
                </dl>
              </div>
            )}

            <div className="p-5 sm:p-6">
              <h3 className="section-label mb-3">Risk contributions</h3>
              <ul className="space-y-4">
                {d.factors.map((f: any) => (
                  <li key={f.key}>
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="text-sm font-medium">{f.label}</span>
                      <span className="text-sm tabular-nums font-medium">+{f.points.toFixed(1)}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-soft mt-1.5 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.min(100, f.points)}%`, background: "#3A3E41" }} /></div>
                    <p className="text-xs text-muted mt-1">{f.detail}{f.notes?.length ? ` · ${f.notes.join(", ")}` : ""}</p>
                  </li>))}
                {d.factors.length === 0 && <li className="text-sm text-muted">No risk factors above threshold tonight.</li>}
              </ul>
              <div className="mt-5 pt-4 border-t border-line flex justify-between text-sm">
                <span className="text-muted">{sum > 100 ? `Sum of contributions ${sum.toFixed(1)}, capped at 100` : "Sum of contributions"}</span>
                <span className="font-semibold tabular-nums">Score {d.score}</span>
              </div>
              <p className="text-xs text-muted mt-2">A weather-and-profile risk estimate for planning a check-in. It is not a medical assessment.</p>
            </div>
          </div>
        )}
      </Section>

      {shownAlert && (
        <Section title="Escalation">
          <div className="panel panel-pad"><AlertTimeline alertId={shownAlert} key={shownAlert} /></div>
        </Section>
      )}

      {decisions.length > 0 && (
        <Section title="Decision history">
          <div className="panel panel-pad">
            <ol className="relative border-l border-line ml-1.5 space-y-6">
              {decisions.map((x: any) => {
                const a = alertFor(x);
                return (
                  <li key={x.id} className="pl-5 relative">
                    <span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-surface" style={{ background: DECISION[x.decision].tone }} />
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <DecisionLabel decision={x.decision} />
                      <span className="text-sm tabular-nums">Score {x.score}</span>
                      {x.simulated && <SimTag />}
                      <span className="text-xs text-muted sm:ml-auto">{istTime(x.created_at)}</span>
                    </div>
                    <p className="text-sm text-muted mt-0.5">{x.reasoning}</p>
                    <p className="text-xs text-muted mt-1">{x.decision === "SILENT" ? "No notification sent" : a ? `Emailed to ${primary}${a.status === "ACKED" ? " · acknowledged" : a.status === "BACKUP_ALERTED" ? " · backup alerted" : ""}` : "Notification sent"}</p>
                  </li>);
              })}
            </ol>
          </div>
        </Section>
      )}
    </div>
  );
}
export default function ParentPage() { return <Suspense fallback={<Loading />}><Detail /></Suspense>; }
