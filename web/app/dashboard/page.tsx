"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, CONDITION_LABEL, HEATING_LABEL, istTime } from "@/lib/api";
import { DECISION_STYLE, DecisionPill, ErrorBox, Loading, ScoreRing, SimBadge } from "@/components/ui";
import { Icon } from "@/components/Icon";

const bandStrip = (band?: string) => band === "SEVERE" ? "bg-bad" : band === "HIGH" ? "bg-ember" : band === "MODERATE" ? "bg-warn" : band ? "bg-ok" : "bg-sand";

export default function Dashboard() {
  const [parents, setParents] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [emails, setEmails] = useState({ primaryEmail: "", backupEmail: "" });

  const load = useCallback(async () => {
    setErr("");
    try { setParents((await api("/parents")).parents); } catch (e: any) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function seed() {
    setBusy(true); setErr("");
    try { await api("/seed", { method: "POST", body: emails.primaryEmail ? emails : {} }); await load(); }
    catch (e: any) { setErr(e.message); }
    setBusy(false);
  }

  if (err && !parents) return <ErrorBox msg={err} retry={load} />;
  if (!parents) return <Loading text="Loading your family…" />;

  const alerting = parents.filter((p) => p.latest_decision && p.latest_decision.decision !== "SILENT").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-ember">Tonight</p>
          <h1 className="font-display text-3xl font-bold">Your family at a glance</h1>
          <p className="text-ink/70 mt-1">Priya&apos;s parents in Lucknow, Delhi and Patna</p>
        </div>
        <Link href="/add/" className="btn btn-ghost"><Icon name="plus" className="w-5 h-5" />Add parent</Link>
      </div>
      {err && <ErrorBox msg={err} />}

      {parents.length > 0 && (
        <div className="grid grid-cols-3 gap-3 text-center">
          {[["Parents", parents.length, "text-frost"], ["Needing action", alerting, alerting ? "text-bad" : "text-ok"], ["Checked", parents.filter((p) => p.latest_decision).length, "text-ink"]].map(([k, v, c]) => (
            <div key={k as string} className="card !p-3"><div className={`text-2xl font-bold ${c}`}>{v}</div><div className="text-xs font-semibold text-ink/60">{k}</div></div>
          ))}
        </div>
      )}

      {parents.length === 0 ? (
        <div className="card text-center space-y-4 py-10">
          <span className="grid place-items-center w-16 h-16 rounded-2xl bg-frost/10 text-frost mx-auto"><Icon name="home" className="w-8 h-8" /></span>
          <h2 className="font-display text-2xl font-bold">No parents yet</h2>
          <p className="text-ink/75 max-w-md mx-auto">Add a parent, or load the demo family: Kamla (Lucknow), Ramesh (Delhi) and Savitri (Patna).</p>
          <div className="text-left max-w-sm mx-auto space-y-2">
            <p className="text-sm text-ink/70">Alert emails go to these addresses (verified in SES while in sandbox). Leave blank to use the deployment defaults.</p>
            <input className="input" type="email" placeholder="Primary contact email" value={emails.primaryEmail} onChange={(e) => setEmails({ ...emails, primaryEmail: e.target.value })} />
            <input className="input" type="email" placeholder="Backup contact email" value={emails.backupEmail} onChange={(e) => setEmails({ ...emails, backupEmail: e.target.value })} />
          </div>
          <button className="btn btn-primary text-lg px-8" onClick={seed} disabled={busy}>{busy ? "Loading…" : "Load demo family"}</button>
        </div>
      ) : (
        <div className="space-y-4">
          {parents.map((p) => {
            const d = p.latest_decision;
            const s = d && DECISION_STYLE[d.decision];
            return (
              <Link key={p.id} href={`/parent/?id=${p.id}`} className="card !p-0 flex overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition group">
                <span className={`w-1.5 ${bandStrip(d?.band)}`} />
                <div className="flex-1 p-4 sm:p-5">
                  <div className="flex items-start gap-4">
                    {d ? <ScoreRing score={d.score} band={d.band} /> :
                      <div className="grid place-items-center w-20 h-20 rounded-full border-2 border-dashed border-sand text-ink/40 text-[11px] font-semibold text-center leading-tight shrink-0">not<br />checked</div>}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <h2 className="text-xl font-bold">{p.name}</h2>
                        <span className="text-ink/60 inline-flex items-center gap-1 text-sm"><Icon name="pin" className="w-4 h-4" />{p.city} · {p.age}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {p.conditions.map((c: string) => <span key={c} className="bg-mist text-frost text-xs font-semibold px-2 py-0.5 rounded-full">{CONDITION_LABEL[c]}</span>)}
                        <span className="bg-sand text-xs font-semibold px-2 py-0.5 rounded-full">{HEATING_LABEL[p.heating]}</span>
                      </div>
                      {d ? (
                        <div className="mt-3">
                          <div className="flex flex-wrap items-center gap-2"><DecisionPill decision={d.decision} />{d.simulated && <SimBadge />}
                            <span className="text-xs text-ink/55">{s?.blurb} · {istTime(d.data_updated_at)}</span></div>
                          <p className="text-sm text-ink/80 mt-1.5 line-clamp-2">{d.reasoning}</p>
                        </div>
                      ) : <p className="text-sm text-ink/60 mt-3">Open to run a check or a simulation.</p>}
                    </div>
                    <Icon name="arrow" className="w-5 h-5 text-ink/30 group-hover:text-ember mt-1 shrink-0" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
