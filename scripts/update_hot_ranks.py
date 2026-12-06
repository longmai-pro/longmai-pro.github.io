#!/usr/bin/env python3
"""
LongMai Multi-Platform Hot Stock Snapshot Updater (v21.0)
---------------------------------------------------------
Fetches real-time A-share popularity rankings from 8 major platforms:
  1. Eastmoney (东方财富人气榜)
  2. Tonghuashun (同花顺人气榜)
  3. Taoguba (淘股吧人气榜)
  4. Cailianpress (财联社热股榜)
  5. Baidu Gushitong (百度股市通热搜)
  6. Tonghuashun Skyrocket (同花顺飙升榜)
  7. Xuangubao Surge/ZT (选股宝异动热榜)
  8. Xueqiu Hot Stocks (雪球热股榜)

Enriches every entry with live Tencent qt.gtimg.cn quotes (price, pct, turnover)
and writes data/hot_ranks.json as both:
  - Live snapshot for platforms without browser CORS (TGB, CLS, Xueqiu)
  - Zero-blank resilience fallback for direct-browser platforms (EM, THS, Baidu, XGB)
"""
import datetime
import hashlib
import json
import os
import re
import ssl
import time
import urllib.request

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(REPO_ROOT, "data", "hot_ranks.json")

CTX = ssl._create_unverified_context()
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"


def clean_code(raw):
    s = str(raw or "").strip().upper()
    m = re.search(r"(\d{6})", s)
    return m.group(1) if m else ""


def is_valid_ashare(code, name=""):
    if not code or len(code) != 6:
        return False
    if code.startswith(("4", "8", "9")):
        return False
    if "ST" in str(name or "").upper() or "退" in str(name or ""):
        return False
    return code.startswith(("00", "30", "60", "68"))


def code_to_sym(code):
    return ("sh" if code.startswith(("6", "5", "9")) else "sz") + code


def http_req(url, method="GET", data=None, headers=None, timeout=9, retries=1):
    hdrs = {"User-Agent": UA}
    if headers:
        hdrs.update(headers)
    last_err = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
            with urllib.request.urlopen(req, timeout=timeout, context=CTX) as resp:
                return resp.read()
        except Exception as e:
            last_err = e
            if attempt < retries:
                time.sleep(0.4)
    raise last_err


def http_json(url, method="GET", data=None, headers=None, timeout=9):
    raw = http_req(url, method=method, data=data, headers=headers, timeout=timeout)
    return json.loads(raw.decode("utf-8", "ignore"))


def fetch_tencent_quotes(codes):
    out = {}
    uniq = sorted({c for c in codes if len(c) == 6})
    for i in range(0, 60 * ((len(uniq) + 59) // 60), 60):
        chunk = uniq[i : i + 60]
        if not chunk:
            continue
        syms = ",".join(code_to_sym(c) for c in chunk)
        try:
            raw = http_req(f"https://qt.gtimg.cn/q={syms}", timeout=8)
            txt = raw.decode("gbk", "ignore")
            for line in txt.split(";"):
                m = re.search(r'v_(?:sh|sz)(\d{6})="([^"]+)"', line)
                if not m:
                    continue
                code = m.group(1)
                p = m.group(2).split("~")
                if len(p) < 38:
                    continue
                name = p[1].strip()
                px = float(p[3]) if p[3] else 0.0
                prev = float(p[4]) if p[4] else 0.0
                pct = float(p[32]) if p[32] else (round((px / prev - 1) * 100, 2) if prev > 0 and px > 0 else 0.0)
                # p[37] is turnover in 万元
                amt_yi = round(float(p[37]) / 1e4, 2) if p[37] else 0.0
                out[code] = {"name": name, "px": round(px, 2), "pct": round(pct, 2), "amtYi": amt_yi}
        except Exception as e:
            print(f"[WARN] Tencent quotes batch error: {e}")
    return out


def fetch_em():
    body = json.dumps({
        "appId": "appId01",
        "globalId": "786e4c21-70dc-435a-93bb-38",
        "marketType": "",
        "pageNo": 1,
        "pageSize": 35,
    }).encode("utf-8")
    d = http_json(
        "https://emappdata.eastmoney.com/stockrank/getAllCurrentList",
        method="POST",
        data=body,
        headers={"Content-Type": "application/json"},
    )
    items = []
    for row in d.get("data") or []:
        code = clean_code(row.get("sc"))
        if not is_valid_ashare(code):
            continue
        rk = int(row.get("rk") or len(items) + 1)
        rc = int(row.get("hisRc") or row.get("rc") or 0)
        items.append({
            "rank": rk,
            "code": code,
            "name": "",
            "delta": rc,
            "tag": "东方财富人气",
            "metric": "",
            "reason": f"东方财富人气第{rk}名",
            "pct": None,
            "px": None,
            "amtYi": None,
        })
        if len(items) >= 30:
            break
    return items


def fetch_ths(list_type="normal", period="day"):
    url = f"https://dq.10jqka.com.cn/fuyao/hot_list_data/out/hot_list/v1/stock?stock_type=a&type={period}&list_type={list_type}"
    d = http_json(url)
    items = []
    for row in (d.get("data") or {}).get("stock_list") or []:
        code = clean_code(row.get("code"))
        name = str(row.get("name") or "").strip()
        if not is_valid_ashare(code, name):
            continue
        rk = len(items) + 1
        rate_raw = row.get("rate")
        try:
            rate_val = float(rate_raw)
        except Exception:
            rate_val = 0.0
        metric = f"{rate_val/1e4:.1f}万" if rate_val >= 10000 else (f"{int(rate_val)}" if rate_val > 0 else "")
        tag_obj = row.get("tag") or {}
        concepts = tag_obj.get("concept_tag") or []
        pop_tag = tag_obj.get("popularity_tag") or ""
        tag = concepts[0] if concepts else (pop_tag or ("同花顺飙升" if list_type == "skyrocket" else "同花顺人气榜"))
        raw_lines = [s.strip() for s in str(row.get("analyse") or "").splitlines() if s.strip()]
        picked = next((s for s in raw_lines if len(s) > 8 and not re.match(r"^[\u4e00-\u9fa5A-Za-z]{2,8}[：:]$", s)), raw_lines[0] if raw_lines else "")
        analyse = re.sub(r"^\d+[、.．]\s*", "", picked).strip()
        if len(analyse) > 58:
            analyse = analyse[:58] + "…"
        pct = round(float(row["rise_and_fall"]), 2) if row.get("rise_and_fall") is not None else None
        delta = int(row.get("rank_change") or 0) if str(row.get("rank_change", "")).lstrip("-").isdigit() else 0
        items.append({
            "rank": rk,
            "code": code,
            "name": name,
            "delta": delta,
            "tag": tag,
            "metric": f"{metric}热度" if metric else pop_tag,
            "reason": analyse or (f"同花顺热度 {int(rate_val)}" if rate_val > 0 else ""),
            "pct": pct,
            "px": None,
            "amtYi": None,
        })
        if len(items) >= 30:
            break
    return items


def fetch_tgb():
    d = http_json("https://www.taoguba.com.cn/new/nrnt/getNoticeStock?type=H")
    items = []
    for row in d.get("dto") or []:
        code = clean_code(row.get("fullCode"))
        name = str(row.get("stockName") or "").strip()
        if not is_valid_ashare(code, name):
            continue
        rk = int(row.get("ranking") or len(items) + 1)
        gns = [g.get("gnName") for g in (row.get("gnList") or []) if g.get("gnName")]
        tag = gns[0] if gns else "淘股吧热股"
        pop = row.get("popularValue")
        cont = row.get("continuenum")
        board = str(row.get("linkingBoard") or "").strip()
        reason_raw = str(row.get("reason") or "").strip()
        parts = []
        if reason_raw:
            parts.append(reason_raw)
        if board:
            parts.append(board)
        if cont and int(cont) >= 2:
            parts.append(f"连续上榜{cont}次")
        if len(gns) > 1:
            parts.append("/".join(gns[:3]))
        reason = "；".join(parts)
        if len(reason) > 68:
            reason = reason[:68] + "…"
        items.append({
            "rank": rk,
            "code": code,
            "name": name,
            "delta": 0,
            "tag": tag,
            "metric": f"{pop}热度" if pop is not None else "",
            "board": board,
            "reason": reason,
            "pct": None,
            "px": None,
            "amtYi": None,
        })
        if len(items) >= 30:
            break
    return items


def fetch_cls():
    params = {"app": "CailianpressWeb", "os": "web", "sv": "8.4.6"}
    q = "&".join(f"{k}={params[k]}" for k in sorted(params))
    sign = hashlib.md5(hashlib.sha1(q.encode("utf-8")).hexdigest().encode("utf-8")).hexdigest()
    d = http_json(f"https://api3.cls.cn/v1/hot_stock?{q}&sign={sign}")
    items = []
    for row in d.get("data") or []:
        stk = row.get("stock") or {}
        code = clean_code(stk.get("StockID") or row.get("title"))
        name = str(stk.get("name") or "").strip()
        if not is_valid_ashare(code, name):
            continue
        rk = len(items) + 1
        delta = int(row.get("ranking_change") or 0)
        pct = round(float(stk["RiseRange"]), 2) if stk.get("RiseRange") is not None else None
        px = round(float(stk["last"]), 2) if stk.get("last") is not None else None
        items.append({
            "rank": rk,
            "code": code,
            "name": name,
            "delta": delta,
            "tag": "财联社热股",
            "metric": f"第{rk}名",
            "reason": f"财联社星矿热股第{rk}名" + (f" · 较上期{'上升' if delta > 0 else '下降'}{abs(delta)}位" if delta else ""),
            "pct": pct,
            "px": px,
            "amtYi": None,
        })
        if len(items) >= 30:
            break
    return items


def fetch_baidu():
    d = http_json("https://finance.pae.baidu.com/vapi/v1/hotrank?product=stock&financeType=stock&market=ab&rn=30")
    items = []
    for row in (d.get("Result") or {}).get("body") or []:
        if not isinstance(row, list) or len(row) < 7:
            continue
        name = str(row[0] or "").strip()
        code = clean_code(row[4])
        if not is_valid_ashare(code, name):
            continue
        rk = len(items) + 1
        pct_s = str(row[1] or "").replace("%", "").replace("+", "").strip()
        try:
            pct = round(float(pct_s), 2)
        except Exception:
            pct = None
        heat = str(row[2] or "").strip()
        sector = str(row[3] or "").strip() or "热搜股"
        try:
            delta = int(row[6])
        except Exception:
            delta = 0
        try:
            heat_f = float(heat)
            heat_fmt = f"{heat_f/1e4:.1f}万" if heat_f >= 10000 else heat
        except Exception:
            heat_fmt = heat
        items.append({
            "rank": rk,
            "code": code,
            "name": name,
            "delta": delta,
            "tag": sector,
            "metric": f"搜 {heat_fmt}" if heat_fmt else "",
            "reason": f"百度股市通热搜第{rk}名 · {sector}" + (f" · 排名上升+{delta}" if delta > 0 else ""),
            "pct": pct,
            "px": None,
            "amtYi": None,
        })
        if len(items) >= 30:
            break
    return items


def fetch_xgb():
    d = http_json("https://flash-api.xuangubao.cn/api/surge_stock/stocks?normal=true&uplimit=true")
    data = d.get("data") or {}
    fields = data.get("fields") or []
    rows = data.get("items") or []
    items = []
    for raw in rows:
        obj = dict(zip(fields, raw))
        code = clean_code(obj.get("code"))
        name = str(obj.get("prod_name") or "").strip()
        if not is_valid_ashare(code, name):
            continue
        rk = len(items) + 1
        plates = [p.get("name") for p in (obj.get("plates") or []) if isinstance(p, dict) and p.get("name")]
        board = str(obj.get("m_days_n_boards") or "").strip()
        desc = str(obj.get("description") or "").strip()
        if len(desc) > 64:
            desc = desc[:64] + "…"
        pcr = obj.get("px_change_rate")
        pct = round(float(pcr) * 100, 2) if pcr is not None else None
        px = round(float(obj["cur_price"]), 2) if obj.get("cur_price") is not None else None
        items.append({
            "rank": rk,
            "code": code,
            "name": name,
            "delta": 0,
            "tag": plates[0] if plates else "选股宝异动",
            "metric": board or ("涨停" if obj.get("up_limit") else "异动"),
            "board": board,
            "reason": desc or ("/".join(plates[:3]) if plates else "盘中异动催化"),
            "pct": pct,
            "px": px,
            "amtYi": None,
        })
        if len(items) >= 30:
            break
    return items


def fetch_xueqiu():
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor())
    opener.addheaders = [("User-Agent", UA)]
    opener.open("https://xueqiu.com/", timeout=7)
    seen = set()
    items = []
    for tp in (22, 12):
        try:
            r = opener.open(f"https://stock.xueqiu.com/v5/stock/hot_stock/list.json?size=30&type={tp}&_type={tp}", timeout=7)
            d = json.loads(r.read().decode("utf-8", "ignore"))
            for row in (d.get("data") or {}).get("items") or []:
                code = clean_code(row.get("code") or row.get("symbol"))
                name = str(row.get("name") or "").strip()
                if not is_valid_ashare(code, name) or code in seen:
                    continue
                seen.add(code)
                rk = len(items) + 1
                val = row.get("value")
                inc = row.get("increment")
                rc = int(row.get("rank_change") or 0)
                pct = round(float(row["percent"]), 2) if row.get("percent") is not None else None
                px = round(float(row["current"]), 2) if row.get("current") is not None else None
                inc_str = f"({int(inc):+d})" if inc is not None else ""
                items.append({
                    "rank": rk,
                    "code": code,
                    "name": name,
                    "delta": rc,
                    "tag": "雪球24H热股" if tp == 22 else "雪球1H热股",
                    "metric": f"关注 {int(val)}{inc_str}" if val is not None else "",
                    "reason": f"雪球热股榜第{rk}名 · 关注度 {int(val) if val else '--'} {inc_str}",
                    "pct": pct,
                    "px": px,
                    "amtYi": None,
                })
        except Exception as e:
            print(f"[WARN] Xueqiu type={tp} failed: {e}")
    return items


def main():
    fetchers = [
        ("em", fetch_em),
        ("ths", lambda: fetch_ths("normal", "day")),
        ("tgb", fetch_tgb),
        ("cls", fetch_cls),
        ("baidu", fetch_baidu),
        ("ths_soar", lambda: fetch_ths("skyrocket", "hour")),
        ("xgb", fetch_xgb),
        ("xueqiu", fetch_xueqiu),
    ]

    # Load previous snapshot so any single failed fetch preserves last known good list
    prev_platforms = {}
    if os.path.exists(OUT_PATH):
        try:
            with open(OUT_PATH, "r", encoding="utf-8") as f:
                prev_platforms = (json.load(f) or {}).get("platforms") or {}
        except Exception:
            prev_platforms = {}

    platforms = {}
    all_codes = set()
    ok_count = 0
    for key, fn in fetchers:
        try:
            lst = fn()
            if lst:
                platforms[key] = lst
                ok_count += 1
                for it in lst:
                    all_codes.add(it["code"])
                print(f"[OK] {key}: {len(lst)} stocks")
            else:
                raise RuntimeError("empty list")
        except Exception as e:
            print(f"[WARN] {key} failed ({e}), using previous snapshot if available")
            if prev_platforms.get(key):
                platforms[key] = prev_platforms[key]
                for it in platforms[key]:
                    all_codes.add(it["code"])
            else:
                platforms[key] = []

    quotes = fetch_tencent_quotes(all_codes)
    print(f"[OK] Hydrated {len(quotes)}/{len(all_codes)} live quotes via qt.gtimg.cn")

    for key, lst in platforms.items():
        for it in lst:
            q = quotes.get(it["code"])
            if q:
                if not it.get("name"):
                    it["name"] = q["name"]
                it["px"] = q["px"]
                it["pct"] = q["pct"]
                it["amtYi"] = q["amtYi"]
                if key == "em" and q["amtYi"] > 0:
                    it["metric"] = f"{q['amtYi']:.1f}亿"

    bj_now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8)))
    payload = {
        "updatedAt": bj_now.strftime("%Y-%m-%d %H:%M:%S"),
        "updatedShort": bj_now.strftime("%m-%d %H:%M"),
        "okPlatforms": ok_count,
        "totalPlatforms": len(fetchers),
        "platforms": platforms,
    }
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    print(f"[DONE] Wrote {OUT_PATH} ({os.path.getsize(OUT_PATH)} bytes, {ok_count}/{len(fetchers)} platforms fresh)")


if __name__ == "__main__":
    main()
