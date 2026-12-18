#!/usr/bin/env python3
"""구루픽 거시 지표 스냅샷(app/src/data/macro.json) 갱신.

매일 06:30 KST `update-sec-data` 워크플로가 실행하는
scripts/fetch_sec_form4.py 꼬리에서 함께 호출된다(별도 워크플로 수정 없이 연동).

공개 데이터만 쓰고 API 키가 필요 없다.
  · 연방기금 목표 범위  FRED DFEDTARU / DFEDTARL
  · 미국 CPI 전년비      FRED CPIAUCSL (BLS CPI-U, 계절조정)
  · 미국 2년물 금리      FRED DGS2
  · FOMC 회의 일정       federalreserve.gov/monetarypolicy/fomccalendars.htm

실패한 항목은 기존 macro.json 값을 그대로 둔다(부분 갱신).
GitHub Actions 안에서 실행되면 바뀐 경우에만 macro.json 만 커밋·푸시한다.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import io
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "app" / "src" / "data" / "macro.json"
OUT_REL = "app/src/data/macro.json"

KST = dt.timezone(dt.timedelta(hours=9))
UA = "Mozilla/5.0 (compatible; GuruPick macro snapshot; +https://baebae-creator.github.io/Guru/)"

FRED_CSV = "https://fred.stlouisfed.org/graph/fredgraph.csv?id={series}&cosd={cosd}"
FOMC_URL = "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"

SOURCES = {
    "fedFunds": "https://fred.stlouisfed.org/series/DFEDTARU",
    "cpi": "https://fred.stlouisfed.org/series/CPIAUCSL",
    "treasury2y": "https://fred.stlouisfed.org/series/DGS2",
    "fomc": FOMC_URL,
}

MONTHS = {
    "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6,
    "july": 7, "august": 8, "september": 9, "october": 10, "november": 11, "december": 12,
}
MON_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def fetch_text(url: str, timeout: int = 25) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return res.read().decode("utf-8", errors="replace")


def fred_rows(series: str, cosd: str) -> list[tuple[str, str]]:
    """FRED CSV → [(YYYY-MM-DD, 원문값)]. 결측치는 '' 로 남긴다."""
    text = fetch_text(FRED_CSV.format(series=series, cosd=cosd))
    out: list[tuple[str, str]] = []
    for row in csv.reader(io.StringIO(text)):
        if not row or row[0].strip() in ("DATE", "observation_date"):
            continue
        if len(row) < 2:
            continue
        out.append((row[0].strip(), row[1].strip()))
    return out


def _num(v: str) -> float | None:
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


# ── 연방기금 목표 범위 ────────────────────────────────────────────────────


def fetch_fed_funds(prev: dict | None) -> dict | None:
    cosd = (dt.date.today() - dt.timedelta(days=540)).isoformat()
    up = fred_rows("DFEDTARU", cosd)
    lo = fred_rows("DFEDTARL", cosd)
    both = [(d, _num(u), _num(l)) for (d, u), (_, l) in zip(up, lo)]
    valid = [r for r in both if r[1] is not None and r[2] is not None]
    if not valid:
        return prev
    last_date, upper, lower = valid[-1]
    # 목표 범위가 마지막으로 바뀐 날(그 날부터 지금 범위 유지)
    effective = last_date
    for i in range(len(valid) - 1, 0, -1):
        if (valid[i][1], valid[i][2]) != (valid[i - 1][1], valid[i - 1][2]):
            effective = valid[i][0]
            break
    return {
        "lower": round(lower, 2),
        "upper": round(upper, 2),
        "effectiveDate": effective,
        "asOfDate": last_date,
        "source": "FRED DFEDTARU/DFEDTARL (FOMC target range)",
        "url": SOURCES["fedFunds"],
    }


# ── CPI ────────────────────────────────────────────────────────────────


def fetch_cpi(prev: dict | None) -> dict | None:
    rows = fred_rows("CPIAUCSL", (dt.date.today() - dt.timedelta(days=800)).isoformat())
    valid = [(d[:7], _num(v)) for d, v in rows if _num(v) is not None]
    if len(valid) < 13:
        return prev
    period, latest = valid[-1]
    y, m = (int(x) for x in period.split("-"))
    prev_year_period = f"{y - 1:04d}-{m:02d}"
    base = next((v for p, v in reversed(valid) if p == prev_year_period), None)
    if base is None or base == 0:
        return prev
    yoy = (latest / base - 1.0) * 100.0
    prev_idx = next((v for p, v in reversed(valid[:-1]) if p != period), None)
    mom = (latest / prev_idx - 1.0) * 100.0 if prev_idx else None
    return {
        "yoyPct": round(yoy, 2),
        "momPct": round(mom, 2) if mom is not None else None,
        "period": period,
        "index": round(latest, 3),
        "baseIndex": round(base, 3),
        "source": "FRED CPIAUCSL (BLS CPI-U, seasonally adjusted)",
        "url": SOURCES["cpi"],
    }


# ── 미국 2년물 ──────────────────────────────────────────────────────────


def fetch_treasury2y(prev: dict | None) -> dict | None:
    rows = fred_rows("DGS2", (dt.date.today() - dt.timedelta(days=60)).isoformat())
    valid = [(d, _num(v)) for d, v in rows if _num(v) is not None]
    if not valid:
        return prev
    date, value = valid[-1]
    prev_val = valid[-2][1] if len(valid) >= 2 else None
    return {
        "yieldPct": round(value, 2),
        "prevYieldPct": round(prev_val, 2) if prev_val is not None else None,
        "changeBp": round((value - prev_val) * 100.0, 1) if prev_val is not None else None,
        "date": date,
        "source": "FRED DGS2",
        "url": SOURCES["treasury2y"],
    }


# ── FOMC 일정 ──────────────────────────────────────────────────────────


def parse_fomc(html: str) -> list[dict]:
    """연준 페이지의 연도별 패널 → [{start, end, label, sep}] (모든 연도, 날짜순)."""
    out: list[dict] = []
    heads = list(re.finditer(r'<h4>\s*<a id="\d+">\s*(\d{4}) FOMC Meetings\s*</a>\s*</h4>', html))
    for i, m in enumerate(heads):
        year = int(m.group(1))
        seg = html[m.end(): heads[i + 1].start() if i + 1 < len(heads) else len(html)]
        rows = re.findall(
            r'<div class="[^"]*fomc-meeting__month[^"]*"[^>]*>(.*?)</div>\s*'
            r'<div class="[^"]*fomc-meeting__date[^"]*"[^>]*>(.*?)</div>',
            seg,
            re.S,
        )
        for mon_html, date_html in rows:
            mon_txt = re.sub(r"<[^>]+>", "", mon_html).strip().lower()
            date_txt = re.sub(r"<[^>]+>", "", date_html).strip()
            month = MONTHS.get(mon_txt)
            dm = re.match(r"(\d{1,2})\s*[-–]\s*(\d{1,2})", date_txt)
            if not month or not dm:
                continue
            d1, d2 = int(dm.group(1)), int(dm.group(2))
            try:
                start = dt.date(year, month, d1)
                end = dt.date(year, month, d2)
            except ValueError:
                continue
            if end < start:
                end = dt.date(year, month, d1)
            sep = date_txt.rstrip().endswith("*")
            label = f"{MON_SHORT[month - 1]} {d1}–{d2}, {year}" if d1 != d2 else f"{MON_SHORT[month - 1]} {d1}, {year}"
            out.append({
                "start": start.isoformat(),
                "end": end.isoformat(),
                "label": label,
                "sep": sep,
            })
    out.sort(key=lambda x: x["start"])
    return out


def fetch_fomc(today: dt.date, prev: list | None) -> list:
    try:
        html = fetch_text(FOMC_URL)
        all_m = parse_fomc(html)
        upcoming = [m for m in all_m if dt.date.fromisoformat(m["end"]) >= today]
        upcoming = upcoming[:8]
        if upcoming:
            return upcoming
    except Exception as e:  # noqa: BLE001
        print(f"  · FOMC 일정 실패(기존 값 유지): {e}", flush=True)
    return prev or []


# ── 조립 ───────────────────────────────────────────────────────────────


def build_payload(prev: dict | None) -> dict:
    now = dt.datetime.now(KST)
    prev = prev or {}
    payload = {
        "updatedAt": now.isoformat(timespec="seconds"),
        "fedFunds": fetch_fed_funds(prev.get("fedFunds")),
        "cpi": fetch_cpi(prev.get("cpi")),
        "treasury2y": fetch_treasury2y(prev.get("treasury2y")),
        "fomc": fetch_fomc(now.date(), prev.get("fomc")),
        "fomcSource": FOMC_URL,
        "sources": SOURCES,
    }
    return payload


def _comparable(payload: dict | None) -> str:
    if not payload:
        return ""
    copy = dict(payload)
    copy.pop("updatedAt", None)
    return json.dumps(copy, sort_keys=True, ensure_ascii=False)


def update_macro(out_path: Path | str = OUT, commit: bool = False) -> bool:
    """macro.json 갱신. 내용이 실제로 바뀌었으면 True."""
    out_path = Path(out_path)
    try:
        prev = json.loads(out_path.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        prev = None

    try:
        payload = build_payload(prev)
    except Exception as e:  # noqa: BLE001 — SEC 파이프라인을 막지 않는다
        print(f"  · 거시 지표 갱신 실패(무시): {e}", flush=True)
        return False

    if prev is not None and _comparable(prev) == _comparable(payload):
        print("  · macro.json 변동 없음 — 건너뜀", flush=True)
        return False

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"  · macro.json 갱신: Fed {payload['fedFunds']['lower']:.2f}–{payload['fedFunds']['upper']:.2f}% "
          f"· CPI {payload['cpi']['yoyPct']:.2f}% ({payload['cpi']['period']}) "
          f"· 2Y {payload['treasury2y']['yieldPct']:.2f}% · FOMC {len(payload['fomc'])}건", flush=True)

    if commit:
        commit_and_push(out_path)
    return True


def commit_and_push(out_path: Path) -> None:
    """GitHub Actions 체크아웃에서 macro.json 만 커밋·푸시한다(실패해도 예외를 삼킨다)."""
    try:
        if out_path.resolve() != OUT.resolve():
            return
        subprocess.run(["git", "add", "--", OUT_REL], cwd=ROOT, check=True)
        staged = subprocess.run(["git", "diff", "--cached", "--quiet", "--", OUT_REL], cwd=ROOT)
        if staged.returncode == 0:
            return
        stamp = dt.datetime.now(KST).strftime("%Y-%m-%d")
        subprocess.run(
            ["git", "-c", "user.name=github-actions[bot]",
             "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
             "commit", "-m", f"chore(macro): 거시 지표 자동 갱신 {stamp}", "--", OUT_REL],
            cwd=ROOT, check=True,
        )
        subprocess.run(["git", "push"], cwd=ROOT, check=True)
        print("  · macro.json 커밋·푸시 완료", flush=True)
    except Exception as e:  # noqa: BLE001
        print(f"  · macro.json 커밋·푸시 실패(무시): {e}", flush=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--commit", action="store_true", help="바뀌면 macro.json 을 git 커밋·푸시")
    args = ap.parse_args()
    changed = update_macro(args.out, commit=args.commit)
    return 0 if (changed or Path(args.out).exists()) else 1


if __name__ == "__main__":
    sys.exit(main())
