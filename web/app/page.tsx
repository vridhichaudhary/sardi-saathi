import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Disclaimer } from "@/components/ui";

const NIGHTS = [
  { tag: "Silent", tone: "#6C7A70", temp: "17°C", aqi: "AQI 45", score: 12, body: "Mild and clear. The agent says nothing, and tells Priya why." },
  { tag: "Nudge", tone: "#8A7440", temp: "11°C", aqi: "AQI 107", score: 40, body: "One gentle heads-up. A repeat within 12 hours is suppressed." },
  { tag: "Escalate", tone: "#9B2F2F", temp: "3°C", aqi: "AQI 358", score: 100, body: "Severe. One-tap acknowledge, then a reminder, then the backup contact." },
];
const STEPS = [
  ["Score", "A tested, deterministic 0–100 score from cold, wind chill, Indian AQI and fog, scaled by age, conditions and heating."],
  ["Decide", "An AI agent on Amazon Bedrock chooses silent, nudge or escalate, weighing alert fatigue and how fresh the data is."],
  ["Escalate", "One-tap acknowledge. With no reply, the primary contact is reminded, then the backup contact is alerted."],
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-line">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-8 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="grid place-items-center w-8 h-8 rounded-lg bg-side text-white"><Icon name="flame" className="w-[18px] h-[18px]" /></span>Sardi Saathi
          </Link>
          <Link href="/dashboard/" className="btn btn-secondary !h-9">Open dashboard</Link>
        </div>
      </header>

      <section className="max-w-[1040px] mx-auto px-4 sm:px-8 pt-14 pb-16 grid lg:grid-cols-[1.1fr_1fr] gap-12 items-center">
        <div>
          <p className="section-label">Cold waves · Smog · Carbon monoxide</p>
          <h1 className="text-4xl sm:text-5xl leading-[1.08] mt-3 font-semibold tracking-tight">The best alert is often no alert.</h1>
          <p className="mt-5 text-lg text-muted max-w-xl">
            Sardi Saathi watches tonight&apos;s cold and Indian AQI for parents who live alone. It stays quiet on safe nights, tells you
            on the one that matters, and alerts a backup contact if you don&apos;t answer.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/dashboard/" className="btn btn-primary">Open the demo<Icon name="arrow" className="w-4 h-4" /></Link>
            <Link href="/add/" className="btn btn-secondary">Add a parent</Link>
          </div>
        </div>

        {/* sample alert */}
        <div className="panel overflow-hidden shadow-[0_12px_32px_-16px_rgba(25,27,29,0.18)]">
          <div className="px-5 py-3 border-b border-line flex items-center justify-between text-sm">
            <span className="font-semibold" style={{ color: "#9B2F2F" }}>Escalate</span><span className="text-muted">Lucknow · tonight</span>
          </div>
          <div className="p-5">
            <div className="flex items-center gap-4">
              <div className="grid place-items-center w-14 h-14 rounded-full border-4 text-lg font-semibold tabular-nums" style={{ borderColor: "#9B2F2F" }}>100</div>
              <div><div className="font-semibold">Kamla, 68</div><div className="text-sm text-muted">Asthma, High BP · Coal sigdi · Closed room</div></div>
            </div>
            <p className="mt-4 text-sm">Your mother Kamla is at severe risk tonight. Low of 3°C, AQI 358, and a coal sigdi in a closed room.</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              <li className="flex gap-2"><Icon name="check" className="w-4 h-4 mt-0.5 text-muted shrink-0" />Ask Kamla to keep a window slightly open while the sigdi burns.</li>
              <li className="flex gap-2"><Icon name="check" className="w-4 h-4 mt-0.5 text-muted shrink-0" />Please call Kamla now to check in.</li>
            </ul>
            <p className="mt-4 pt-3 border-t border-line text-xs text-muted">Data updated 6:42 pm IST · High confidence · Suggested actions only</p>
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-canvas">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-8 py-14">
          <p className="section-label">The core idea</p>
          <h2 className="text-2xl mt-2">Three nights, three different answers</h2>
          <p className="text-muted mt-2 max-w-2xl">Most alert apps ping you every night until you ignore them. Here, staying quiet is a decision, and the reasoning is always shown.</p>
          <div className="panel mt-7 grid md:grid-cols-3 md:divide-x divide-y md:divide-y-0 divide-line overflow-hidden">
            {NIGHTS.map((n) => (
              <div key={n.tag} className="p-5">
                <div className="flex items-center justify-between"><span className="font-semibold" style={{ color: n.tone }}>{n.tag}</span><span className="text-sm text-muted tabular-nums">Score {n.score}</span></div>
                <div className="text-sm text-muted mt-1">{n.temp} · {n.aqi}</div>
                <p className="text-sm mt-3">{n.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-[1040px] mx-auto px-4 sm:px-8 py-14 grid md:grid-cols-[1fr_2fr] gap-10">
        <div>
          <p className="section-label">How it works</p>
          <h2 className="text-2xl mt-2">Score. Decide. Escalate.</h2>
        </div>
        <ol className="divide-line border-y border-line">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="py-4 grid grid-cols-[28px_1fr] gap-3"><span className="text-sm text-muted tabular-nums pt-0.5">{i + 1}</span>
              <div><div className="font-semibold">{t}</div><p className="text-sm text-muted mt-0.5">{d}</p></div></li>
          ))}
        </ol>
      </section>

      <section className="border-t border-line">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-8 py-10 grid md:grid-cols-[1fr_auto] gap-6 items-center">
          <p className="text-[15px] max-w-2xl"><b>Priya, 29,</b> lives in Bengaluru. Her mother <b>Kamla, 68,</b> lives alone in Lucknow with asthma and high BP, and burns a coal sigdi on cold nights. Priya wants one message on the night it matters.</p>
          <Link href="/dashboard/" className="btn btn-primary">See it in 30 seconds</Link>
        </div>
        <div className="max-w-[1040px] mx-auto px-4 sm:px-8 pb-8"><Disclaimer /></div>
      </section>
    </div>
  );
}
