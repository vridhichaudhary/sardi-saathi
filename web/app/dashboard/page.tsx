"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, profileLine } from "@/lib/api";
import { DecisionLabel, ErrorBox, Loading, ScoreRing, SeverityText, SimTag, Stamps } from "@/components/ui";
import { Icon } from "@/components/Icon";

function Row({ p }: { p: any }) {
  const d = p.latest_decision;
  const attention = d && d.decision !== "SILENT";
  return (
    <Link href={`/parent/?id=${p.id}`}
      className="group relative flex items-start gap-4 px-5 py-4 hover:bg-soft/70 transition-colors focus-visible:bg-soft/70">
      {attention && <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r bg-accent" aria-hidden />}
      {d ? <ScoreRing score={d.score} band={d.band} /> :
        <div className="grid place-items-center w-16 h-16 rounded-full border border-dashed border-line text-[11px] text-muted shrink-0 text-center leading-tight">not<br />checked</div>}
      <div className="min-w-0 flex-1 grid gap-x-8 gap-y-1 sm:grid-cols-[1.3fr_1fr]">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3 className="text-[15px] font-semibold">{p.name}</h3>
            <span className="text-sm text-muted">{p.age} · {p.city}</span>
          </div>
          <p className="text-sm text-muted mt-0.5">{profileLine(p)}</p>
        </div>
        {d ? (
          <div className="sm:text-right sm:justify-self-end">
            <div className="flex items-center gap-2 sm:justify-end flex-wrap">
              <DecisionLabel decision={d.decision} /><span className="text-muted">·</span><SeverityText band={d.band} />
            </div>
            <div className="flex items-center gap-2 sm:justify-end mt-0.5 flex-wrap">
              <span className="text-xs text-muted">{attention ? "Alert sent" : "No alert sent"}</span>
              {d.simulated && <SimTag />}
            </div>
          </div>
        ) : <p className="text-sm text-muted sm:text-right">Open to run a check.</p>}
        {d && (
          <div className="sm:col-span-2 mt-1">
            <p className="text-sm text-muted line-clamp-2">{d.reasoning}</p>
            <div className="mt-0.5"><Stamps checkedAt={d.created_at} dataAt={d.data_updated_at} simulated={d.simulated} /></div>
          </div>
        )}
      </div>
      <Icon name="arrow" className="w-4 h-4 text-muted/50 group-hover:text-ink mt-5 shrink-0 hidden sm:block" />
    </Link>
  );
}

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

  const needs = parents.filter((p) => p.latest_decision && p.latest_decision.decision !== "SILENT");
  const rest = parents.filter((p) => !needs.includes(p));
  const stats: [string, number][] = [["Parents", parents.length], ["Need attention", needs.length], ["Checked tonight", parents.filter((p) => p.latest_decision).length]];

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl">Family</h1>
          <p className="text-muted mt-1">Tonight&apos;s risk and the agent&apos;s latest decision for each parent.</p>
        </div>
        <Link href="/add/" className="btn btn-primary"><Icon name="plus" className="w-4 h-4" />Add parent</Link>
      </header>
      {err && <ErrorBox msg={err} />}

      {parents.length > 0 && (
        <section aria-label="Summary" className="panel grid grid-cols-3 divide-x divide-line">
          {stats.map(([k, v]) => (
            <div key={k} className="px-5 py-4">
              <div className="text-xs text-muted">{k}</div>
              <div className="text-2xl font-semibold tabular-nums mt-0.5">{v}</div>
            </div>
          ))}
        </section>
      )}

      {parents.length === 0 ? (
        <section className="panel panel-pad max-w-xl">
          <h2 className="text-lg">Add your first parent</h2>
          <p className="text-muted mt-1">Add a parent, or load the demo family: Kamla (Lucknow), Ramesh (Delhi) and Savitri (Patna).</p>
          <div className="mt-5 space-y-3">
            <div><label className="label" htmlFor="pe">Primary contact email</label>
              <input id="pe" className="input" type="email" placeholder="Leave blank for the deployment default" value={emails.primaryEmail} onChange={(e) => setEmails({ ...emails, primaryEmail: e.target.value })} /></div>
            <div><label className="label" htmlFor="be">Backup contact email</label>
              <input id="be" className="input" type="email" placeholder="Leave blank for the deployment default" value={emails.backupEmail} onChange={(e) => setEmails({ ...emails, backupEmail: e.target.value })} /></div>
            <p className="text-xs text-muted">While Amazon SES is in sandbox, both addresses must be verified.</p>
          </div>
          <div className="mt-5 flex gap-2">
            <button className="btn btn-primary" onClick={seed} disabled={busy}>{busy ? "Loading…" : "Load demo family"}</button>
            <Link href="/add/" className="btn btn-secondary">Add a parent</Link>
          </div>
        </section>
      ) : (
        <>
          {needs.length > 0 && (
            <section aria-labelledby="needs">
              <h2 id="needs" className="section-label mb-2.5">Needs attention · {needs.length}</h2>
              <div className="panel divide-line overflow-hidden">{needs.map((p) => <Row key={p.id} p={p} />)}</div>
            </section>
          )}
          {rest.length > 0 && (
            <section aria-labelledby="mon">
              <h2 id="mon" className="section-label mb-2.5">{needs.length ? "Monitoring" : "All parents"} · {rest.length}</h2>
              <div className="panel divide-line overflow-hidden">{rest.map((p) => <Row key={p.id} p={p} />)}</div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
