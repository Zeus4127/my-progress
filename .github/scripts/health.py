"""System health card for My Progress (run by .github/workflows/system-health.yml).

Reads only public files: the live sites, the freshness stamp inside each data feed, and feed/system_pc.json (written by
the main computer's own hourly check, only when something changes). Writes feed/projects/system.json and updates the
matching system entry in data.js so offline fallback stays current. "needs_owner" is filled only for a real fault,
in the daytime. The file is rewritten only when the wording changes or once a day. Python standard library only.
"""
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.request
from zoneinfo import ZoneInfo

try:
    TZ = ZoneInfo("Australia/Sydney")
except Exception:
    TZ = dt.timezone(dt.timedelta(hours=11))
BASE = "https://zeus4127.github.io/"
SITES = [("Track Edge", "racing-app/"), ("Shares and Crypto", "share-crypto-trades/"),
         ("Acreage Finder", "acreage-finder/"), ("App Finder", "App-finder/"), ("Bargain Finder", "bargain-finder/"),
         ("Granite Belt 3D", "granite-belt-3d/"), ("Travel Hull", "quiet-flights/"), ("World Recipe Book", "world-recipe-book/"),
         ("Studio Hull", "hull-studio/"), ("Hill View", "hillview-refuge/"), ("Hill View game", "hillview-game-play/"),
         ("Social Manager", "social-manager/"), ("Survival Knowledge", "survive-offline/"), ("My Progress", "my-progress/")]
# weekdays the ASX is shut. Extend each December; a missing date can only cause a false alarm, never hide a fault.
ASX_SHUT = {"2026-12-25", "2026-12-28", "2027-01-01", "2027-01-26", "2027-03-26", "2027-03-29"}
QUIET = (23, 7)          # no new phone alert between these Sydney hours
PC_QUIET_H = 3           # main computer stamps heartbeat.json hourly
CRYPTO_H, ACREAGE_H, APPFINDER_H = 40, 30, 36


def get(path, limit=None):
    """Body text of a public page, trying twice; raises if both tries fail."""
    for n in (0, 1):
        try:
            req = urllib.request.Request(BASE + path + ("&" if "?" in path else "?") + f"t={int(time.time())}",
                                         headers={"User-Agent": "system-health", "Cache-Control": "no-cache"})
            with urllib.request.urlopen(req, timeout=25) as r:
                return r.read(limit).decode("utf-8", "replace")
        except Exception:
            if n:
                raise
            time.sleep(8)


def stamp(text):
    """An ISO time, with or without a zone (no zone means Sydney)."""
    text = re.sub(r"([+-]\d\d)(\d\d)$", r"\1:\2", str(text).strip().replace("Z", "+00:00"))
    t = dt.datetime.fromisoformat(text)
    return t if t.tzinfo else t.replace(tzinfo=TZ)


def last_close(now):
    """Date of the newest ASX close whose evening run should be online: today's counts from 9 AM the next day."""
    day = (now.astimezone(TZ) - dt.timedelta(hours=9)).date() - dt.timedelta(days=1)
    while day.weekday() > 4 or day.isoformat() in ASX_SHUT:
        day -= dt.timedelta(days=1)
    return day


def collect():
    """Everything read from the web: {"sites": {name: bool}, "stamps": {name: time or None}}."""
    sites, stamps = {}, {}
    for name, path in SITES:
        try:
            sites[name] = len(get(path)) > 500
        except Exception:
            sites[name] = False
    readers = {
        "pc": lambda: dt.datetime.fromtimestamp(json.loads(get("racing-app/heartbeat.json"))["epoch"], dt.timezone.utc),
        "shares": lambda: stamp(json.loads(get("share-crypto-trades/data/scoreboard_brief.json"))["built_at"]),
        "crypto": lambda: stamp(json.loads(get("share-crypto-trades/data/crypto_market.json"))["hist_built"]),
        "acreage": lambda: stamp(re.search(r'"scanned":"([^"]+)"', get("acreage-finder/acreage-data.js", 4000))[1]),
        "appfinder": lambda: stamp(json.loads(get("App-finder/data/health.json"))["data_utc"]),
    }
    for name, read in readers.items():
        try:
            stamps[name] = read()
        except Exception as e:
            print(f"{name}: no stamp ({type(e).__name__})")
            stamps[name] = None
    return {"sites": sites, "stamps": stamps}


def judge(seen, pc, now):
    """-> list of (name, ok, words). Pure: no web, no files."""
    rows, s = [], seen["stamps"]

    def old(name, hours):
        return s[name] is None or now - s[name] > dt.timedelta(hours=hours)

    def when(name):
        return f"{s[name].astimezone(TZ):%-d %b %-I:%M %p}" if s[name] else "unknown"

    down = [n for n, ok in seen["sites"].items() if not ok]
    rows.append(("Live sites", not down, "Not opening: " + ", ".join(down) if down else f"All {len(seen['sites'])} open."))
    quiet = old("pc", PC_QUIET_H)
    rows.append(("Main computer", not quiet, f"Main computer has gone quiet. Last heard {when('pc')}. Check it is on and charging."
                 if quiet else "Awake and publishing."))
    shares_old = s["shares"] is None or s["shares"].astimezone(TZ).date() < last_close(now)
    for name, bad, stamp_name in (("Shares nightly run", shares_old, "shares"), ("Crypto data", old("crypto", CRYPTO_H), "crypto"),
                                  ("Acreage Finder scan", old("acreage", ACREAGE_H), "acreage"),
                                  ("App Finder scan", old("appfinder", APPFINDER_H), "appfinder")):
        rows.append((name, not bad, f"{name} is late. Last good one: {when(stamp_name)}." if bad else "Up to date."))
    faults = [str(x)[:120] for x in (pc or {}).get("problems", [])][:6]
    if not quiet and faults:
        rows.append(("Main computer jobs", False, "; ".join(faults)))
    elif not quiet and pc is not None:
        rows.append(("Main computer jobs", True, "No problems reported."))
    return rows


def _prev_need(before):
    if not isinstance(before, dict):
        return ""
    if before.get("needs_owner"):
        return str(before["needs_owner"])
    for k, v in before.items():
        if k.startswith("needs_") and v:
            return str(v)
    return ""


def card(rows, before, now):
    """The new card. Overnight a new fault is shown on the card, but the phone alert waits for 7 AM."""
    local = now.astimezone(TZ)
    bad = [r for r in rows if not r[1]]
    night = local.hour >= QUIET[0] or local.hour < QUIET[1]
    need = " ".join(w if w.endswith(".") else w + "." for _, _, w in bad)
    if night and need:
        need = _prev_need(before)
    today = f"{local:%Y-%m-%d}"
    # the checks go in the report, not in "items": My Progress counts every item as a project
    checks = [{"date": today, "text": f"{n}: {w}"} for n, _, w in rows]
    history = [
        {"date": r["date"], "text": str(r["text"])}
        for r in before.get("report", [])
        if isinstance(r, dict) and str(r.get("text", "")).startswith(("Overall: ", "Earlier: "))
    ]
    head = "Overall: everything checked is running." if not bad else "Overall: needs a look: " + ", ".join(n for n, _, _ in bad) + "."
    if not history or history[0]["text"] != head:
        # only the newest verdict is "now": the older ones are put in the past tense
        history = [{**r, "text": r["text"].replace("Overall: ", "Earlier: ").replace(" is running", " was running")
                    .replace("needs a look", "needed a look")} for r in history]
        history.insert(0, {"date": today, "text": head})
    return {"id": "system", "name": "System health", "about": "Is everything running?", "stage": "live",
            "updated": f"{local:%Y-%m-%d}", "goal": "Every job and site running, with one alert when something stops",
            "time_to_goal": "Always on", "next_step": "Keeps checking by itself.", "working_now": "",
            "next_up": "Keeps checking by itself.", "needs_owner": need, "picture": "", "live_link": "",
            "items": [],
            "score_history": [], "report": checks + history[:12], "ideas": []}


def sync_data_js_system_row(data_js_path, sys_card):
    """Keep the embedded system card in data.js in sync with system.json."""
    if not os.path.isfile(data_js_path):
        return False
    with open(data_js_path, encoding="utf-8") as fh:
        raw = fh.read()
    row = {
        "id": "system",
        "n": sys_card["name"],
        "pm": 85,
        "gs": False,
        "sub": sys_card["about"],
        "g": "live",
        "goal": sys_card["goal"],
        "eta": sys_card["time_to_goal"],
        "next": sys_card["next_step"],
        "now": "",
        "nxt": sys_card["next_up"],
        "need": sys_card.get("needs_owner", ""),
        "i": "",
        "u": "",
        "it": [],
        "h": [],
        "rep": [[r["date"], r["text"]] for r in sys_card.get("report", [])],
        "ideas": [],
        "upd": sys_card["updated"],
        "ca": "",
    }
    line_json = json.dumps(row, ensure_ascii=False, separators=(",", ":"))
    updated = re.sub(r'^\{"id":"system",[^\n]*$', line_json, raw, count=1, flags=re.M)
    if updated != raw:
        with open(data_js_path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(updated)
        return True
    return False


def load(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return None


def main():
    root = os.environ.get("GITHUB_WORKSPACE") or "."
    out = os.path.join(root, "feed/projects/system.json")
    before, now = load(out) or {}, dt.datetime.now(dt.timezone.utc)
    new = card(judge(collect(), load(os.path.join(root, "feed/system_pc.json")), now), before, now)
    for r in new["report"]:
        print(r["text"])
    changed = (new != before)
    if changed:
        with open(out, "w", encoding="utf-8", newline="\n") as fh:
            json.dump(new, fh, indent=1, ensure_ascii=False)
            fh.write("\n")
    js_changed = sync_data_js_system_row(os.path.join(root, "data.js"), new)
    if not changed and not js_changed:
        print("no change")
    return 0


if __name__ == "__main__":
    sys.exit(main())
