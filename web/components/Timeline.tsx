"use client";
import { useEffect, useState } from "react";
import { api, istTime, fmtDuration } from "@/lib/api";
import { Loading, SimTag } from "@/components/ui";
import { Icon } from "@/components/Icon";

const META: Record<string, [string, string]> = {
  DECISION: ["brain", "Decision made"], EMAIL_SENT_PRIMARY: ["mail", "Alert emailed"],
  ESCALATION_TIMER_STARTED: ["clock", "Escalation timer started"], ACK_RECEIVED: ["check", "Acknowledged"],
  NO_ACK_REMINDING: ["clock", "No acknowledgement"], REMINDER_SENT_PRIMARY: ["mail", "Reminder emailed"],
  NO_ACK_BACKUP: ["alert", "Still no acknowledgement"], BACKUP_ALERTED: ["phone", "Backup contact alerted"],
  EMAIL_FAILED: ["alert", "Email problem"], ESCALATION_SKIPPED: ["clock", "Skipped"],
};

const STATUS: Record<string, string> = { SENT: "Awaiting acknowledgement", REMINDED: "Reminder sent", ACKED: "Acknowledged", BACKUP_ALERTED: "Backup alerted" };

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

  if (err && !data) return <p className="text-sm" style={{ color: "#9B2F2F" }}>{err}</p>;
  if (!data) return <Loading text="Loading timeline…" />;
  const { alert, timeline } = data;
  const last = [...timeline].reverse().find((e: any) => e.kind === "ESCALATION_TIMER_STARTED" || e.kind === "NO_ACK_REMINDING");
  const waiting = alert.decision === "ESCALATE" && (alert.status === "SENT" || alert.status === "REMINDED");
  const left = last ? Math.max(0, Math.ceil((new Date(last.at).getTime() + alert.ack_wait_s * 1000 - now) / 1000)) : 0;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <span className="text-sm font-medium">{STATUS[alert.status] ?? alert.status}</span>
        {alert.simulated && <SimTag />}
        <span className="text-xs text-muted">· acknowledgement window {fmtDuration(alert.ack_wait_s)}</span>
      </div>
      {waiting && (
        <div className="rounded-xl bg-soft border border-line px-4 py-3 mb-5 text-sm flex items-center gap-2">
          <Icon name="clock" className="w-4 h-4 text-muted" />
          Next step in <b className="tabular-nums">{left}s</b>: {alert.status === "SENT" ? "remind the primary contact" : "alert the backup contact"}.
          {left === 0 && <span className="text-muted">Any moment now.</span>}
        </div>
      )}
      <ol className="relative ml-3 border-l border-line space-y-5">
        {timeline.map((e: any, i: number) => {
          const [icon, label] = META[e.kind] ?? ["clock", e.kind];
          return (
            <li key={i} className="pl-6 relative">
              <span className="absolute -left-[13px] top-0 grid place-items-center w-[26px] h-[26px] rounded-full bg-surface border border-line text-muted"><Icon name={icon} className="w-3.5 h-3.5" /></span>
              <div className="text-sm font-medium">{label} <span className="font-normal text-xs text-muted ml-1">{istTime(e.at)}</span></div>
              <div className="text-sm text-muted">{e.detail}</div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
