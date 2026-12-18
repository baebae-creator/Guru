#!/usr/bin/env python3
"""앱 데이터(gurus_13f.json, form4_gurus.json) 무결성 검증.

자동 갱신 워크플로가 커밋하기 전에 실행한다. 실패하면 0이 아닌 코드로 끝나 커밋을 막는다.

  python3 scripts/validate_data.py
"""
from __future__ import annotations

import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D13 = os.path.join(ROOT, "app", "src", "data", "gurus_13f.json")
D4 = os.path.join(ROOT, "app", "src", "data", "form4_gurus.json")
DM = os.path.join(ROOT, "app", "src", "data", "macro.json")

errors: list[str] = []
warns: list[str] = []


def fail(msg: str) -> None:
    errors.append(msg)


def check(cond: bool, msg: str) -> None:
    if not cond:
        fail(msg)


def main() -> int:
    d = json.load(open(D13, encoding="utf-8"))
    f4 = json.load(open(D4, encoding="utf-8"))
    gurus = d.get("gurus", [])
    g_merged = len(gurus) + sum(1 for g in f4.get("gurus", []) if g["id"] != "jensen")

    # 1) 구루 풀: 100명 이상, CIK 중복 없음
    check(g_merged >= 100, f"merged guru count {g_merged} < 100")
    check(len({g["id"] for g in gurus}) == len(gurus), "duplicate guru ids in gurus_13f.json")
    ciks = [g["cik"] for g in gurus if g.get("cik")]
    check(len(ciks) == len(set(ciks)), "duplicate CIKs in gurus_13f.json")
    with_data = [g for g in gurus if g.get("holdings")]
    check(len(with_data) >= 75, f"13F gurus with holdings {len(with_data)} < 75")

    # 2) 13F 보유·다분기 추이·예상 평단가
    quarters = d.get("quarterDates") or []
    check(len(quarters) >= 4, f"quarterDates {len(quarters)} < 4")
    n_est = n_prem = n_trend = n_hold = 0
    for g in with_data:
        check(bool(g.get("reportDate")), f"{g['id']}: reportDate missing")
        check(g.get("positionCount") == g.get("holdingsTotal") or g.get("holdingsTotal", 0) >= len(g["holdings"]),
              f"{g['id']}: positionCount mismatch")
        qs = g.get("quarters") or []
        check(len(qs) >= 1, f"{g['id']}: quarters missing")
        check(len(qs) == len(set(qs)), f"{g['id']}: duplicate quarters")
        for h in g["holdings"]:
            n_hold += 1
            tr = h.get("trend")
            check(isinstance(tr, list) and len(tr) == len(qs), f"{g['id']}/{h['cusip']}: trend length")
            if isinstance(tr, list) and len(tr) == len(qs) and tr[-1] is not None:
                n_trend += 1
                if abs(tr[-1] - h["weight"]) > 0.0011:
                    fail(f"{g['id']}/{h['cusip']}: trend[-1] {tr[-1]} != weight {h['weight']}")
                if any(x is not None and (x < 0 or x > 1.001) for x in tr):
                    fail(f"{g['id']}/{h['cusip']}: trend out of range")
            ea = h.get("estAvg")
            if ea is not None:
                check(isinstance(ea, (int, float)) and ea > 0 and math.isfinite(ea),
                      f"{g['id']}/{h['cusip']}: bad estAvg {ea}")
                n_est += 1
            pr = h.get("premiumPct")
            if pr is not None:
                check(isinstance(pr, (int, float)) and math.isfinite(pr) and -100 < pr < 5000,
                      f"{g['id']}/{h['cusip']}: bad premiumPct {pr}")
                n_prem += 1
                check(h.get("price") is not None and h.get("estAvg") is not None,
                      f"{g['id']}/{h['cusip']}: premium without price/estAvg")
    check(n_hold > 0 and n_est / n_hold >= 0.9, f"estAvg coverage {n_est}/{n_hold}")
    check(n_prem / n_hold >= 0.5, f"premium coverage {n_prem}/{n_hold}")
    check(n_trend / n_hold >= 0.95, f"trend coverage {n_trend}/{n_hold}")

    # 3) Overlap / stocks / consensus
    overlap = d.get("overlap") or []
    check(len(overlap) >= 30, f"overlap entries {len(overlap)} < 30")
    for o in overlap[:20]:
        check(o["holderCount"] >= 2, f"overlap {o['ticker']} holderCount {o['holderCount']}")
        check(o["newBuyerCount"] <= o["buyerCount"] <= o["holderCount"], f"overlap {o['ticker']} counts")
    # 시세·괴리율은 구루당 상위 20종목(티커 매핑 분)에만 붙는다 — 나머지는 estAvg 만 있고 premium 은 없을 수 있다.
    with_prem = sum(1 for o in overlap for h in o["holders"] if h.get("premiumPct") is not None)
    check(with_prem >= 100, f"overlap holders with premium {with_prem} < 100")
    stocks = d.get("stocks") or []
    check(len(stocks) >= 300, f"stocks {len(stocks)} < 300")
    check(any("estAvg" in h for s in stocks for h in s["holders"]), "stocks holders have no estAvg")
    cons = d.get("consensus") or []
    check(len(cons) >= 20, f"consensus {len(cons)} < 20")
    for c in cons:
        check(c["buyerCount"] >= 2, f"consensus {c['issuer']} buyerCount<2")

    # 4) FRESH 13D
    f13 = d.get("fresh13d") or []
    check(len(f13) >= 20, f"fresh13d {len(f13)} < 20")
    activist = [b for b in f13 if b.get("stance") == "activist"]
    check(len(activist) >= 10, f"fresh13d activist {len(activist)} < 10")
    check(all(b.get("guruId") for b in f13), "fresh13d missing guruId")
    guru_ids = {g["id"] for g in gurus}
    for b in f13:
        check(b["guruId"] in guru_ids, f"fresh13d unknown guru {b['guruId']}")
        check(bool(b.get("issuer")), f"fresh13d {b.get('accession')}: issuer missing")
        check(bool(b.get("url", "").startswith("https://www.sec.gov/Archives/")), f"fresh13d bad url {b.get('url')}")
        check(b.get("form", "").startswith("SC 13"), f"fresh13d bad form {b.get('form')}")
        check(b.get("purposeKo"), f"fresh13d {b.get('accession')}: purposeKo missing")
        if b.get("stance") == "13D" or b.get("form", "").startswith("SC 13D"):
            check(b.get("purpose") is not None, f"13D {b.get('accession')}: purpose missing")
    pct = [b for b in f13 if b.get("percent") is not None or b.get("below5")]
    check(len(pct) / len(f13) >= 0.8, f"fresh13d percent coverage {len(pct)}/{len(f13)}")
    tick = [b for b in f13 if b.get("ticker")]
    check(len(tick) / len(f13) >= 0.7, f"fresh13d ticker coverage {len(tick)}/{len(f13)}")

    # 5) Form 4
    ins = f4.get("gurus", [])
    check(len(ins) >= 30, f"form4 insiders {len(ins)} < 30")
    check(len({g["cik"] for g in ins}) == len(ins), "duplicate CIKs in form4_gurus.json")
    for g in ins:
        fm = g.get("form4") or {}
        check(bool(fm.get("ticker")), f"form4 {g['id']}: ticker missing")
        check(len(fm.get("transactions") or []) >= 1, f"form4 {g['id']}: no transactions")

    # 6) 거시 지표 스냅샷(macro.json) — 없으면 경고, 있으면 형식 검사
    try:
        m = json.load(open(DM, encoding="utf-8"))
        ff, cpi, t2 = m.get("fedFunds") or {}, m.get("cpi") or {}, m.get("treasury2y") or {}
        check(isinstance(ff.get("upper"), (int, float)) and isinstance(ff.get("lower"), (int, float))
              and 0 < ff["lower"] <= ff["upper"] < 20, "macro.fedFunds range invalid")
        check(isinstance(cpi.get("yoyPct"), (int, float)) and -10 < cpi["yoyPct"] < 30, "macro.cpi.yoyPct invalid")
        check(bool(cpi.get("period")), "macro.cpi.period missing")
        check(isinstance(t2.get("yieldPct"), (int, float)) and 0 < t2["yieldPct"] < 20, "macro.treasury2y invalid")
        fomc = m.get("fomc") or []
        check(len(fomc) >= 1, "macro.fomc empty")
        prev_start = ""
        for e in fomc:
            check(bool(e.get("start")) and bool(e.get("end")) and e["end"] >= e["start"], f"macro.fomc bad entry {e}")
            check(e.get("start", "") >= prev_start, "macro.fomc not sorted")
            prev_start = e.get("start", "")
        print(f"macro updatedAt={m.get('updatedAt')} fed={ff.get('lower')}–{ff.get('upper')}% "
              f"cpi={cpi.get('yoyPct')}% ({cpi.get('period')}) 2y={t2.get('yieldPct')}% fomc={len(fomc)}")
    except FileNotFoundError:
        warns.append("macro.json missing")

    print(f"gurus merged={g_merged} (13F {len(gurus)}, with data {len(with_data)}) · quarters={len(quarters)}")
    print(f"holdings={n_hold} estAvg={n_est} premium={n_prem} trend={n_trend}")
    print(f"overlap={len(overlap)} stocks={len(stocks)} consensus={len(cons)} fresh13d={len(f13)} "
          f"(13D {len(activist)}) form4={len(ins)}")
    if warns:
        for w in warns:
            print("WARN:", w)
    if errors:
        print(f"\n{len(errors)} validation error(s):")
        for e in errors[:40]:
            print(" -", e)
        return 1
    print("data validation OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
