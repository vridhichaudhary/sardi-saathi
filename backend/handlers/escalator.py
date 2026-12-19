"""Lambda invoked by the Step Functions escalation state machine."""
from sardi import config

config.load()

from sardi import alerts, db, tokens


def _send(parent, alert, contact, kind, label):
    if not contact or not contact.get("email"):
        db.add_event(alert["id"], "EMAIL_FAILED", f"No {label} contact email on file")
        return
    token = tokens.make_token(alert["id"])
    r = alerts.send_email(contact["email"], alerts.build_email(parent, alert, token, kind, contact.get("name", "")))
    ok = r["ok"]
    ev = {"reminder": "REMINDER_SENT_PRIMARY", "backup": "BACKUP_ALERTED"}[kind]
    db.add_event(alert["id"], ev if ok else "EMAIL_FAILED",
                 (f"Reminder emailed to {contact.get('name','primary')} <{contact['email']}>" if kind == "reminder"
                  else f"Backup contact {contact.get('name','')} <{contact['email']}> alerted") if ok
                 else f"{label} email failed: {r['error']}")


def handler(event, context):
    action, aid = event["action"], event["alertId"]
    alert = db.get_alert(aid)
    if not alert:
        return {"acked": True, "note": "alert missing"}
    if alert.get("status") == "ACKED":
        return {"acked": True}
    parent = db.get_parent(alert["parent_id"]) or {}
    if action == "remind":
        db.add_event(aid, "NO_ACK_REMINDING", "Not acknowledged in time: re-alerting the primary contact")
        _send(parent, alert, parent.get("primary"), "reminder", "primary")
        db.update_alert(aid, status="REMINDED")
    elif action == "backup":
        db.add_event(aid, "NO_ACK_BACKUP", "Still not acknowledged: alerting the backup contact")
        _send(parent, alert, parent.get("backup"), "backup", "backup")
        db.update_alert(aid, status="BACKUP_ALERTED")
    return {"acked": False}
