"""Lambda: runs checks. Invoked by EventBridge Scheduler (all parents) or by the API (one parent, async)."""
from sardi import config

config.load()

from sardi import db, pipeline


def handler(event, context):
    if event.get("parentId"):
        return pipeline.run_check(event["parentId"], mode=event.get("mode", "manual"),
                                  sim_kind=event.get("simulation"), run_id=event.get("runId"))
    results = []
    for p in db.all_parents():
        try:
            results.append({"parent": p["id"], **pipeline.run_check(p["id"], mode="scheduled")})
        except Exception as e:  # noqa: BLE001 - one parent failing must not stop the others
            print(f"check failed for {p['id']}: {e}")
            results.append({"parent": p["id"], "error": str(e)[:200]})
    return results
