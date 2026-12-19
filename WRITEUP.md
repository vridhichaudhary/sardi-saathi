# Sardi Saathi: writeup

## The problem

In Delhi, UP, Punjab and Bihar, cold waves and smog land hardest on elderly people with BP, asthma and arthritis. Many
burn a coal *angithi/sigdi* or run a heater in a closed room to stay warm, which is a real carbon-monoxide risk. Their
children live in other cities and learn what happened only afterwards.

## The persona

**Priya, 29,** is a software engineer in Bengaluru. Her mother **Kamla, 68,** lives alone in Lucknow with asthma and high BP,
and burns a coal sigdi on cold nights. Priya can't be there. She also can't live with twenty weather pings a week: she
would mute the app, and then miss the one night that matters.

## The solution

Sardi Saathi checks tonight's cold, wind chill, Indian AQI and fog for each parent every three hours. A deterministic
scorer turns that into a 0–100 risk. An AI agent then decides whether Priya needs to hear about it at all. If the risk is
severe, the alert carries a one-tap acknowledge link, and if nobody answers, the system re-alerts and then calls in a
backup contact. Everything is on a live timeline.

## "When to stay silent" is the design

Most alert systems optimise for never missing something, and end up ignored. We treat **silence as a first-class
decision**. The agent chooses between SILENT, NUDGE and ESCALATE, and its policy is built around *not* alerting:

- **Low risk → SILENT.** Below a score of 25 there is nothing to act on.
- **Alert fatigue.** A repeat NUDGE for the same primary condition within 12 hours becomes SILENT. In the demo, the
  "moderate night" button nudges once, and the second run stays quiet and says why.
- **Weak data → SILENT, unless severe.** On low-confidence data the agent stays quiet unless the score is 70 or more, and
  then it says the data is uncertain.
- **The UI shows the reason.** A silent night isn't an empty screen: it shows "Staying quiet is the right call" and the
  explanation.

Silence is also guarded. In code, an agent decision of SILENT on a severe, high-confidence night is rejected and the agent
is asked to reconsider. So the LLM can be careful, but it can't be negligent.

## Trust in stale and patchy data

Every number in an alert carries its provenance:

- **Data last updated** is the fetch timestamp of the Open-Meteo cache in DynamoDB, not the time the alert was sent.
- **Confidence (high / medium / low)** is the minimum of three checks: freshness (over 3h → medium, over 6h → low), missing
  fields, and whether two forecast models (best-match and ECMWF) agree on tonight's low (more than 4°C apart → medium,
  more than 8°C → low).
- If Open-Meteo is down, we serve the cached data, and the staleness lowers confidence on its own. We don't pretend it's fresh.
- Every alert shows **"why you got this"**: the top factors and their points.

## Three layers, one guarantee

The system must never go silent *because the LLM failed*.

1. **Scorer:** a pure function with unit tests that pin the weights. The score is explainable and reproducible.
2. **Agent:** a Strands agent on Amazon Bedrock with five tools (`get_profile`, `get_forecast`, `get_alert_history`,
   `score_risk`, `record_decision`) decides and writes the message.
3. **Fallback:** on any Bedrock error, throttle or timeout (28s budget) a rule-based policy and a template message take
   over. The decision records `path: agent | fallback` and the reason. We saw this work for real: before our Bedrock
   model access was set up, the live demo escalated through the fallback path with no human noticing a gap.

The agent writes the warm summary, and the **suggested actions are a vetted list** generated from the factors (for
example, "Ask Kamla to keep a window slightly open while the sigdi is burning"). We keep medical-sounding advice out of the
LLM's hands and frame everything as suggested actions, with "In an emergency call 112".

## AWS architecture

| Layer | Services |
|---|---|
| Web | AWS Amplify Hosting (static Next.js) |
| API | API Gateway HTTP API → Lambda (Python) |
| Intelligence | Lambda + Strands Agents → Amazon Bedrock (Nova Pro) |
| State | DynamoDB single table (on-demand), including the weather cache |
| Scheduling | EventBridge Scheduler (every 3h) |
| Escalation | Step Functions (wait → remind → backup) + Lambda |
| Notifications | Amazon SES |
| Config and secrets | SSM Parameter Store, Secrets Manager |
| IaC | AWS CDK (TypeScript) |

It is fully serverless, so the idle cost is close to zero. See the diagram in the README.

## Challenges

- **API Gateway's 30-second limit vs. an agent that thinks.** Cold-starting Strands plus a Bedrock round trip can take
  longer. The API now starts the check asynchronously and the UI polls a run record, which also gives a nicer "agent is
  deciding…" state.
- **A timer that must fire on time.** One-time EventBridge schedules can fire up to a minute late. A Step Functions
  Wait state fires on the second, so the 1-minute demo escalation runs: alert at +0s, reminder at +61s, backup at +122s.
- **Model quality.** A small model wrote garbled Hindi and addressed Kamla instead of Priya. We switched to Nova Pro,
  tightened the prompt to write in the third person, and attach a vetted Hindi line instead of trusting generated Hindi.
- **Making fatigue demoable.** Real cooldowns last 12 hours. Simulations therefore keep their own history, so the cold
  wave always fires while the "moderate night" repeat shows the fatigue logic.
- **Bedrock and SES gating.** Anthropic models need a one-time use-case form, and SES sandbox needs verified recipients.
  We chose a model that works out of the box and documented the console steps.

## What's next

- **WhatsApp** and **Hindi voice calls** via AWS End User Messaging, since the parent's family won't always be at email.
- **CO sensor integration:** replace the inferred CO risk with a real reading from a cheap sensor.
- Per-parent **learned baselines** (how this parent's room actually behaves) and caregiver **check-in streaks**.
- Real accounts (Cognito), per-family SES identities and regional-language messages (Awadhi, Bhojpuri).

*Not a medical device. Suggested actions only. In an emergency call 112.*
