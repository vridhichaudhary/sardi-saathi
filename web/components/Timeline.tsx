"use client";
import { useEffect, useState } from "react";
import { api, istTime } from "@/lib/api";
import { Loading, SimBadge } from "@/components/ui";
import { Icon } from "@/components/Icon";

const META: Record<string, [string, string, string]> = {
  DECISION: ["brain", "Decision", "bg-frost"], EMAIL_SENT_PRIMARY: ["mail", "Alert emailed", "bg-ember"],
  ESCALATION_TIMER_STARTED: ["clock", "Escalation timer started", "bg-warn"], ACK_RECEIVED: ["check", "Acknowledged", "bg-ok"],
  NO_ACK_REMINDING: ["clock", "No acknowledgement yet", "bg-warn"], REMINDER_SENT_PRIMARY: ["mail", "Reminder sent", "bg-ember"],
  NO_ACK_BACKUP: ["alert", "Still no acknowledgement", "bg-bad"], BACKUP_ALERTED: ["phone", "Backup contact alerted", "bg-bad"],
  EMAIL_FAILED: ["alert", "Email problem", "bg-bad"], ESCALATION_SKIPPED: ["clock", "Skipped", "bg-slate-400"],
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
        <b className="text-lg">Live timeline</b>{alert.simulated && <SimBadge />}
        <span className={`text-xs font-bold px-2 py-1 rounded-full ${alert.status === "ACKED" ? "bg-ok text-white" : alert.status === "BACKUP_ALERTED" ? "bg-bad text-white" : "bg-sand"}`}>{alert.status}</span>
      </div>
      {waiting && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 mb-3 text-sm">
          Waiting for acknowledgement. Next step in <b>{left}s</b>: {nextLabel}. {left === 0 && "(any moment now)"}
        </div>
      )}
      <ol className="relative border-l-2 border-sand ml-4 space-y-5">
        {timeline.map((e: any, i: number) => {
          const [icon, label, tone] = META[e.kind] ?? ["clock", e.kind, "bg-slate-400"];
          return (
            <li key={i} className="ml-7">
              <span className={`absolute -left-[17px] grid place-items-center w-8 h-8 rounded-full text-white ring-4 ring-white ${tone}`}><Icon name={icon} className="w-4 h-4" /></span>
              <div className="font-semibold">{label} <span className="font-normal text-xs text-ink/55">· {istTime(e.at)}</span></div>
              <div className="text-sm text-ink/75">{e.detail}</div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
