"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { Loading } from "@/components/ui";
import { Icon } from "@/components/Icon";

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
  return (
    <div className="max-w-md mx-auto panel panel-pad mt-10 text-center">
      <div className={`mx-auto grid place-items-center w-12 h-12 rounded-full border ${state === "ok" ? "border-line text-ink" : "border-line"}`} style={{ color: state === "ok" ? undefined : "#9B2F2F" }}>
        <Icon name={state === "ok" ? "check" : "alert"} className="w-6 h-6" /></div>
      {state === "ok" ? (<>
        <h1 className="text-xl mt-4">Acknowledged</h1>
        <p className="text-muted mt-1.5">Escalation has stopped{name ? ` for ${name}` : ""}. No one else will be alerted.</p>
        <p className="text-xs text-muted mt-4">Please still check in if you can. In an emergency call 112.</p>
      </>) : (<>
        <h1 className="text-xl mt-4">This link didn&apos;t work</h1>
        <p className="text-muted mt-1.5">{msg || "It may be invalid or expired."}</p>
        <p className="text-xs text-muted mt-4">If you are worried, please call your parent now. In an emergency call 112.</p>
      </>)}
    </div>
  );
}
export default function AckPage() { return <Suspense fallback={<Loading />}><Ack /></Suspense>; }
