"use client";
import { useEffect, useState } from "react";
import { api, istTime } from "@/lib/api";
import { Loading, SimBadge } from "@/components/ui";

const META: Record<string, [string, string]> = {
  DECISION: ["🧠", "Decision"], EMAIL_SENT_PRIMARY: ["📧", "Alert sent"], ESCALATION_TIMER_STARTED: ["⏱️", "Escalation timer"],
  ACK_RECEIVED: ["✅", "Acknowledged"], NO_ACK_REMINDING: ["🔁", "No ack"], REMINDER_SENT_PRIMARY: ["📧", "Reminder sent"],
  NO_ACK_BACKUP: ["⚠️", "Still no ack"], BACKUP_ALERTED: ["📞", "Backup contact alerted"], EMAIL_FAILED: ["❗", "Email problem"],
  ESCALATION_SKIPPED: ["⏭️", "Skipped"],
};

export function AlertTimeline({ alertId }: { alertId: string }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const d = await api(`/alerts/${alertId}`);
        if (!stop) { setData(d); setErr(""); }
        return d.alert.status === "ACKED" || d.alert.status === "BACKUP_ALERTED" || d.alert.decision === "NUDGE";
      } catch (e: any) { if (!stop) setErr(e.message); return false; }
    };
    let timer: any;
    const loop = async () => { const done = await tick(); if (!stop && !done) timer = setTimeout(loop, 2000); };
    loop();
    const clock = setInterval(() => setNow(Date.now()), 500);
    return () => { stop = true; clearTimeout(timer); clearInterval(clock); };
  }, [alertId]);

  if (err && !data) return <p className="text-bad text-sm">{err}</p>;
  if (!data) return <Loading text="Loading timeline…" />;
  const { alert, timeline } = data;
  const last = [...timeline].reverse().find((e: any) => e.kind === "ESCALATION_TIMER_STARTED" || e.kind === "NO_ACK_REMINDING");
  const waiting = alert.decision === "ESCALATE" && (alert.status === "SENT" || alert.status === "REMINDED");
  const left = last ? Math.max(0, Math.ceil((new Date(last.at).getTime() + alert.ack_wait_s * 1000 - now) / 1000)) : 0;
  const nextLabel = alert.status === "SENT" ? "re-alerting you" : "alerting the backup contact";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <b className="text-lg">Escalation timeline</b>{alert.simulated && <SimBadge />}
        <span className={`text-xs font-bold px-2 py-1 rounded-full ${alert.status === "ACKED" ? "bg-ok text-white" : alert.status === "BACKUP_ALERTED" ? "bg-bad text-white" : "bg-sand"}`}>{alert.status}</span>
      </div>
      {waiting && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 mb-3 text-sm">
          ⏳ Waiting for acknowledgement. Next step in <b>{left}s</b>: {nextLabel}. {left === 0 && "(any moment now)"}
        </div>
      )}
      <ol className="relative border-l-2 border-sand ml-3 space-y-4">
        {timeline.map((e: any, i: number) => {
          const [icon, label] = META[e.kind] ?? ["•", e.kind];
          return (
            <li key={i} className="ml-5">
              <span className="absolute -left-[15px] bg-cream text-lg">{icon}</span>
              <div className="font-semibold">{label} <span className="font-normal text-xs text-ink/60">· {istTime(e.at)}</span></div>
              <div className="text-sm text-ink/80">{e.detail}</div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
