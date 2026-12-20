# 🔥 Sardi Saathi

**A cold-wave and smoke safety agent for elderly parents who live alone.**
*The best alert is often no alert.*

Built for the AWS **Winter Hacks** hackathon (WeMakeDevs × AWS Builder Center).

- **Live demo:** https://main.d1hta6tfm8twg3.amplifyapp.com
- **Docs:** [PLAN.md](PLAN.md) · [WRITEUP.md](WRITEUP.md) · [DEMO_SCRIPT.md](DEMO_SCRIPT.md)

## The problem

Every winter, cold waves and smog hit elderly people hardest in Delhi, UP, Punjab and Bihar. Many burn a coal
*angithi/sigdi* or run a heater in a closed room, which is a real carbon-monoxide risk. Their children live in other
cities and find out only afterwards.

**Persona:** Priya, 29, a software engineer in Bengaluru. Her mother Kamla, 68, lives alone in Lucknow, has asthma and
high BP, and uses a coal sigdi on cold nights. Priya doesn't want 20 pings a week. She wants **one** message on the night
it matters, and a backup person alerted if she misses it.

## What it does

1. Add a parent: city (geocoded), age, conditions, heating method, ventilation, primary and backup contact.
2. Every 3 hours (and on demand) it pulls tonight's forecast and air quality from Open-Meteo and computes the
   **Indian AQI (CPCB)** from PM2.5 and PM10.
3. **Layer A, deterministic scorer** (pure function, unit-tested): a 0–100 risk score from cold, wind chill, AQI and fog,
   multiplied by person factors (age, conditions, heating × cold night = CO risk, poor ventilation). It also reports the
   contributing factors and a **data confidence** (high / medium / low).
4. **Layer B, Strands agent** on Amazon Bedrock: decides **SILENT / NUDGE / ESCALATE**, reasoning about alert fatigue
   and stale data, and writes a short, warm message. Tools: `get_profile`, `get_forecast`, `get_alert_history`,
   `score_risk`, `record_decision`. Hard guard-rails in code reject decisions that break policy.
5. **Layer C, fallback:** if Bedrock errors or times out, a rule-based decision and template message are used. The
   system never goes silent because the LLM failed. The path used is logged and shown in the UI.
6. **Escalation:** an ESCALATE alert emails a one-tap, HMAC-signed *Acknowledge* link. No ack in N minutes (15, or 1 in
   demo mode) → reminder to the primary → still nothing → alert to the backup. The full timeline is stored in DynamoDB.

Every alert shows the data's last-updated time, a confidence badge, "why you got this" (top factors), **suggested
actions** (never medical advice), a disclaimer, and "In an emergency call 112".

![Dashboard](docs/screenshots/dashboard.jpg)
![Parent detail](docs/screenshots/parent-detail.jpg)
![Agent decision](docs/screenshots/alert-decision.jpg)

## Demo mode (the whole story in 30 seconds)

Open a parent and use the buttons. Simulated data is always labelled **SIMULATED**, but the scorer, the agent, the
emails and the escalation are all real.

| Button | What happens |
|---|---|
| 😴 Quiet night | Mild, clear night. The agent chooses **SILENT** and explains why. |
| 🥶 Simulate cold wave tonight | 3°C, AQI ~358, dense fog. The agent **ESCALATEs**, a real email goes out, and the timeline runs live (1-minute ack timeout). |
| 🌫️ Moderate night (run twice) | First run **NUDGEs**. The second run stays **SILENT**: alert-fatigue protection. |

## Architecture

```mermaid
flowchart LR
  U[Browser<br/>Next.js static export<br/>AWS Amplify Hosting] -->|HTTPS| APIGW[API Gateway HTTP API]
  APIGW --> API[Lambda: api]
  SCH[EventBridge Scheduler<br/>rate 3 hours] --> CHK
  API -->|async invoke| CHK[Lambda: checker<br/>Strands Agents]
  CHK --> OM[(Open-Meteo<br/>forecast + air quality)]
  CHK -->|score_risk| SCORE[[Deterministic scorer]]
  CHK -->|Converse| BR[Amazon Bedrock<br/>Nova Pro]
  CHK -.->|error / timeout| RULES[[Rule-based fallback]]
  CHK --> DDB[(DynamoDB single table)]
  API --> DDB
  CHK -->|ESCALATE| SFN[Step Functions<br/>wait, remind, backup]
  SFN --> ESC[Lambda: escalator] --> DDB
  CHK --> SES[Amazon SES]
  ESC --> SES --> M[Primary / backup contact]
  M -->|signed ack link| U
  SM[Secrets Manager<br/>ack signing key] --> API
  SSM[SSM Parameter Store<br/>runtime config] --> CHK
```

### AWS services and why

| Service | Why |
|---|---|
| **Amazon Bedrock** (Nova Pro) via **Strands Agents** | The decision-maker. Tool use + policy prompt for SILENT/NUDGE/ESCALATE and the warm message. Cheap and available in ap-south-1. |
| **Lambda** (Python 3.12, arm64) | Three least-privilege functions: `api`, `checker` (scorer + agent + alerts), `escalator`. |
| **API Gateway** (HTTP API) | The web app's API and the acknowledge endpoint. Throttled to 15 req/s as a cost guard. |
| **DynamoDB** (single table, on-demand) | Parents, snapshots, decisions, alerts, escalation timeline, and the Open-Meteo cache (also the staleness source). |
| **EventBridge Scheduler** | The recurring 3-hour check. |
| **Step Functions** | Escalation: Wait → remind primary → Wait → alert backup. A Wait state fires on time, so the 1-minute demo is crisp. |
| **SES** | Rich personalised alert emails with the ack button. |
| **Amplify Hosting** | Serves the static Next.js app. |
| **SSM Parameter Store** | Runtime config (`/sardi/*`: model ID, sender, ack minutes) editable without a redeploy. |
| **Secrets Manager** | HMAC key for acknowledge tokens. |
| **CDK (TypeScript)** | One command deploys everything. |

### DynamoDB key design (table `SardiSaathi`)

| Entity | PK | SK |
|---|---|---|
| Parent (by family) | `OWNER#<id>` | `PARENT#<id>` |
| Parent (by id) | `PARENT#<id>` | `META` |
| ForecastSnapshot | `PARENT#<id>` | `SNAP#<ts>` |
| Decision | `PARENT#<id>` | `DEC#<ts>#<id>` |
| Alert | `PARENT#<id>` and `ALERT#<id>` | `ALERT#<ts>#<id>` and `META` |
| Escalation event | `ALERT#<id>` | `EVT#<ts>` |
| Weather cache | `CACHE#<lat2>,<lon2>` | `WEATHER` |

## Scoring in one table

`score = min(100, Σ weighted environment points + CO risk)`, with the full weights in [PLAN.md](PLAN.md#6-scoring-weights).
Bands: <25 LOW · 25–49 MODERATE · 50–69 HIGH · ≥70 SEVERE. Confidence drops when data is more than 3h old (low past 6h),
when core fields are missing, or when two forecast models (best-match and ECMWF) disagree on tonight's low by more than 4°C.

## Run it yourself

**Prerequisites:** Node 20+, Python 3.12+, AWS CLI configured (`aws configure`), region `ap-south-1`.

```bash
# tests (no AWS needed)
cd backend && python3 -m venv .venv && .venv/bin/pip install pytest strands-agents boto3 && .venv/bin/python -m pytest

# web, locally against a deployed API
cd web && echo "NEXT_PUBLIC_API_URL=https://<your-api>.execute-api.ap-south-1.amazonaws.com" > .env.local && npm i && npm run dev
```

## Deploy

1. In the SES console (ap-south-1) verify your sender and contact emails. Run `scripts/ses-verify.sh a@x.com b@x.com` to
   start verification. SES sandbox only delivers to verified addresses.
2. In Bedrock, confirm the model is invokable: `aws bedrock-runtime converse --region ap-south-1 --model-id apac.amazon.nova-pro-v1:0 ...`
3. Optional: `scripts/budget.sh you@x.com` creates a $20 budget alert.
4. Deploy everything (layer → CDK backend → web build → Amplify):

```bash
SENDER_EMAIL=you@example.com PRIMARY_EMAIL=you@example.com BACKUP_EMAIL=you+backup@example.com scripts/deploy.sh
```

To change the model later without a redeploy: `aws ssm put-parameter --name /sardi/BEDROCK_MODEL_ID --value <id> --overwrite`.
To connect GitHub to Amplify for CI/CD, use the console (`amplify.yml` is included). To tear down: `cd infra && npx cdk destroy`.

## Cost estimate

Serverless only: no EC2, RDS or NAT gateway. For a demo: Lambda, DynamoDB, API Gateway, Step Functions and Scheduler fall
in or near the free tier. Bedrock Nova Pro costs well under a cent per agent run (about 24 runs a day for 3 parents).
Secrets Manager is about $0.40 a month. **Expected total: a few dollars at most.**

## Security and privacy

- No secrets in the repo. Runtime config lives in SSM, and the signing key in Secrets Manager.
- Least-privilege IAM per Lambda. Only the checker can call Bedrock, and only the API can invoke the checker.
- Acknowledge links are HMAC-SHA256 signed, expire in 7 days, and can only acknowledge one alert.
- A family is identified by a random id in the browser (no login in this hackathon build).

## Limitations

- **Not a medical device.** Alerts are suggested actions from weather and air-quality data, not medical advice.
- **Data patchiness:** Open-Meteo's air quality is a model, not a street-level sensor, and coverage varies by city. We
  show data age and confidence, and stay quiet or hedge when it is weak.
- **Email only.** SMS in India needs DLT/sender-ID registration. SES is in sandbox, so only verified addresses receive mail.
- **No user accounts.** Anyone with the link can use the demo. Alerts for an acknowledged escalation are keyed by an unguessable id.
- **CO risk is inferred** from heating method, ventilation and temperature. There is no sensor. Electric heaters emit no CO, so they are scored as a separate "room-heater risk" and never counted as CO.

## Repo layout

```
backend/   Python: aqi, scorer, rules, templates, agent, pipeline, handlers (36 unit tests)
infra/     AWS CDK (TypeScript)
web/       Next.js (static export) + Tailwind
scripts/   deploy, layer build, SES verify, budget
docs/      screenshots
```
