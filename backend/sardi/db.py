"""DynamoDB single-table access (see PLAN.md section 5)."""
from __future__ import annotations

import json
import os
import uuid
from datetime import datetime, timezone
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Key

_table = None


def table():
    global _table
    if _table is None:
        _table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
    return _table


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def new_id() -> str:
    return uuid.uuid4().hex[:12]


def to_ddb(obj):
    return json.loads(json.dumps(obj), parse_float=Decimal)


def from_ddb(obj):
    if isinstance(obj, list):
        return [from_ddb(x) for x in obj]
    if isinstance(obj, dict):
        return {k: from_ddb(v) for k, v in obj.items()}
    if isinstance(obj, Decimal):
        return int(obj) if obj == obj.to_integral_value() else float(obj)
    return obj


def put(item: dict):
    table().put_item(Item=to_ddb(item))


def get(pk: str, sk: str) -> dict | None:
    r = table().get_item(Key={"PK": pk, "SK": sk}).get("Item")
    return from_ddb(r) if r else None


def query(pk: str, prefix: str | None = None, limit: int = 50, newest_first: bool = True) -> list[dict]:
    cond = Key("PK").eq(pk)
    if prefix:
        cond = cond & Key("SK").begins_with(prefix)
    r = table().query(KeyConditionExpression=cond, ScanIndexForward=not newest_first, Limit=limit)
    return [from_ddb(i) for i in r.get("Items", [])]


def update(pk: str, sk: str, **attrs):
    names = {f"#{k}": k for k in attrs}
    vals = {f":{k}": to_ddb(v) for k, v in attrs.items()}
    expr = "SET " + ", ".join(f"#{k} = :{k}" for k in attrs)
    table().update_item(Key={"PK": pk, "SK": sk}, UpdateExpression=expr,
                        ExpressionAttributeNames=names, ExpressionAttributeValues=vals)


# ---- parents -------------------------------------------------------------
def save_parent(owner: str, parent: dict) -> dict:
    pid = parent.get("id") or new_id()
    parent = {**parent, "id": pid, "owner": owner, "created_at": parent.get("created_at") or now_iso()}
    put({"PK": f"OWNER#{owner}", "SK": f"PARENT#{pid}", "type": "Parent", **parent})
    put({"PK": f"PARENT#{pid}", "SK": "META", "type": "Parent", **parent})
    return parent


def list_parents(owner: str) -> list[dict]:
    return query(f"OWNER#{owner}", "PARENT#", limit=100, newest_first=False)


def get_parent(pid: str) -> dict | None:
    return get(f"PARENT#{pid}", "META")


def all_parents() -> list[dict]:
    items, kw = [], {}
    from boto3.dynamodb.conditions import Attr
    while True:
        r = table().scan(FilterExpression=Attr("PK").begins_with("PARENT#") & Attr("SK").eq("META"), **kw)
        items += r.get("Items", [])
        if "LastEvaluatedKey" not in r:
            break
        kw["ExclusiveStartKey"] = r["LastEvaluatedKey"]
    return [from_ddb(i) for i in items]


def delete_parent(owner: str, pid: str):
    table().delete_item(Key={"PK": f"OWNER#{owner}", "SK": f"PARENT#{pid}"})
    table().delete_item(Key={"PK": f"PARENT#{pid}", "SK": "META"})


# ---- weather cache -------------------------------------------------------
def cache_key(lat: float, lon: float) -> str:
    return f"CACHE#{lat:.2f},{lon:.2f}"


def get_cache(lat, lon) -> dict | None:
    return get(cache_key(lat, lon), "WEATHER")


def put_cache(lat, lon, raw: dict, fetched_at: str):
    ttl = int(datetime.now(timezone.utc).timestamp()) + 24 * 3600
    put({"PK": cache_key(lat, lon), "SK": "WEATHER", "raw": raw, "fetched_at": fetched_at, "ttl": ttl})


# ---- snapshots / decisions / alerts -------------------------------------
def put_snapshot(pid: str, snap: dict):
    put({"PK": f"PARENT#{pid}", "SK": f"SNAP#{now_iso()}#{new_id()[:4]}", "type": "ForecastSnapshot", **snap})


def put_decision(pid: str, dec: dict) -> dict:
    dec = {**dec, "id": dec.get("id") or new_id(), "created_at": dec.get("created_at") or now_iso(), "parent_id": pid}
    put({"PK": f"PARENT#{pid}", "SK": f"DEC#{dec['created_at']}#{dec['id']}", "type": "Decision", **dec})
    return dec


def list_decisions(pid: str, limit=20) -> list[dict]:
    return query(f"PARENT#{pid}", "DEC#", limit)


def put_alert(pid: str, alert: dict) -> dict:
    alert = {**alert, "id": alert.get("id") or new_id(), "created_at": alert.get("created_at") or now_iso(),
             "parent_id": pid}
    put({"PK": f"PARENT#{pid}", "SK": f"ALERT#{alert['created_at']}#{alert['id']}", "type": "Alert", **alert})
    put({"PK": f"ALERT#{alert['id']}", "SK": "META", "type": "Alert", **alert})
    return alert


def list_alerts(pid: str, limit=20) -> list[dict]:
    return query(f"PARENT#{pid}", "ALERT#", limit)


def get_alert(alert_id: str) -> dict | None:
    return get(f"ALERT#{alert_id}", "META")


def update_alert(alert_id: str, **attrs):
    update(f"ALERT#{alert_id}", "META", **attrs)


def add_event(alert_id: str, kind: str, detail: str, **extra):
    ts = now_iso()
    put({"PK": f"ALERT#{alert_id}", "SK": f"EVT#{ts}#{new_id()[:4]}", "type": "EscalationEvent",
         "at": ts, "kind": kind, "detail": detail, **extra})


def timeline(alert_id: str) -> list[dict]:
    return query(f"ALERT#{alert_id}", "EVT#", limit=100, newest_first=False)


# ---- runs (async checker invocations) -----------------------------------
def put_run(run_id: str, **attrs):
    ttl = int(datetime.now(timezone.utc).timestamp()) + 86400
    put({"PK": f"RUN#{run_id}", "SK": "META", "type": "Run", "id": run_id, "ttl": ttl, **attrs})


def get_run(run_id: str) -> dict | None:
    return get(f"RUN#{run_id}", "META")
