import Link from "next/link";
import { Icon } from "@/components/Icon";

const NIGHTS = [
  { tag: "SILENT", icon: "moon", title: "Quiet night", temp: "17°C", aqi: "AQI 45", score: 12, tone: "from-dusk to-frost", ring: "text-frost",
    body: "Mild, clear. The agent says nothing, and tells Priya why.", foot: "No alert · no ping" },
  { tag: "NUDGE", icon: "bell", title: "Cold, hazy night", temp: "11°C", aqi: "AQI 107", score: 40, tone: "from-warn to-glow", ring: "text-warn",
    body: "One gentle heads-up. A repeat within 12 hours is suppressed.", foot: "1 email · fatigue-protected" },
  { tag: "ESCALATE", icon: "alert", title: "Cold wave + smog", temp: "3°C", aqi: "AQI 358", score: 100, tone: "from-bad to-ember", ring: "text-bad",
    body: "Severe. One-tap acknowledge, then reminder, then the backup contact.", foot: "Escalation timeline" },
];

const STEPS = [
  { icon: "chart", t: "Score it", d: "A tested, deterministic 0–100 score from cold, wind chill, Indian AQI and fog, scaled by age, conditions and heating." },
  { icon: "brain", t: "Decide it", d: "An AI agent on Amazon Bedrock picks SILENT, NUDGE or ESCALATE. It weighs alert fatigue and how fresh the data is." },
  { icon: "bell", t: "Escalate it", d: "One-tap acknowledge. No reply? We re-alert you, then your backup contact, all on a live timeline." },
];

export default function Landing() {
  return (
    <div>
      {/* hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-night via-dusk to-[#5a3a3a] text-white">
        <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-glow/30 blur-3xl" aria-hidden />
        <div className="max-w-5xl mx-auto px-4 pt-12 pb-16 sm:pt-16 sm:pb-20 grid md:grid-cols-[1.15fr_1fr] gap-10 items-center relative">
          <div>
            <p className="eyebrow text-glow">Cold waves · Smog · Carbon monoxide</p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold leading-[1.1] mt-3">
              The best alert is often <span className="text-glow">no alert.</span>
            </h1>
            <p className="mt-5 text-lg text-white/85 max-w-xl">
              Sardi Saathi watches tonight&apos;s cold and Indian AQI for parents who live alone. It stays quiet on safe nights,
              wakes you on the one that matters, and calls your backup if you don&apos;t answer.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/dashboard/" className="btn bg-glow text-night hover:bg-orange-300 text-lg px-6">Open the demo <Icon name="arrow" /></Link>
              <Link href="/add/" className="btn border border-white/30 text-white hover:bg-white/10">Add a parent</Link>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/75">
              <li className="flex items-center gap-1.5"><Icon name="shield" className="w-4 h-4" />Shows data age and confidence</li>
              <li className="flex items-center gap-1.5"><Icon name="check" className="w-4 h-4" />Suggested actions, never medical advice</li>
            </ul>
          </div>

          {/* sample alert */}
          <div className="rounded-2xl bg-white text-ink shadow-2xl overflow-hidden rotate-[1.2deg] md:ml-auto w-full max-w-sm">
            <div className="bg-gradient-to-r from-bad to-ember text-white px-4 py-2.5 flex items-center justify-between">
              <span className="flex items-center gap-2 font-bold text-sm"><Icon name="alert" className="w-4 h-4" />ESCALATE · Lucknow</span>
              <span className="text-xs bg-white/20 rounded-full px-2 py-0.5">tonight</span>
            </div>
            <div className="p-4">
              <div className="flex items-center gap-3">
                <div className="grid place-items-center w-16 h-16 rounded-full border-[6px] border-bad text-bad font-bold text-xl">100</div>
                <div><div className="font-bold text-lg leading-tight">Kamla, 68</div>
                  <div className="text-xs text-ink/60">Asthma · High BP · Coal sigdi</div></div>
              </div>
              <p className="mt-3 text-[15px] leading-snug">Your mother Kamla is at severe risk tonight. Low of <b>3°C</b>, AQI <b>358</b>, and a coal sigdi in a closed room.</p>
              <div className="mt-3 rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-sm flex gap-2"><Icon name="check" className="w-4 h-4 mt-0.5 text-ok shrink-0" />Ask Kamla to keep a window slightly open while the sigdi burns.</div>
              <div className="mt-3 flex items-center justify-between text-xs text-ink/60">
                <span className="inline-flex items-center gap-1"><Icon name="clock" className="w-3.5 h-3.5" />Updated 6:42 pm IST</span>
                <span className="font-bold text-ok bg-ok/10 rounded-full px-2 py-0.5">HIGH CONFIDENCE</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* three nights */}
      <section className="max-w-5xl mx-auto px-4 py-14">
        <p className="eyebrow text-ember">The core idea</p>
        <h2 className="section-title text-3xl mt-1">Three nights, three different answers</h2>
        <p className="text-ink/70 mt-2 max-w-2xl">Most alert apps ping you every night, so you learn to ignore them. Sardi Saathi treats staying quiet as a decision, and shows its reasoning either way.</p>
        <div className="grid md:grid-cols-3 gap-5 mt-8">
          {NIGHTS.map((n) => (
            <div key={n.tag} className="card !p-0 overflow-hidden">
              <div className={`bg-gradient-to-r ${n.tone} text-white px-5 py-3 flex items-center justify-between`}>
                <span className="flex items-center gap-2 font-bold"><Icon name={n.icon} className="w-5 h-5" />{n.tag}</span>
                <span className="text-sm opacity-90">score {n.score}</span>
              </div>
              <div className="p-5">
                <h3 className="font-bold text-lg">{n.title}</h3>
                <div className="flex gap-2 mt-2 text-sm">
                  <span className="inline-flex items-center gap-1 bg-mist rounded-full px-2.5 py-1"><Icon name="thermo" className="w-4 h-4 text-frost" />{n.temp}</span>
                  <span className="inline-flex items-center gap-1 bg-mist rounded-full px-2.5 py-1"><Icon name="cloud" className="w-4 h-4 text-frost" />{n.aqi}</span>
                </div>
                <p className="mt-3 text-[15px]">{n.body}</p>
                <p className="mt-3 text-xs font-bold uppercase tracking-wide text-ink/50">{n.foot}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* persona */}
      <section className="bg-sand/50 border-y border-sand">
        <div className="max-w-5xl mx-auto px-4 py-12 grid md:grid-cols-[auto_1fr] gap-8 items-center">
          <div className="flex -space-x-3" aria-hidden>
            <span className="grid place-items-center w-20 h-20 rounded-full bg-frost text-white text-3xl font-display font-bold border-4 border-cream">P</span>
            <span className="grid place-items-center w-20 h-20 rounded-full bg-ember text-white text-3xl font-display font-bold border-4 border-cream">K</span>
          </div>
          <div>
            <p className="eyebrow text-frost">Meet Priya and Kamla</p>
            <p className="text-xl mt-2 leading-snug"><b>Priya, 29,</b> is a software engineer in Bengaluru. Her mother <b>Kamla, 68,</b> lives alone in Lucknow with asthma and high BP, and burns a coal <i>sigdi</i> on cold nights, a real carbon-monoxide risk in a closed room.</p>
            <p className="mt-2 text-ink/75">Priya doesn&apos;t want 20 pings a week. She wants <b>one</b> message on the night it matters.</p>
          </div>
        </div>
      </section>

      {/* how it works */}
      <section className="max-w-5xl mx-auto px-4 py-14">
        <p className="eyebrow text-ember">How it works</p>
        <h2 className="section-title text-3xl mt-1">Score it. Decide it. Escalate it.</h2>
        <div className="grid md:grid-cols-3 gap-5 mt-8">
          {STEPS.map((s, i) => (
            <div key={s.t} className="card">
              <div className="flex items-center gap-3">
                <span className="grid place-items-center w-11 h-11 rounded-xl bg-ember/10 text-ember"><Icon name={s.icon} className="w-6 h-6" /></span>
                <span className="text-sm font-bold text-ink/40">STEP {i + 1}</span>
              </div>
              <h3 className="font-bold text-xl mt-3">{s.t}</h3>
              <p className="mt-1.5 text-[15px] text-ink/80">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* cta */}
      <section className="max-w-5xl mx-auto px-4 pb-16">
        <div className="rounded-3xl bg-gradient-to-r from-night to-dusk text-white p-8 sm:p-10 flex flex-wrap items-center justify-between gap-6">
          <div><h2 className="font-display text-2xl sm:text-3xl font-bold">See it in 30 seconds</h2>
            <p className="text-white/80 mt-1">Load the demo family, run a quiet night, then a cold wave.</p></div>
          <Link href="/dashboard/" className="btn bg-glow text-night hover:bg-orange-300 text-lg px-6">Open the demo <Icon name="arrow" /></Link>
        </div>
      </section>
    </div>
  );
}
