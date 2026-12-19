"""Lambda: HTTP API (API Gateway v2 payload)."""
import json
import os
import re
import traceback

from sardi import config

config.load()

from sardi import db, openmeteo, tokens
from sardi.seed import demo_parents

CONDITIONS = {"asthma", "bp", "heart", "arthritis", "diabetes"}
HEATING = {"coal", "gas", "electric", "none"}
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class HttpError(Exception):
    def __init__(self, status, msg):
        self.status, self.msg = status, msg


def resp(status, body, ctype="application/json"):
    return {"statusCode": status, "headers": {"content-type": ctype, "cache-control": "no-store"},
            "body": body if isinstance(body, str) else json.dumps(body)}


def owner_of(event):
    o = (event.get("headers") or {}).get("x-owner-id", "")
    if not re.fullmatch(r"[A-Za-z0-9_-]{6,64}", o):
        raise HttpError(400, "missing or invalid x-owner-id")
    return o


def body_of(event):
    try:
        return json.loads(event.get("body") or "{}")
    except json.JSONDecodeError:
        raise HttpError(400, "invalid JSON")


def clean_contact(c, label, required):
    c = c or {}
    name, email = str(c.get("name", "")).strip()[:60], str(c.get("email", "")).strip()[:120]
    if not name and not email and not required:
        return None
    if not name or not EMAIL.match(email):
        raise HttpError(400, f"{label} contact needs a name and a valid email")
    return {"name": name, "email": email, "relation": str(c.get("relation", ""))[:60]}


def clean_parent(b):
    name = str(b.get("name", "")).strip()[:60]
    if not name:
        raise HttpError(400, "name is required")
    try:
        age = int(b.get("age"))
        lat, lon = float(b.get("lat")), float(b.get("lon"))
    except (TypeError, ValueError):
        raise HttpError(400, "age, lat and lon must be numbers (pick a city from the search)")
    if not 18 <= age <= 120:
        raise HttpError(400, "age must be between 18 and 120")
    if b.get("heating") not in HEATING:
        raise HttpError(400, "heating must be coal, gas, electric or none")
    return {"name": name, "city": str(b.get("city", ""))[:60], "state": str(b.get("state", ""))[:60],
            "lat": round(lat, 4), "lon": round(lon, 4), "age": age,
            "conditions": sorted(set(c for c in b.get("conditions", []) if c in CONDITIONS)),
            "heating": b["heating"], "ventilated": bool(b.get("ventilated", True)),
            "primary": clean_contact(b.get("primary"), "primary", True),
            "backup": clean_contact(b.get("backup"), "backup", False)}


def owned_parent(event, pid):
    p = db.get_parent(pid)
    if not p or p.get("owner") != owner_of(event):
        raise HttpError(404, "parent not found")
    return p


def lambda_invoke_checker(payload):
    import boto3
    boto3.client("lambda").invoke(FunctionName=os.environ["CHECKER_FN"], InvocationType="Event",
                                  Payload=json.dumps(payload).encode())


def start_run(pid, **kw):
    rid = db.new_id()
    db.put_run(rid, parent_id=pid, status="queued", started_at=db.now_iso())
    lambda_invoke_checker({"parentId": pid, "runId": rid, **kw})
    return rid


def strip_parent(p):
    return {k: v for k, v in p.items() if k not in ("PK", "SK", "type")}


def parent_view(p):
    pid = p["id"]
    decs = db.list_decisions(pid, 12)
    alerts = db.list_alerts(pid, 12)
    snaps = db.query(f"PARENT#{pid}", "SNAP#", 1)
    return {"parent": strip_parent(p), "latest_decision": decs[0] if decs else None, "decisions": decs,
            "alerts": alerts, "latest_snapshot": snaps[0] if snaps else None}


def route(event):
    method = event["requestContext"]["http"]["method"]
    path = event["rawPath"]
    if method == "OPTIONS":  # CORS preflight (headers are added by API Gateway)
        return {"statusCode": 204, "body": ""}
    qs = event.get("queryStringParameters") or {}
    if path == "/health":
        return resp(200, {"ok": True})
    if path == "/geocode" and method == "GET":
        g = openmeteo.geocode(qs.get("q", "").strip()) if qs.get("q") else None
        return resp(200 if g else 404, g or {"error": "city not found"})
    if path == "/parents" and method == "GET":
        owner = owner_of(event)
        out = []
        for p in db.list_parents(owner):
            decs = db.list_decisions(p["id"], 1)
            alerts = db.list_alerts(p["id"], 1)
            out.append({**strip_parent(p), "latest_decision": decs[0] if decs else None,
                        "latest_alert": alerts[0] if alerts else None})
        return resp(200, {"parents": out})
    if path == "/parents" and method == "POST":
        p = db.save_parent(owner_of(event), clean_parent(body_of(event)))
        return resp(201, strip_parent(p))
    if path == "/seed" and method == "POST":
        owner = owner_of(event)
        b = body_of(event)
        pe = (b.get("primaryEmail") or os.environ.get("DEMO_PRIMARY_EMAIL", "")).strip()
        be = (b.get("backupEmail") or os.environ.get("DEMO_BACKUP_EMAIL", "") or pe).strip()
        if not EMAIL.match(pe) or not EMAIL.match(be):
            raise HttpError(400, "provide valid primaryEmail and backupEmail (verified in SES while in sandbox)")
        have = {p["name"] for p in db.list_parents(owner)}
        made = [strip_parent(db.save_parent(owner, p)) for p in demo_parents(pe, be) if p["name"] not in have]
        return resp(201, {"created": made})
    m = re.fullmatch(r"/parents/([a-f0-9]+)", path)
    if m:
        p = owned_parent(event, m.group(1))
        if method == "GET":
            return resp(200, parent_view(p))
        if method == "DELETE":
            db.delete_parent(p["owner"], p["id"])
            return resp(200, {"deleted": True})
    m = re.fullmatch(r"/parents/([a-f0-9]+)/(check|simulate)", path)
    if m and method == "POST":
        p = owned_parent(event, m.group(1))
        if m.group(2) == "check":
            return resp(202, {"runId": start_run(p["id"], mode="manual")})
        kind = body_of(event).get("kind")
        if kind not in ("cold_wave", "quiet", "moderate"):
            raise HttpError(400, "kind must be cold_wave, quiet or moderate")
        return resp(202, {"runId": start_run(p["id"], mode="simulate", simulation=kind)})
    m = re.fullmatch(r"/runs/([a-f0-9]+)", path)
    if m and method == "GET":
        r = db.get_run(m.group(1))
        if not r:
            raise HttpError(404, "run not found")
        return resp(200, strip_parent(r))
    m = re.fullmatch(r"/alerts/([a-f0-9]+)", path)
    if m and method == "GET":
        a = db.get_alert(m.group(1))
        if not a:
            raise HttpError(404, "alert not found")
        par = db.get_parent(a["parent_id"]) or {}
        # alert id is an unguessable 12-hex capability; expose only what the timeline view needs
        return resp(200, {"alert": strip_parent(a), "timeline": [strip_parent(e) for e in db.timeline(a["id"])],
                          "parent": {"id": par.get("id"), "name": par.get("name"), "city": par.get("city")}})
    if path == "/ack":
        token = (qs.get("t") if method == "GET" else body_of(event).get("token")) or ""
        aid = tokens.verify_token(token)
        if not aid:
            if method == "GET":
                return resp(400, page("This link is invalid or has expired."), "text/html")
            raise HttpError(400, "invalid or expired token")
        a = db.get_alert(aid)
        if not a:
            raise HttpError(404, "alert not found")
        par = db.get_parent(a["parent_id"]) or {}
        if a.get("status") != "ACKED":
            db.update_alert(aid, status="ACKED", acked_at=db.now_iso())
            db.add_event(aid, "ACK_RECEIVED", "Acknowledged with the one-tap link: escalation stopped")
        if method == "GET":
            return resp(200, page(f"Thank you. You have acknowledged the alert for {par.get('name','your parent')}."), "text/html")
        return resp(200, {"acked": True, "alertId": aid, "parentName": par.get("name")})
    raise HttpError(404, "not found")


def page(msg):
    return f"<html><body style='font-family:sans-serif;padding:40px;text-align:center'><h2>{msg}</h2></body></html>"


def handler(event, context):
    try:
        return route(event)
    except HttpError as e:
        return resp(e.status, {"error": e.msg})
    except Exception:  # noqa: BLE001
        traceback.print_exc()
        return resp(500, {"error": "internal error"})
