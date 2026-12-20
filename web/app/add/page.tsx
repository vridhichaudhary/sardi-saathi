"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, CONDITION_LABEL, HEATING_LABEL } from "@/lib/api";

export default function AddParent() {
  const router = useRouter();
  const [f, setF] = useState({ name: "", age: "", cityQuery: "", conditions: [] as string[], heating: "coal", ventilated: true,
    pName: "Priya", pEmail: "", bName: "", bEmail: "" });
  const [geo, setGeo] = useState<{ city: string; state?: string; lat: number; lon: number } | null>(null);
  const [geoErr, setGeoErr] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));

  async function lookup() {
    setGeoErr(""); setGeo(null);
    try { setGeo(await api(`/geocode?q=${encodeURIComponent(f.cityQuery)}`)); } catch { setGeoErr("City not found. Try a nearby larger city."); }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (!geo) { setErr("Please search and confirm the city first."); return; }
    setBusy(true);
    try {
      await api("/parents", { method: "POST", body: {
        name: f.name, age: Number(f.age), city: geo.city, state: geo.state, lat: geo.lat, lon: geo.lon,
        conditions: f.conditions, heating: f.heating, ventilated: f.ventilated,
        primary: { name: f.pName, email: f.pEmail }, backup: f.bName || f.bEmail ? { name: f.bName, email: f.bEmail } : null } });
      router.push("/dashboard/");
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <header><h1 className="text-2xl">Add a parent</h1><p className="text-muted mt-1">We use these details to personalise tonight's risk score.</p></header>
      <div className="panel panel-pad space-y-5">
        <div><label className="label">Parent&apos;s name</label><input className="input" required value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Kamla Devi" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Age</label><input className="input" type="number" min={18} max={120} required value={f.age} onChange={(e) => set("age", e.target.value)} /></div>
          <div><label className="label">City</label>
            <div className="flex gap-2"><input className="input" required value={f.cityQuery} onChange={(e) => { set("cityQuery", e.target.value); setGeo(null); }} placeholder="Lucknow" />
              <button type="button" className="btn btn-secondary" onClick={lookup} disabled={!f.cityQuery}>Find</button></div></div>
        </div>
        {geo && <p className="text-sm font-medium text-muted">Selected: {geo.city}{geo.state ? `, ${geo.state}` : ""} ({geo.lat.toFixed(2)}, {geo.lon.toFixed(2)})</p>}
        {geoErr && <p className="text-sm" style={{color:"#9B2F2F"}}>{geoErr}</p>}
        <fieldset><legend className="label">Health conditions</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(CONDITION_LABEL).map(([k, v]) => {
              const on = f.conditions.includes(k);
              return <button type="button" key={k} onClick={() => set("conditions", on ? f.conditions.filter((c) => c !== k) : [...f.conditions, k])}
                aria-pressed={on} className={`px-3.5 h-10 rounded-xl border text-sm font-medium transition-colors ${on ? "bg-side text-white border-side" : "bg-surface border-line hover:bg-soft"}`}>{v}</button>;
            })}
          </div></fieldset>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Heating at night</label>
            <select className="input" value={f.heating} onChange={(e) => set("heating", e.target.value)}>
              {Object.entries(HEATING_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><label className="label">Is the room ventilated?</label>
            <select className="input" value={String(f.ventilated)} onChange={(e) => set("ventilated", e.target.value === "true")}>
              <option value="true">Yes, a window or vent is open</option><option value="false">No, closed room</option></select></div>
        </div>
      </div>
      <div className="panel panel-pad space-y-3"><h2 className="text-base">Who should we alert?</h2>
        <p className="text-sm text-muted">Emails are sent with Amazon SES. In sandbox mode, both addresses must be verified.</p>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><label className="label">Primary contact name</label><input className="input" required value={f.pName} onChange={(e) => set("pName", e.target.value)} /></div>
          <div><label className="label">Primary email</label><input className="input" type="email" required value={f.pEmail} onChange={(e) => set("pEmail", e.target.value)} /></div>
          <div><label className="label">Backup contact name</label><input className="input" value={f.bName} onChange={(e) => set("bName", e.target.value)} /></div>
          <div><label className="label">Backup email</label><input className="input" type="email" value={f.bEmail} onChange={(e) => set("bEmail", e.target.value)} /></div>
        </div></div>
      {err && <p className="text-sm font-medium" style={{ color: "#9B2F2F" }}>{err}</p>}
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Saving…" : "Add parent"}</button>
    </form>
  );
}
