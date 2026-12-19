"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { Loading } from "@/components/ui";

function Ack() {
  const t = useSearchParams().get("t") ?? "";
  const [state, setState] = useState<"working" | "ok" | "bad">("working");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!t) { setState("bad"); setMsg("This link is missing its token."); return; }
    api("/ack", { method: "POST", body: { token: t } })
      .then((r) => { setName(r.parentName ?? ""); setState("ok"); })
      .catch((e) => { setMsg(e.message); setState("bad"); });
  }, [t]);
  if (state === "working") return <Loading text="Acknowledging…" />;
  return state === "ok" ? (
    <div className="card text-center py-10 space-y-3 border-ok/40">
      <div className="text-6xl">✅</div>
      <h1 className="text-3xl font-bold text-ok">Thank you, acknowledged</h1>
      <p>We&apos;ve stopped the escalation{name ? ` for ${name}` : ""}. No one else will be alerted.</p>
      <p className="text-sm text-ink/70">Please still call and check in if you can. In an emergency call <b>112</b>.</p>
    </div>
  ) : (
    <div className="card text-center py-10 space-y-3 border-bad/40">
      <div className="text-6xl">⚠️</div><h1 className="text-2xl font-bold text-bad">This link didn&apos;t work</h1>
      <p>{msg || "It may be invalid or expired."}</p><p className="text-sm">If you are worried, please call your parent now. In an emergency call <b>112</b>.</p>
    </div>
  );
}
export default function AckPage() { return <Suspense fallback={<Loading />}><Ack /></Suspense>; }
