"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, CONDITION_LABEL, HEATING_LABEL, istTime } from "@/lib/api";
import { DecisionPill, ErrorBox, Loading, ScoreRing, SimBadge } from "@/components/ui";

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

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div><h1 className="text-3xl font-bold text-emberdark">Tonight, at a glance</h1>
          <p className="text-ink/70">Priya&apos;s family in Lucknow, Delhi and Patna</p></div>
        <Link href="/add/" className="btn btn-ghost">+ Add parent</Link>
      </div>
      {err && <ErrorBox msg={err} />}

      {parents.length === 0 ? (
        <div className="card text-center space-y-4 py-8">
          <div className="text-5xl">🧣</div>
          <h2 className="text-xl font-bold">No parents yet</h2>
          <p>Add a parent, or load the demo family: Kamla (Lucknow), Ramesh (Delhi) and Savitri (Patna).</p>
          <div className="text-left max-w-sm mx-auto space-y-2">
            <p className="text-sm text-ink/70">Alert emails go to these addresses. While Amazon SES is in sandbox they must be verified. Leave blank to use the deployment defaults.</p>
            <input className="input" type="email" placeholder="Priya's email (primary contact)" value={emails.primaryEmail} onChange={(e) => setEmails({ ...emails, primaryEmail: e.target.value })} />
            <input className="input" type="email" placeholder="Backup contact email" value={emails.backupEmail} onChange={(e) => setEmails({ ...emails, backupEmail: e.target.value })} />
          </div>
          <button className="btn btn-primary" onClick={seed} disabled={busy}>{busy ? "Loading…" : "Load demo family"}</button>
        </div>
      ) : (
        <div className="space-y-4">
          {parents.map((p) => {
            const d = p.latest_decision;
            return (
              <Link key={p.id} href={`/parent/?id=${p.id}`} className="card block hover:border-ember transition">
                <div className="flex items-start gap-4">
                  {d ? <ScoreRing score={d.score} band={d.band} /> : <div className="rounded-2xl bg-sand px-4 py-5 text-sm text-center min-w-[88px]">no check yet</div>}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-bold">{p.name}</h2>
                      <span className="text-ink/70">· {p.city}, {p.age}</span>
                      {d && <DecisionPill decision={d.decision} />}
                      {d?.simulated && <SimBadge />}
                    </div>
                    <p className="text-sm mt-1 text-ink/80">
                      {[...p.conditions.map((c: string) => CONDITION_LABEL[c]), HEATING_LABEL[p.heating]].join(" · ")}
                    </p>
                    {d && <p className="text-sm mt-2">{d.decision === "SILENT" ? "Staying quiet: " : ""}{d.reasoning}</p>}
                    {d && <p className="text-xs text-ink/60 mt-1">Data updated {istTime(d.data_updated_at)}</p>}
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
