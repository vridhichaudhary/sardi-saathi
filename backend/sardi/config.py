"""Load runtime config from SSM Parameter Store (/sardi/*) into os.environ, once per cold start."""
import os

_loaded = False


def load():
    global _loaded
    if _loaded or not os.environ.get("CONFIG_PREFIX"):
        return
    _loaded = True
    try:
        import boto3
        ssm = boto3.client("ssm")
        prefix = os.environ["CONFIG_PREFIX"]
        token = None
        while True:
            kw = {"Path": prefix, "WithDecryption": False, **({"NextToken": token} if token else {})}
            r = ssm.get_parameters_by_path(**kw)
            for p in r["Parameters"]:
                os.environ.setdefault(p["Name"].rsplit("/", 1)[-1], p["Value"])
            token = r.get("NextToken")
            if not token:
                break
    except Exception as e:  # noqa: BLE001 - config is best-effort; env vars may already be set
        print(f"config load failed: {e}")
