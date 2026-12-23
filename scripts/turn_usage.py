#!/usr/bin/env python3
"""Tells the site how much the voice relay was used this month (#322), and daily world use every 20 minutes.

    python3 scripts/turn_usage.py              # ask Cloudflare, write it to the site
    python3 scripts/turn_usage.py --dry-run    # print it, change nothing

Voice in rooms passes the sound through Cloudflare's TURN relay when two phones cannot reach each
other directly. It is free up to 1000 GB a month and billed after, and Cloudflare has no cap of its
own, so the site hands out relay credentials only while this month's use is under its cap (Eero's
choice; TURN_CAP in server/api.js) and this check has run within three days. The use is the whole
Cloudflare account's TURN traffic this month (UTC), in and out, which is what the free allowance
counts. Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID (analytics read; on this host in
~/.local/share/ruokalista/cloudflare.env) and the admin key in ~/.local/share/ai-pelit/admin-key.
Run by scripts/systemd/ai-pelit-turn.timer (from origin/main).
"""

import argparse
import json
import math
import os
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

SITE = "https://pelit.vilpponen.fi/"
KEY_FILE = Path.home() / ".local/share/ai-pelit/admin-key"
QUERY = """query($a: String!, $s: Date!) { viewer { accounts(filter: {accountTag: $a}) {
  callsTurnUsageAdaptiveGroups(limit: 10000, filter: {date_geq: $s}) { sum { egressBytes ingressBytes } } } } }"""


def month_bytes(answer: dict) -> int:
    """The month's bytes in and out, from Cloudflare's GraphQL answer."""
    if answer.get("errors"):
        raise RuntimeError(f"cloudflare: {answer['errors']}")
    groups = answer["data"]["viewer"]["accounts"][0]["callsTurnUsageAdaptiveGroups"]
    return sum(int(g["sum"]["egressBytes"] or 0) + int(g["sum"]["ingressBytes"] or 0) for g in groups)


WORLD_QUERY = """query($a: String!, $s: Date!) { viewer { accounts(filter: {accountTag: $a}) {
  durableObjectsInvocationsAdaptiveGroups(limit: 100, filter: {date: $s}) { dimensions { type } sum { requests } }
  durableObjectsPeriodicGroups(limit: 1, filter: {date: $s}) { sum { duration rowsRead rowsWritten inboundWebsocketMsgCount } }
pagesFunctionsInvocationsAdaptiveGroups(limit:1,filter:{date:$s}){sum{requests}}
workersInvocationsAdaptive(limit:1,filter:{date:$s}){sum{requests}}
durableObjectsSqlStorageGroups(limit:100,filter:{date:$s}){dimensions{namespaceId} max{storedBytes}}
} } }"""


def world_usage(answer: dict, now: datetime) -> dict:
    if answer.get("errors"):
        raise RuntimeError("Cloudflare usage unavailable")
    account = answer["data"]["viewer"]["accounts"][0]
    groups = account["durableObjectsInvocationsAdaptiveGroups"]
    periodic = account["durableObjectsPeriodicGroups"]
    if not groups or len(groups) >= 100 or len(periodic) != 1:
        raise RuntimeError("incomplete usage")
    workers = account["workersInvocationsAdaptive"]
    pages = account["pagesFunctionsInvocationsAdaptiveGroups"]
    stored = account["durableObjectsSqlStorageGroups"]
    if len(pages) != 1 or len(workers) != 1 or not 0 < len(stored) < 100:
        raise RuntimeError("incomplete account usage")
    totals = periodic[0]["sum"]
    extra = {"workers": workers[0]["sum"]["requests"] + pages[0]["sum"]["requests"], "reads": totals["rowsRead"],
             "writes": totals["rowsWritten"], "bytes": sum(g["max"]["storedBytes"] for g in stored)}
    counts = [g["sum"]["requests"] for g in groups]
    duration = periodic[0]["sum"]["duration"]
    if any(type(n) not in (int, float) or not math.isfinite(n) or n < 0 for n in [*counts, duration, *extra.values(), totals["inboundWebsocketMsgCount"]]):
        raise RuntimeError("invalid usage")
    requests = sum(g["sum"]["requests"] / (20 if g["dimensions"]["type"] == "hibernation" else 1)
                   for g in groups)
    requests += totals["inboundWebsocketMsgCount"] / 20
    return {**extra, "at": int(now.timestamp()*1000), "requests": math.ceil(requests), "duration": math.ceil(duration)}


def daily_sample(now: datetime) -> dict:
    answer = ask_cloudflare(now.date().isoformat(), WORLD_QUERY)
    if answer.get("errors"):
        raise RuntimeError("Cloudflare usage unavailable")
    account = answer["data"]["viewer"]["accounts"][0]
    # At midnight a successful query can have no rows. Require a working
    # aggregate for the same meters before accepting explicit empty arrays.
    calls = account["durableObjectsInvocationsAdaptiveGroups"]
    usage = account["durableObjectsPeriodicGroups"]
    if (calls == []) != (usage == []):
        raise RuntimeError("partial object usage")
    storage = "durableObjectsSqlStorageGroups"
    if [] in account.values():
        start = (now.date() - timedelta(days=3)).isoformat()
        recent = ask_cloudflare(start, WORLD_QUERY.replace("date:", "date_geq:"))
        world_usage(recent, now)
        if calls == []:
            calls.append({"dimensions": {"type": "fetch"}, "sum": {"requests": 0}})
            usage.append({"sum": dict(duration=0, rowsRead=0, rowsWritten=0, inboundWebsocketMsgCount=0)})
        for key in ("workersInvocationsAdaptive", "pagesFunctionsInvocationsAdaptiveGroups"):
            if account[key] == []:
                account[key] = [{"sum": {"requests": 0}}]
        if account[storage] == []:
            # Retained bytes do not reset at midnight.
            account[storage] = recent["data"]["viewer"]["accounts"][0][storage]
    return world_usage(answer, now)


def ask_cloudflare(month_start: str, query=QUERY) -> dict:
    body = {"query": query, "variables": {"a": os.environ["CLOUDFLARE_ACCOUNT_ID"].strip('"'), "s": month_start}}
    req = urllib.request.Request("https://api.cloudflare.com/client/v4/graphql", data=json.dumps(body).encode(), headers={
        "Authorization": f"Bearer {os.environ['CLOUDFLARE_API_TOKEN'].strip(chr(34))}",
        "Content-Type": "application/json",
    })
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.load(res)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--site", default=SITE, help="another deploy, such as a preview (the same admin key)")
    args = ap.parse_args()
    for var in ("CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"):
        if not os.environ.get(var):
            sys.exit(f"set {var}")
    now = datetime.now(timezone.utc)
    month = now.strftime("%Y-%m")
    used = month_bytes(ask_cloudflare(f"{month}-01"))
    print(f"{month}: {used / 1e9:.3f} GB")
    if not args.dry_run:
        send(args.site, "turn-usage", {"month": month, "bytes": used})
    sample = daily_sample(datetime.now(timezone.utc))
    print("World account usage", sample)
    if not args.dry_run:
        send(args.site, "world-usage", sample)
    return 0


def send(site, route, payload):
    req = urllib.request.Request(site + "api/admin/" + route, method="POST",
                                 data=json.dumps(payload).encode(), headers={
        "x-admin-key": KEY_FILE.read_text().strip(), "content-type": "application/json", "user-agent": "ai-pelit-turn",
    })
    with urllib.request.urlopen(req, timeout=30) as res:
        if not json.load(res).get("ok"):
            raise RuntimeError(route + " rejected")
    return 0


if __name__ == "__main__":
    sys.exit(main())
