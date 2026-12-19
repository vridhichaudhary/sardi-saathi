# Demo script: 2:45

**URL:** https://main.d1hta6tfm8twg3.amplifyapp.com
**Before recording:** open the dashboard once and click *Load demo family* (use your verified emails). Have your inbox
open in a second window with the two verified addresses (primary and `+backup`). Use a phone-width or desktop window, whichever
you prefer. Record in a quiet room. If you want a clean timeline, delete any old parents with the *Remove this parent* link.

| Time | On screen | Say |
|---|---|---|
| **0:00–0:10** Hook | Landing page. Hold on "The best alert is often no alert." | "Every winter, Kamla, 68, in Lucknow, burns a coal sigdi in a closed room. Her daughter Priya is in Bengaluru, and finds out afterwards." |
| **0:10–0:30** Add parent | **Add parent** form: name, city (click *Find*), age, tick Asthma and High BP, Heating: Coal, Ventilated: No, primary and backup contacts. Submit. (Or click *Load demo family* to be faster.) | "Priya adds her mother in thirty seconds: city, conditions, how she heats, and a backup contact. That is all Sardi Saathi needs." |
| **0:30–0:55** Quiet night | Open Kamla → **😴 Quiet night**. Show the SILENT card: "Staying quiet is the right call", the reason, the *AI agent* badge, confidence badge, "Data last updated". | "First, a mild night. The agent reads the forecast, scores the risk, and decides to say nothing, and it tells Priya why. Staying silent is the core idea: if we alert every night, Priya mutes us." |
| **0:55–1:10** Fatigue (optional, cut if long) | **🌫️ Moderate night**, run twice. First: NUDGE. Second: SILENT with "a nudge was sent 4 minutes ago". | "A moderate night gets one nudge. Run it again and the agent refuses to repeat itself: alert-fatigue protection." |
| **1:10–1:35** Cold wave | **🥶 Simulate cold wave tonight**. The "agent is deciding…" spinner, then the red ESCALATE card: score 100, "SIMULATED", suggested actions, *Why this score* bars (cold, AQI, carbon monoxide from the sigdi). | "Now a cold wave: 3 degrees, AQI 358, dense fog. The scorer says 100. The agent escalates, and everything is labelled simulated, but the scorer, the agent and the email are real." |
| **1:35–1:55** The email | Switch to the inbox. Open the alert: warm message, Hindi line, **Acknowledge** button, confidence badge, "data last updated", "why you got this", the footer with "call 112". | "Priya gets this: what is happening, what to do, why she got it, how fresh the data is, and one tap to say 'I've got this'." |
| **1:55–2:15** No ack → escalation | Do NOT click. Back on the timeline: the countdown, then *Reminder sent*, then *Backup contact alerted*. Show the `+backup` email arriving. | "Priya is on a flight and doesn't answer. After a minute, a reminder. After another, the backup contact gets the alert. Every step is on the timeline." |
| **2:15–2:35** AWS architecture | Cut to the README architecture diagram (or `docs/` screenshot). Trace: Scheduler → Lambda + Strands → Bedrock → DynamoDB → SES → Step Functions. | "Fully serverless: EventBridge Scheduler every three hours, Lambda running a Strands agent on Amazon Bedrock, DynamoDB for state, SES for email, and Step Functions for the escalation timer. If Bedrock fails, a rule-based fallback takes over, so the system never goes silent." |
| **2:35–2:45** Impact close | Dashboard with the three parents (Lucknow, Delhi, Patna). End on the tagline. | "Sardi Saathi doesn't watch the weather for you. It watches your mother, and only wakes you when it matters." |

## Recording checklist

- [ ] Verified emails (primary and `+backup`) are in the SES sandbox and the demo family is loaded.
- [ ] Run each button once before recording to warm the Lambdas (the first run after idle is slower).
- [ ] To show the ack too: click **Acknowledge** in the email *before* the 1-minute timer ends. The timeline shows *Acknowledged* and the escalation stops.
- [ ] Keep the inbox in view during the escalation so the reminder and backup emails are seen arriving.
- [ ] Say "simulated" out loud once. Judges should see that you label demo data honestly.
- [ ] The *Check now with live Open-Meteo data* button shows the real path if you have 10 spare seconds.

## If something goes wrong

- Spinner longer than ~25 seconds: the agent is cold-starting. Wait once, and re-run if it errors.
- No email: check spam, or confirm both addresses show *Verified* in the SES console (ap-south-1).
- Model access issue: the decision card will show the **Rule-based fallback** badge. That is still a valid demo of the "never silent" guarantee.
