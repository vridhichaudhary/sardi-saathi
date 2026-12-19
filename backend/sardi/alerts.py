"""Alert emails (SES) with confidence badge, data freshness, 'why you got this' and one-tap acknowledge."""
from __future__ import annotations

import html
import os
from datetime import datetime, timedelta, timezone

from .templates import DISCLAIMER

IST = timezone(timedelta(hours=5, minutes=30))
BADGE = {"high": ("#1f7a4d", "High confidence"), "medium": ("#b7791f", "Medium confidence"),
         "low": ("#b83232", "Low confidence")}


def fmt_ist(iso: str | None) -> str:
    if not iso:
        return "unknown"
    d = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return d.astimezone(IST).strftime("%d %b, %I:%M %p IST")


def ack_url(token: str) -> str:
    web = os.environ.get("WEB_URL", "").rstrip("/")
    if web:
        return f"{web}/ack/?t={token}"
    return f"{os.environ['API_URL'].rstrip('/')}/ack?t={token}"


def build_email(parent: dict, alert: dict, token: str | None, kind: str = "alert", to_name: str = "") -> dict:
    """kind: alert | reminder | backup. Returns {subject, html, text}."""
    name = parent["name"]
    sim = alert.get("simulated")
    sev = alert["decision"] == "ESCALATE"
    prefix = {"alert": "", "reminder": "REMINDER: ", "backup": "Please check on " + name + ": "}[kind]
    subject = f"{'[SIMULATED] ' if sim else ''}{prefix}{'Urgent: ' if sev and kind == 'alert' else ''}" \
              f"Cold night risk for {name} in {parent.get('city', '')}"
    color, conf_label = BADGE.get(alert["confidence"], BADGE["medium"])
    factors = alert.get("factors", [])[:3]
    why = "".join(f"<li><b>{html.escape(f['label'])}</b>: {html.escape(f['detail'])} "
                  f"<span style='color:#7a6a5f'>(+{f['points']:.0f} pts{'; ' + html.escape(', '.join(f.get('notes', []))) if f.get('notes') else ''})</span></li>"
                  for f in factors)
    why_txt = "\n".join(f"  - {f['label']}: {f['detail']} (+{f['points']:.0f})" for f in factors)
    hi = alert.get("message_hi") or ""
    acts = alert.get("actions") or []
    acts_html = ("<h4 style='margin:18px 0 6px'>Suggested actions</h4><ul style='margin:0;padding-left:18px'>"
                 + "".join(f"<li>{html.escape(a)}</li>" for a in acts) + "</ul>") if acts else ""
    acts_txt = ("Suggested actions:\n" + "\n".join(f"  - {a}" for a in acts) + "\n") if acts else ""
    greeting = f"Hi {to_name}," if to_name else "Hi,"
    if kind == "backup":
        intro = (f"{greeting} we could not reach {name}'s primary contact in time. "
                 f"You are listed as the backup contact. Please check on {name} now.")
    elif kind == "reminder":
        intro = f"{greeting} this is a reminder. Nobody has acknowledged the alert for {name} yet."
    else:
        intro = greeting
    button = ""
    btn_txt = ""
    if token and sev or token and kind != "alert":
        url = ack_url(token)
        button = (f"<p style='margin:20px 0'><a href='{html.escape(url)}' style='background:#b4491f;color:#fff;"
                  f"padding:14px 22px;border-radius:10px;text-decoration:none;font-weight:700;font-size:17px'>"
                  f"I've got this - Acknowledge</a></p>")
        btn_txt = f"\nAcknowledge (one tap): {url}\n"
    sim_banner = ("<div style='background:#fff3cd;border:1px solid #e0b100;padding:8px 12px;border-radius:8px;"
                  "margin-bottom:12px'><b>SIMULATED</b> - demo data, not a real forecast.</div>") if sim else ""
    html_body = f"""<div style="font-family:Georgia,'Segoe UI',sans-serif;max-width:560px;margin:auto;color:#2b1d14;
background:#fffaf3;padding:22px;border-radius:14px;border:1px solid #ecd9c3">
{sim_banner}
<h2 style="margin:0 0 4px;color:#7a2e12">{'Urgent: ' if sev else ''}{html.escape(name)} - {html.escape(parent.get('city',''))}</h2>
<div style="margin-bottom:12px"><span style="background:{color};color:#fff;padding:3px 10px;border-radius:99px;font-size:13px">{conf_label}</span>
 <span style="margin-left:8px;color:#7a6a5f;font-size:13px">Risk {alert['score']}/100 ({alert['band']})</span></div>
<p>{html.escape(intro)}</p>
<p style="font-size:17px;line-height:1.5">{html.escape(alert['message'])}</p>
{f'<p style="font-size:17px">{html.escape(hi)}</p>' if hi else ''}
{acts_html}
{button}
<h4 style="margin:18px 0 6px">Why you got this</h4><ul style="margin:0;padding-left:18px">{why}</ul>
<p style="color:#7a6a5f;font-size:13px;margin-top:14px">Data last updated: <b>{fmt_ist(alert.get('data_updated_at'))}</b>
{' (SIMULATED)' if sim else ''}. These are suggested actions, not medical advice.</p>
<hr style="border:none;border-top:1px solid #ecd9c3"><p style="font-size:12px;color:#7a6a5f">{html.escape(DISCLAIMER)}</p></div>"""
    text = (f"{'[SIMULATED] ' if sim else ''}{subject}\n\n{intro}\n\n{alert['message']}\n{hi}\n{acts_txt}{btn_txt}\n"
            f"Confidence: {conf_label}. Risk {alert['score']}/100 ({alert['band']}).\nWhy you got this:\n{why_txt}\n\n"
            f"Data last updated: {fmt_ist(alert.get('data_updated_at'))}\n\n{DISCLAIMER}\n")
    return {"subject": subject, "html": html_body, "text": text}


def send_email(to: str, mail: dict) -> dict:
    """Send via SES. Never raises: returns {ok, id|error} so the in-app timeline can record it."""
    try:
        import boto3
        ses = boto3.client("sesv2", region_name=os.environ.get("SES_REGION", os.environ.get("AWS_REGION")))
        r = ses.send_email(
            FromEmailAddress=os.environ["SENDER_EMAIL"],
            Destination={"ToAddresses": [to]},
            Content={"Simple": {"Subject": {"Data": mail["subject"], "Charset": "UTF-8"},
                                "Body": {"Html": {"Data": mail["html"], "Charset": "UTF-8"},
                                         "Text": {"Data": mail["text"], "Charset": "UTF-8"}}}})
        return {"ok": True, "id": r["MessageId"]}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "error": f"{type(e).__name__}: {str(e)[:160]}"}
