import Link from "next/link";

export default function Landing() {
  return (
    <div className="space-y-8">
      <section className="pt-4">
        <p className="text-sm font-bold tracking-widest text-frost uppercase">Cold waves · Smog · Carbon monoxide</p>
        <h1 className="text-4xl sm:text-5xl font-bold text-emberdark mt-2 leading-tight">
          The best alert is often <span className="text-ember">no alert</span>.
        </h1>
        <p className="mt-4 text-xl">
          Sardi Saathi watches tonight&apos;s cold and Indian AQI for your parents who live alone, and only wakes you up when it
          truly matters. If you don&apos;t answer, it calls your backup.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/dashboard/" className="btn btn-primary text-lg">Open the demo dashboard →</Link>
          <Link href="/add/" className="btn btn-ghost">Add a parent</Link>
        </div>
      </section>

      <section className="card bg-sand/60">
        <h2 className="text-2xl font-bold text-emberdark">Meet Priya and Kamla</h2>
        <p className="mt-2">
          <b>Priya, 29,</b> is a software engineer in Bengaluru. Her mother <b>Kamla, 68,</b> lives alone in Lucknow. Kamla has
          asthma and high BP, and burns a coal <i>sigdi</i> on cold nights, a real carbon-monoxide risk in a closed room.
        </p>
        <p className="mt-2">Priya doesn&apos;t want 20 pings a week. She wants <b>one</b> message on the night it matters, and a backup person alerted if she misses it.</p>
      </section>

      <section className="grid sm:grid-cols-3 gap-4">
        {[
          ["1 · Score", "A tested, deterministic 0–100 risk score from cold, wind chill, Indian AQI, fog, age, conditions and heating."],
          ["2 · Decide", "An AI agent on Amazon Bedrock chooses SILENT, NUDGE or ESCALATE, and avoids alert fatigue and stale data."],
          ["3 · Escalate", "One-tap acknowledge. No reply? We re-alert you, then your backup contact. All on a live timeline."],
        ].map(([t, d]) => (
          <div key={t} className="card"><h3 className="font-bold text-lg text-frost">{t}</h3><p className="mt-1 text-[15px]">{d}</p></div>
        ))}
      </section>

      <section className="card border-frost/30 bg-mist">
        <h2 className="text-xl font-bold text-frost">See it in 30 seconds</h2>
        <ol className="list-decimal ml-5 mt-2 space-y-1">
          <li>Open the dashboard and load the demo family (Lucknow, Delhi, Patna).</li>
          <li>Pick Kamla → <b>Quiet night</b>: watch the agent stay silent, and say why.</li>
          <li>Then <b>Simulate cold wave tonight</b>: a real email goes out, and the escalation timeline runs live.</li>
        </ol>
      </section>
    </div>
  );
}
