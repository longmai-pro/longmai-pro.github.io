#!/usr/bin/env python3
"""
LongMai Daily History Archiver (160+ Trading Days Forever Archive)
------------------------------------------------------------------
Automatically backfills & updates data/daily_history.json with 100% REAL
A-share daily limit-up, limit-down, broken-board, max-board, top dragons,
and emotion temperature scores. Keep verified limit-up lists for 30 sessions.

Sources:
  1. Eastmoney push2his (160-day SSE trading calendar & index pct)
  2. Eastmoney push2ex (recent ~15 trading days ZT/ZB/DT pools)
  3. Xuangubao flash-api (full multi-month historical backfill, non-ST/non-BSE)
"""
import json
import math
import os
import re
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from concurrent.futures import ThreadPoolExecutor, as_completed

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_MAIN = os.path.join(REPO_ROOT, "data", "daily_history.json")
OUT_DOCS = os.path.join(REPO_ROOT, "docs", "data", "daily_history.json")

BEIJING = timezone(timedelta(hours=8))
LADDER_DAYS = 30
HEADERS = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36"}


def http_json(url, timeout=10, retries=2):
    last_err = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8", "ignore"))
        except Exception as e:
            last_err = e
            time.sleep(0.5 * (attempt + 1))
    raise last_err


def fetch_sse_calendar(lmt=160):
    url = (
        "https://push2his.eastmoney.com/api/qt/stock/kline/get?"
        f"secid=1.000001&fields1=f1,f2,f3,f4,f5&fields2=f51,f52,f53,f54,f55,f56,f57,f59"
        f"&klt=101&fqt=1&end=20500101&lmt={lmt}"
    )
    data = http_json(url, timeout=12)
    rows = []
    for line in (data.get("data") or {}).get("klines") or []:
        p = line.split(",")
        rows.append({"full": p[0], "ymd": p[0].replace("-", ""), "pct": float(p[7])})
    return rows


def calc_emo_score(zt_total, dt_total, blow_rate, max_b, sse_pct):
    emo = (
        46.0
        + math.tanh((zt_total - 58.0) / 68.0) * 28.0
        - math.tanh(dt_total / 18.0) * 26.0
        - max(0.0, (blow_rate - 28.0) * 0.42)
        + max(-10.0, min(14.0, (max_b - 4.0) * 5.2))
        + math.tanh(sse_pct / 1.8) * 14.0
    )
    return max(10, min(95, round(emo)))


def is_clean_ashare(name, symbol_or_code):
    nm = (name or "").upper()
    if "ST" in nm or "退" in nm:
        return False
    code = str(symbol_or_code or "").split(".")[0]
    if code.startswith(("4", "8", "9")):
        return False
    return True


def _integer(value):
    if not re.fullmatch(r'[0-9]+', str(value)):
        raise ValueError("Expected a non-negative integer")
    return int(value)


def _number(value):
    if isinstance(value, bool) or value is None:
        raise ValueError("Missing trading value")
    number = float(value)
    if not math.isfinite(number) or number < 0:
        raise ValueError("Invalid trading value")
    return int(number) if number.is_integer() else number


def _row(stock):
    code = str(stock["c"])
    name = stock["n"].strip()
    sector = stock["hybk"].strip()
    lbc = _integer(stock["lbc"])
    days = _integer(stock["zttj"]["days"])
    ct = _integer(stock["zttj"]["ct"])
    fbt = _integer(stock["fbt"])
    if not (re.fullmatch("[0-9]{6}", code) and name and sector and 1 <= lbc <= ct <= days
            and 91500 <= fbt <= 150000 and fbt % 100 < 60 and fbt // 100 % 100 < 60):
        raise ValueError("Invalid ladder stock")
    return {"c": code, "n": name, "lbc": lbc, "hybk": sector,
            "fund": _number(stock["fund"]), "amount": _number(stock["amount"]),
            "zttj": {"days": days, "ct": ct}, "fbt": fbt, "zbc": _integer(stock["zbc"])}


def _valid_ladder(summary):
    try:
        stocks = summary["ladder"]
        return (0 < len(stocks) == summary["ztTotal"]
                and len({_row(s)["c"] for s in stocks}) == len(stocks)
                and max(s["lbc"] for s in stocks) == summary["maxB"])
    except (KeyError, ValueError, TypeError, AttributeError, OverflowError):
        return False


def _summary(pool, zt, zb, dt, sse_pct, src):
    if not pool or not zt:
        return None
    # Preserve the independently verified daily figures even if a provider
    # omits optional quote details. Never pass a partial list off as a pool.
    unique = {}
    for item in pool:
        code = str(item["c"])
        if not re.fullmatch("[0-9]{6}", code) or not item["n"].strip() or _integer(item["lbc"]) < 1:
            return None
        if code in unique and unique[code] != item:
            return None
        unique[code] = item
    if len(unique) > zt:
        return None
    stocks = sorted(unique.values(), key=lambda x: (-int(x["lbc"]), -float(x.get("fund") or 0),
                                                    int(x.get("fbt") or 0)))
    max_b = int(stocks[0]["lbc"])
    blow_rate = round(zb / (zt + zb) * 100, 1)
    result = {
        "maxB": max_b, "topName": stocks[0]["n"],
        "topList": [f"{x['n']}({x['lbc']}B)" for x in stocks[:3]],
        "ztTotal": zt, "dtTotal": dt, "zbTotal": zb, "blowRate": blow_rate,
        "emoScore": calc_emo_score(zt, dt, blow_rate, max_b, sse_pct), "src": src,
    }
    if len(stocks) == zt:
        try:
            result["ladder"] = [_row(x) for x in stocks]
        except (KeyError, ValueError, TypeError, AttributeError, OverflowError):
            pass
    return result


def fetch_day_eastmoney(ymd, sse_pct):
    base = "https://push2ex.eastmoney.com"
    ut = "7eea3edcaed734bea9cbfc24409ed989"

    def page(kind, sort, number=0):
        size = 250 if kind == "ZT" else 10
        url = (f"{base}/getTopic{kind}Pool?ut={ut}&dpt=wz.ztzt&Pageindex={number}"
               f"&pagesize={size}&sort={sort}&date={ymd}")
        response = http_json(url, timeout=8, retries=1)
        data = response.get("data") or {}
        if response.get("rc", 0) != 0 or str(data.get("qdate")) != ymd:
            raise ValueError("Unexpected Eastmoney response date or status")
        return _integer(data["tc"]), data.get("pool")

    total, pool = page("ZT", "lbc:desc")
    if not total or not pool:
        return None
    pool = list(pool)
    for number in range(1, (total + 249) // 250):
        count, extra = page("ZT", "lbc:desc", number)
        if count != total or not extra:
            return None
        pool.extend(extra)
    zb, _ = page("ZB", "fbt:asc")
    dt, _ = page("DT", "fund:asc")
    return _summary(pool, total, zb, dt, sse_pct, "em")


def fetch_day_xuangubao(full_date, sse_pct):
    base = "https://flash-api.xuangubao.cn/api/pool/detail"
    ymd = full_date.replace("-", "")

    def load(name):
        response = http_json(f"{base}?pool_name={name}&date={full_date}", timeout=10, retries=2)
        items = response["data"]
        if str(response.get("code", 0)) not in ("0", "200") or not isinstance(items, list):
            raise ValueError("Invalid Xuangubao response")
        for key in ("qdate", "date"):
            if key in response and str(response[key]).replace("-", "") != ymd:
                raise ValueError("Wrong Xuangubao date")
        if "tc" in response and _integer(response["tc"]) != len(items):
            raise ValueError("Incomplete Xuangubao response")
        return [x for x in items if is_clean_ashare(x["stock_chi_name"], x["symbol"])]

    pool = []
    for x in load("limit_up"):
        first = datetime.fromtimestamp(_integer(x["first_limit_up"]), BEIJING)
        if first.strftime("%Y%m%d") != ymd:
            raise ValueError("Wrong limit-up day")
        lbc = _integer(x["limit_up_days"])
        item = {"c": x["symbol"].split(".")[0], "n": x["stock_chi_name"], "lbc": lbc,
                "fbt": int(first.strftime("%H%M%S")), "zbc": x.get("break_limit_up_times")}
        plates = (x.get("surge_reason") or {}).get("related_plates") or []
        item["hybk"] = (plates[0].get("plate_name") if plates else None) or "短线连板"
        item["zttj"] = {"days": x.get("m_days_n_boards_days") or lbc,
                        "ct": x.get("m_days_n_boards_boards") or lbc}
        try:
            cap = _number(x.get("non_restricted_capital"))
            item["fund"] = math.floor(cap * _number(x.get("buy_lock_volume_ratio")) + .5)
            item["amount"] = math.floor(cap * _number(x.get("turnover_ratio")) + .5)
        except (ValueError, TypeError, OverflowError):
            pass  # _summary still has counts and names, but _row will reject the pool.
        pool.append(item)
    if not pool or len({x["c"] for x in pool}) != len(pool):
        return None
    return _summary(pool, len(pool), len(load("limit_up_broken")), len(load("limit_down")), sse_pct, "xgb")


def fetch_one_day(bar, prefer_em=False):
    ymd = bar["ymd"]
    full_date = bar["full"]
    sse_pct = bar["pct"]
    summary = None
    if prefer_em:
        try:
            summary = fetch_day_eastmoney(ymd, sse_pct)
            if summary and "ladder" in summary:
                return ymd, summary
        except Exception:
            pass
    try:
        res = fetch_day_xuangubao(full_date, sse_pct)
        if res and ("ladder" in res or not summary):
            return ymd, res
    except Exception as e:
        print(f"[WARN] {full_date} failed: {e}", file=sys.stderr)
    return ymd, summary


def main():
    os.makedirs(os.path.dirname(OUT_MAIN), exist_ok=True)
    os.makedirs(os.path.dirname(OUT_DOCS), exist_ok=True)

    existing = {}
    if os.path.exists(OUT_MAIN):
        # A damaged archive must not be replaced by a partial refresh.
        with open(OUT_MAIN, "r", encoding="utf-8") as f:
            existing = json.load(f)

    bars = fetch_sse_calendar(160)
    print(f"Loaded {len(bars)} SSE trading days: {bars[0]['full']} .. {bars[-1]['full']}")

    ladder_days = {b["ymd"] for b in bars[-LADDER_DAYS:]}
    recent_ymds = {b["ymd"] for b in bars[-15:]}
    force_refresh = {b["ymd"] for b in bars[-3:]}
    todo = [b for b in bars if b["ymd"] not in existing or b["ymd"] in force_refresh
            or (b["ymd"] in ladder_days and not _valid_ladder(existing[b["ymd"]]))]
    print(f"Existing archived days: {len(existing)}, fetching {len(todo)} days...")

    updated = 0
    with ThreadPoolExecutor(max_workers=5) as ex:
        futs = {ex.submit(fetch_one_day, b, b["ymd"] in recent_ymds): b for b in todo}
        for fut in as_completed(futs):
            ymd, res = fut.result()
            if not res or (ymd in existing and not _valid_ladder(res)):
                continue
            existing[ymd] = res
            updated += 1

    # Never expire good detail on a truncated or stale trading calendar.
    if len(ladder_days) == LADDER_DAYS:
        oldest = min(ladder_days)
        for ymd, row in existing.items():
            if ymd < oldest:
                row.pop("ladder", None)

    ordered = dict(sorted(existing.items()))
    payload = json.dumps(ordered, ensure_ascii=False, separators=(",", ":"))
    for p in (OUT_MAIN, OUT_DOCS):
        with open(p, "w", encoding="utf-8") as f:
            f.write(payload)

    print(f"Saved {len(ordered)} trading days ({updated} newly fetched/refreshed) -> {OUT_MAIN}")
    # Print latest 5 days as sanity check
    for ymd in list(ordered.keys())[-5:]:
        r = ordered[ymd]
        print(f"  {ymd}: maxB={r['maxB']}B {r['topName']} | zt={r['ztTotal']} dt={r['dtTotal']} blow={r['blowRate']}% emo={r['emoScore']} ({r['src']})")


if __name__ == "__main__":
    main()
