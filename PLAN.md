# Sardi Saathi — Plan

> A cold-wave and smoke safety agent for elderly parents who live alone.
> Hackathon: AWS Winter Hacks (WeMakeDevs × AWS Builder Center). Deadline: Sun 20 Dec 2026, 23:59 IST.

## 1. Pitch

Every winter, cold waves and smog hit elderly people hardest in Delhi, UP, Punjab and Bihar. Many of them burn a coal *angithi/sigdi* or run a heater in a closed room, which is a real carbon-monoxide risk. Their children live in other cities and hear about it only afterwards.

**Sardi Saathi** watches tonight's weather and Indian AQI for each parent. A deterministic, tested scorer produces a 0–100 risk score. An AI agent (Strands Agents on Amazon Bedrock) then decides whether to stay **SILENT**, send a **NUDGE**, or **ESCALATE**. It writes a warm, specific message and tracks acknowledgement. If nobody acknowledges, it escalates to a backup contact.

**The core idea: the best alert is often no alert.** The agent is designed to stay quiet. It avoids alert fatigue and does not alarm people over stale or low-confidence data. Every alert shows why it was sent, how fresh the data is, and how confident we are.

## 2. Persona

**Priya, 29**, software engineer in Bengaluru. Her mother **Kamla, 68**, lives alone in Lucknow. She has asthma and high BP, and burns a coal sigdi on cold nights. Priya cannot be there. She does not want 20 pings a week. She wants one ping on the night it matters, and a backup person called if she misses it.

## 3. Core flow

1. Family member adds a parent (name, city → lat/lon, age, conditions, heating, ventilation, primary and backup contact).
2. EventBridge Scheduler runs a check every 3h for every parent, and the UI can trigger one on demand.
3. The checker fetches Open-Meteo forecast and air-quality data (cached in DynamoDB), computes the **Indian AQI (CPCB)**, and builds a forecast snapshot with a *fetched-at* timestamp.
4. **Layer A:** the pure scorer returns `score 0–100`, `band`, `factors[]`, `confidence`.
5. **Layer B:** a Strands agent with 5 tools decides SILENT / NUDGE / ESCALATE and writes the message.
   **Layer C:** if Bedrock fails or times out, a rule-based decision and a template message are used. The path is logged and shown in the UI.
6. NUDGE sends an email. ESCALATE sends an email with a signed one-tap *Acknowledge* link and starts a Step Functions escalation: wait N min → re-alert primary → wait N min → alert backup.
7. The full timeline is stored in DynamoDB and shown live in the app.

**Every alert shows:** data last updated, confidence badge, "why you got this" (top factors), "suggested actions" (never medical advice), disclaimer, and "In an emergency call 112".

**Demo mode:** *Simulate cold wave tonight* injects a synthetic severe forecast (3 °C, AQI 340, dense fog), runs the real scorer and agent, sends a real email, and shows the escalation timeline live (ack timeout 1 min). *Quiet night* shows the agent choosing SILENT and explaining why. All simulated data is labelled **SIMULATED**.

## 4. Architecture

```mermaid
flowchart LR
  subgraph Client
    U[Priya's browser<br/>Next.js static export<br/>AWS Amplify Hosting]
  end
  U -->|HTTPS| APIGW[API Gateway<br/>HTTP API]
  APIGW --> API[Lambda: api<br/>Python]
  SCH[EventBridge Scheduler<br/>rate 3 hours] --> CHK
  API -->|on-demand / simulate| CHK[Lambda: checker<br/>Python + Strands Agents]
  CHK --> OM[(Open-Meteo<br/>Forecast + Air Quality)]
  CHK -->|score_risk| SCORE[[Deterministic scorer<br/>pure function + tests]]
  CHK -->|Converse| BR[Amazon Bedrock<br/>small model]
  CHK -.->|Bedrock fails / timeout| RULES[[Rule-based fallback<br/>+ template message]]
  CHK --> DDB[(DynamoDB<br/>single table)]
  API --> DDB
  CHK -->|ESCALATE| SFN[Step Functions<br/>escalation: wait → re-alert → backup]
  SFN --> ESC[Lambda: escalator]
  ESC --> DDB
  CHK --> SES[Amazon SES]
  ESC --> SES
  SES --> M[Primary / backup contact email]
  M -->|Acknowledge link<br/>HMAC-signed token| APIGW
  SM[Secrets Manager<br/>ack signing key] --> API
  SSM[SSM Parameter Store<br/>runtime config] --> CHK
```

**Why Step Functions for escalation (change from the brief):** the brief allowed either. A Wait state fires at exactly N seconds, so demo mode (1 min) is crisp. A one-time Scheduler schedule can fire up to a minute late. It also gives a visual execution history. EventBridge Scheduler is still used for the recurring 3h check.

**Why a static-export Next.js app (change from the brief):** Amplify Hosting can host a static export with zero SSR infrastructure, and I can deploy it from the CLI without waiting for the GitHub connection. All data comes from the API, so SSR is not needed. The GitHub connect remains available for CI/CD.

**Bedrock model:** see section 7. It is configurable through SSM.

## 5. DynamoDB single-table design (`SardiSaathi`, on-demand)

| Entity | PK | SK | Notes |
|---|---|---|---|
| Parent | `OWNER#<ownerId>` | `PARENT#<parentId>` | profile, contacts, lat/lon. Lists a family's parents with one Query. |
| Parent (by id) | `PARENT#<parentId>` | `META` | copy for direct lookup by the checker and agent tools |
| ForecastSnapshot | `PARENT#<parentId>` | `SNAP#<isoTs>` | normalised weather + AQI, `fetchedAt`, `simulated` flag |
| Decision | `PARENT#<parentId>` | `DEC#<isoTs>` | score, factors, confidence, decision, path (`agent`/`fallback`), message, reasoning |
| Alert | `PARENT#<parentId>` | `ALERT#<isoTs>#<alertId>` | summary row used for alert history and fatigue checks |
| Escalation | `ALERT#<alertId>` | `META` | status (`PENDING`/`ACKED`/`BACKUP_ALERTED`), SFN execution arn |
| Escalation event | `ALERT#<alertId>` | `EVT#<isoTs>#<n>` | the full timeline |
| Weather cache | `CACHE#<lat2>,<lon2>` | `WEATHER` | raw Open-Meteo payload, `fetchedAt`, `ttl` (3h). Also the staleness source. |

The cache key rounds to 2 decimals (about 1 km), so parents in the same city share one upstream call. This respects Open-Meteo's free-tier limits.

## 6. Scoring weights

The score is `min(100, Σ weighted components + CO risk)`. The code in `backend/sardi/scorer.py` is the source of truth, and the unit tests pin these numbers.

**Environmental points (before person factors)**

| Component | Input | Points |
|---|---|---|
| Cold | tonight min temp °C | ≤0: 40 · ≤3: 34 · ≤5: 27 · ≤8: 18 · ≤12: 9 · ≤15: 3 · else 0 |
| Wind chill | min apparent temp °C | ≤0: 15 · ≤3: 11 · ≤6: 7 · ≤10: 3 · else 0 |
| Air quality | Indian AQI (CPCB) | >400: 30 · >300: 24 · >200: 15 · >100: 6 · else 0 |
| Fog | min visibility m | <200: 12 · <500: 9 · <1000: 6 · <2000: 3 · else 0 |

**Person multipliers**

| Factor | Applies to | Multiplier |
|---|---|---|
| Age ≥80 / ≥70 / ≥60 | all environmental points | ×1.25 / ×1.15 / ×1.08 |
| Heart condition | cold, wind chill | ×1.30 |
| High BP | cold, wind chill | ×1.20 |
| Arthritis | cold, wind chill | ×1.15 |
| Diabetes | cold, wind chill | ×1.10 (cold components capped at ×1.6 combined) |
| Asthma | AQI | ×1.70 |
| Heart condition | AQI | ×1.25 (AQI capped at ×2.0 combined) |

**Carbon-monoxide risk (additive points)**

`base × cold_factor × ventilation × medical`

- Base: coal sigdi/angithi 25 · gas heater 12 · electric heater 3 · none 0.
- `cold_factor = clamp((15 − min_temp)/12, 0.3, 1.0)`. People heat more on colder nights.
- Ventilation: poor ×1.3, good ×0.5.
- Medical: asthma or heart ×1.2.
- If heating is not "none" and the night is above 20 °C, CO risk is 0.

**Bands:** <25 LOW · 25–49 MODERATE · 50–69 HIGH · ≥70 SEVERE.

**Data confidence (high / medium / low)**

- Staleness of `fetchedAt` vs now: >3h → at most MEDIUM · >6h → LOW (>12h → LOW).
- Missing core fields (temp, apparent temp, wind, visibility, PM2.5, PM10): 1 missing → MEDIUM, 2 or more → LOW.
- Source disagreement: two forecast models (`best_match` and ECMWF) differ by >4 °C on tonight's min → MEDIUM. If they differ by >8 °C → LOW.
- Confidence is the minimum across these checks.

## 7. The agent (Strands Agents, Python)

Tools: `get_profile`, `get_forecast`, `get_alert_history`, `score_risk`, `record_decision`.

Policy, enforced in the prompt **and** validated in code after the agent answers:

- Low risk (<25) → SILENT.
- Don't repeat a NUDGE for the same primary condition within 12h → SILENT.
- Low-confidence data → SILENT, unless the score is SEVERE (≥70). Then NUDGE and say the data is uncertain.
- SEVERE with a CO factor, or an elderly parent with asthma/heart and AQI > 300 → ESCALATE.
- The message is short, specific, warm, and framed as "suggested actions". It is English with an optional Hindi line.

A post-check guards the LLM: it may not choose SILENT when the score is ≥70 on high confidence, and it cannot escalate at a score <50. A violation falls back to the rules.

**Fallback:** on any Bedrock error, throttle, or timeout (hard 20s budget), use `rules.decide()` and the `templates.render()` message. The decision row stores `path: "agent" | "fallback"` and a `fallbackReason`.

**Model:** default is an Amazon Nova Lite or Claude Haiku inference profile, whichever is invokable in the account. This gets verified at deploy time and the exact ID is reported to you. Region: ap-south-1 if available, else us-east-1.

## 8. Repo layout

```
sardi-saathi/
  PLAN.md README.md WRITEUP.md DEMO_SCRIPT.md
  infra/        # AWS CDK (TypeScript): table, lambdas, API, scheduler, SFN, SES, budget
  backend/
    sardi/      # aqi.py scorer.py rules.py templates.py openmeteo.py db.py agent.py ...
    handlers/   # api.py checker.py escalator.py
    tests/
  web/          # Next.js (static export) + Tailwind
  scripts/      # deploy, seed, package
```

## 9. Schedule (IST) and cut lines

| By | Milestone | Cut if late |
|---|---|---|
| 02:00 | PLAN.md | – |
| 04:00 | Repo, CDK, hello Lambda, Amplify site | Skip Amplify GitHub connect, deploy by CLI |
| 07:00 | Add-parent → DynamoDB, Open-Meteo, Indian AQI | – |
| 11:00 | Scorer + tests, Strands agent, fallback | Ship fallback + agent without fancy tools |
| 14:00 | SES alerts, ack link, escalation | Drop reminder step, keep backup alert |
| 17:00 | Demo mode, seed, UI polish | Cut parent-edit |
| 18:00 | **Full demo works on deployed URL. Freeze.** | – |
| 20:00 | Bug fixes + README / WRITEUP / DEMO_SCRIPT | – |
| 20:00–23:30 | Reserved for the owner to record and submit | – |

**Out of scope (stretch):** SMS (India DLT/sender-ID registration), WhatsApp, Hindi voice call, CO-sensor integration, user login.

**Budget guard:** serverless only. An AWS Budgets alert at $20 is created first. Estimated spend for the demo: well under $5.

## 10. Safety framing

Not a medical device. The app offers "suggested actions" only. Every alert carries: "In an emergency call 112."
