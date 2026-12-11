"""Run offline with python3 -m unittest discover -s tests -p test_ladder_archive.py."""
import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from scripts import update_history as archive


DAY = "20261211"
FULL = "2026-12-11"
ITEM = {"c": "000721", "n": "测试甲", "lbc": 3, "hybk": "餐饮", "fund": 100,
        "amount": 250, "zttj": {"days": 4, "ct": 3}, "fbt": 93205, "zbc": 0}
FIRST = int(datetime.fromisoformat(FULL + "T09:32:05+08:00").timestamp())
XGB = {"symbol": "000721.SZ", "stock_chi_name": "测试甲", "limit_up_days": 3,
       "first_limit_up": FIRST, "break_limit_up_times": 0,
       "m_days_n_boards_days": 4, "m_days_n_boards_boards": 3,
       "non_restricted_capital": 1000, "turnover_ratio": .25, "buy_lock_volume_ratio": .1,
       "surge_reason": {"related_plates": [{"plate_name": "餐饮"}]}}


def em(items, total=None, date=DAY):
    return {"rc": 0, "data": {"qdate": date, "tc": len(items) if total is None else total,
                              "pool": items}}


def xgb(items):
    return {"code": 0, "data": items}


class LadderTests(unittest.TestCase):
    def setUp(self):
        guard = patch.object(archive, "http_json", side_effect=AssertionError("Unexpected HTTP"))
        self.read = guard.start()
        self.addCleanup(guard.stop)

    def test_eastmoney_pages(self):
        items = [dict(ITEM, c=f"{i:06d}") for i in range(251)]
        self.read.side_effect = [em(items[:250], 251), em(items[250:], 251), em([]), em([])]
        entry = archive.fetch_day_eastmoney(DAY, 0)
        self.assertTrue(archive._valid_ladder(entry))
        self.assertEqual(len(entry["ladder"]), 251)
        self.assertIn("Pageindex=1", self.read.call_args_list[1].args[0])

    def test_duplicate_and_missing_fields(self):
        for items, total in [([ITEM, ITEM], 2), ([ITEM], 2), ([dict(ITEM, zttj={})], 1),
                             ([dict(ITEM, fbt=0)], 1), ([dict(ITEM, c="123")], 1)]:
            self.read.side_effect = [em(items, total), em([]), em([])]
            entry = archive.fetch_day_eastmoney(DAY, 0)
            self.assertNotIn("ladder", entry or {})
        self.read.side_effect = [em([ITEM, ITEM], 1), em([]), em([])]
        entry = archive.fetch_day_eastmoney(DAY, 0)
        self.assertEqual(entry["ladder"], [ITEM])
        self.assertEqual(entry["topList"], ["测试甲(3B)"])
        self.read.side_effect = [em([])]
        self.assertIsNone(archive.fetch_day_eastmoney(DAY, 0))

    def test_dates_and_backup(self):
        self.read.side_effect = [em([ITEM]), em([], date="20261210"), xgb([XGB]), xgb([]), xgb([])]
        _, result = archive.fetch_one_day({"ymd": DAY, "full": FULL, "pct": 0}, True)
        self.assertEqual(result["src"], "xgb")
        self.assertEqual(result["ladder"], [ITEM])
        self.read.side_effect = [xgb([dict(XGB, first_limit_up=FIRST-86400)])]
        with self.assertRaises(ValueError):
            archive.fetch_day_xuangubao(FULL, 0)

    def test_xgb_excludes_st_and_bse(self):
        pool = [XGB, dict(XGB, stock_chi_name="*ST乙"), dict(XGB, symbol="920000.BJ")]
        self.read.side_effect = [xgb(pool), xgb([]), xgb([])]
        entry = archive.fetch_day_xuangubao(FULL, 0)
        self.assertEqual(entry["ztTotal"], 1)
        self.assertEqual(entry["ladder"], [ITEM])

    def test_xgb_metadata_and_missing_quotes(self):
        self.read.side_effect = [dict(xgb([XGB]), tc=2)]
        with self.assertRaises(ValueError):
            archive.fetch_day_xuangubao(FULL, 0)
        self.read.side_effect = [xgb([dict(XGB, turnover_ratio=None)]), xgb([]), xgb([])]
        result = archive.fetch_day_xuangubao(FULL, 0)
        self.assertEqual(result["maxB"], 3)
        self.assertNotIn("ladder", result)

    def test_backfill_window_and_non_destructive_refresh(self):
        bars = [{"ymd": f"202601{d:02d}", "full": f"2026-01-{d:02d}", "pct": 0} for d in range(1,32)]
        good = archive._summary([ITEM], 1, 0, 0, 0, "em")
        summary = {k:v for k,v in good.items() if k != "ladder"}
        db = {b["ymd"]: summary for b in bars}
        db["20260101"] = db["20260131"] = good
        with tempfile.TemporaryDirectory() as tmp, redirect_stdout(io.StringIO()):
            primary, mirror = (Path(tmp)/name for name in ["main.json", "mirror.json"])
            primary.write_text(json.dumps(db))
            with patch.object(archive, "OUT_MAIN", primary), patch.object(archive, "OUT_DOCS", mirror), \
                 patch.object(archive, "fetch_sse_calendar", return_value=bars), \
                 patch.object(archive, "fetch_one_day") as fetch:
                fetch.side_effect = lambda b, _: (b["ymd"], summary if b is bars[-1] else good)
                archive.main()
                self.assertEqual(fetch.call_count, 30)
                self.assertEqual(primary.read_bytes(), mirror.read_bytes())
                data = json.loads(primary.read_text())
                self.assertNotIn("ladder", data["20260101"])
                self.assertEqual(data["20260131"], good)
                self.assertEqual(sum(archive._valid_ladder(e) for e in data.values()), 30)
                fetch.reset_mock()
                archive.main()
                self.assertEqual(fetch.call_count, 3)
