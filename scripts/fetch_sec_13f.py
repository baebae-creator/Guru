#!/usr/bin/env python3
"""
GuruFollow — SEC EDGAR 13F-HR 수집/파싱 스크립트

실제 SEC EDGAR 공시(data.sec.gov, www.sec.gov/Archives)에서 주요 펀드의 최신 13F-HR
information table XML을 받아 파싱하고, 앱이 쓰는 `app/src/data/gurus_13f.json`을 만든다.
가짜 보유 종목은 만들지 않는다. 네트워크가 실패하면 캐시(.sec-cache)만 사용하고,
그 사실을 JSON의 warnings에 남긴다.

사용법
  python3 scripts/fetch_sec_13f.py                # 13F 수집 + 13F 기반 수익률 계산
  python3 scripts/fetch_sec_13f.py --no-prices    # 가격 조회 없이 13F만 (오프라인 테스트)
  python3 scripts/fetch_sec_13f.py --out <path>   # 출력 경로 지정

SEC 요구사항: User-Agent에 연락처를 넣고 초당 10회 이하로 요청한다(아래 RATE_LIMIT).
"""
from __future__ import annotations

import argparse
import gzip
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, ".sec-cache")
DEFAULT_OUT = os.path.join(ROOT, "app", "src", "data", "gurus_13f.json")

USER_AGENT = "GuruFollow research app (contact: qkdehdeld@gmail.com)"
RATE_LIMIT = 0.15  # seconds between SEC requests
_last_request = 0.0
WARNINGS: list[str] = []

# ---------------------------------------------------------------------------
# 구루 목록. cik 는 data.sec.gov/submissions/CIK##########.json 의 name 으로 검증한다.
# cagr 이 None 이면 "공개 연평균 수익률 미공개" → 13F 계산 수익률로 정렬한다.
# ---------------------------------------------------------------------------
GURUS = [
    dict(id="simons", ko="짐 사이먼스", en="Jim Simons", fund="Renaissance Technologies",
         short="Renaissance", cik="0001037389", cagr=39.1, period="1988–2018",
         basis="메달리온 펀드 순수익률(보도 기준)",
         note="13F에는 메달리온 펀드가 아닌 르네상스의 다른 펀드 보유 종목이 나옵니다. 메달리온은 13F 공시 대상이 아닙니다."),
    dict(id="robertson", ko="줄리언 로버트슨", en="Julian Robertson", fund="Tiger Management",
         short="Tiger", cik=None, cagr=31.7, period="1980–1998",
         basis="타이거 펀드 순수익률(보도 기준)",
         note="타이거 매니지먼트는 2000년 펀드를 청산해 현재 13F 공시가 없습니다."),
    dict(id="soros", ko="조지 소로스", en="George Soros", fund="Soros Fund Management",
         short="Soros Fund", cik="0001029160", cagr=30.0, period="1969–2000",
         basis="퀀텀 펀드 연평균(보도 기준)", note=None),
    dict(id="druckenmiller", ko="스탠리 드러켄밀러", en="Stanley Druckenmiller", fund="Duquesne Family Office",
         short="Duquesne", cik="0001536411", cagr=30.0, period="1986–2010",
         basis="듀케인 펀드 연평균(보도 기준)", note=None),
    dict(id="cohen", ko="스티븐 코헨", en="Steven Cohen", fund="Point72 Asset Management",
         short="Point72", cik="0001603466", cagr=29.0, period="1992–2013",
         basis="SAC 캐피털 연평균(보도 기준)", note=None),
    dict(id="tudor", ko="폴 튜더 존스", en="Paul Tudor Jones", fund="Tudor Investment Corp",
         short="Tudor", cik="0000923093", cagr=27.2, period="1984–2010",
         basis="튜더 퓨처스 펀드 연평균(보도 기준)", note=None),
    dict(id="tepper", ko="데이비드 테퍼", en="David Tepper", fund="Appaloosa LP",
         short="Appaloosa", cik="0001656456", cagr=25.0, period="1993–2024",
         basis="아팔루사 연평균(보도 기준)", note=None),
    dict(id="loeb", ko="댄 로브", en="Dan Loeb", fund="Third Point LLC",
         short="Third Point", cik="0001040273", cagr=20.0, period="1995–2024",
         basis="서드포인트 총수익률 기준(비용 차감 전)", note=None),
    dict(id="buffett", ko="워런 버핏", en="Warren Buffett", fund="Berkshire Hathaway",
         short="Berkshire", cik="0001067983", cagr=19.9, period="1965–2024",
         basis="버크셔 주당 장부가 연평균(주주서한)", note=None),
    dict(id="griffin", ko="켄 그리핀", en="Ken Griffin", fund="Citadel Advisors",
         short="Citadel", cik="0001423053", cagr=19.0, period="1990–2024",
         basis="시타델 플래그십 순수익률(보도 기준)", note=None),
    dict(id="klarman", ko="세스 클라만", en="Seth Klarman", fund="Baupost Group",
         short="Baupost", cik="0001061768", cagr=17.0, period="1983–2024",
         basis="바우포스트 순수익률(보도 기준)", note=None),
    dict(id="ackman", ko="빌 애크먼", en="Bill Ackman", fund="Pershing Square Capital Management",
         short="Pershing Square", cik="0001336528", cagr=16.9, period="2004–2020",
         basis="퍼싱스퀘어 순수익률(보도 기준)", note=None),
    dict(id="dalio", ko="레이 달리오", en="Ray Dalio", fund="Bridgewater Associates",
         short="Bridgewater", cik="0001350694", cagr=13.0, period="1991–2016",
         basis="퓨어 알파 순수익률(보도 기준)", note="13F에는 퓨어 알파가 아닌 브리지워터의 상장주식 보유분만 나옵니다."),
    dict(id="icahn", ko="칼 아이칸", en="Carl Icahn", fund="Icahn Capital",
         short="Icahn", cik=None, cagr=10.0, period="1994–2024",
         basis="아이칸 엔터프라이즈 주주수익률 기준", note="아이칸 캐피털은 13F-NT(보유내역 타사 제출)만 제출해 앱에서 보유 종목을 표시할 수 없습니다."),
    # 공개 연평균 수익률이 널리 확정되지 않은 구루 — 13F 계산 수익률로 정렬
    dict(id="lilu", ko="리루", en="Li Lu", fund="Himalaya Capital Management",
         short="Himalaya", cik="0001709323", cagr=None, period=None, basis=None, note=None),
    dict(id="hohn", ko="크리스 혼", en="Christopher Hohn", fund="TCI Fund Management",
         short="TCI", cik="0001647251", cagr=None, period=None, basis=None, note=None),
    dict(id="coleman", ko="체이스 콜먼", en="Chase Coleman", fund="Tiger Global Management",
         short="Tiger Global", cik="0001167483", cagr=None, period=None, basis=None, note=None),
    dict(id="mandel", ko="스티브 맨델", en="Steve Mandel", fund="Lone Pine Capital",
         short="Lone Pine", cik="0001061165", cagr=None, period=None, basis=None, note=None),
    dict(id="halvorsen", ko="올레 할보르센", en="Ole Andreas Halvorsen", fund="Viking Global Investors",
         short="Viking", cik="0001103804", cagr=None, period=None, basis=None, note=None),
    dict(id="laffont", ko="필립 라퐁", en="Philippe Laffont", fund="Coatue Management",
         short="Coatue", cik="0001135730", cagr=None, period=None, basis=None, note=None),
    dict(id="englander", ko="이지 잉글랜더", en="Izzy Englander", fund="Millennium Management",
         short="Millennium", cik="0001273087", cagr=None, period=None, basis=None, note=None),
    # ── 2026-12-11 추가: 거대 기업가·국부펀드·기업 투자 13F ──────────────────
    dict(id="gates", ko="빌 게이츠", en="Bill Gates", fund="Bill & Melinda Gates Foundation Trust",
         short="Gates Foundation", cik="0001166559", cagr=None, period=None, basis=None,
         note="빌 게이츠 개인 계좌가 아니라 게이츠 재단 트러스트의 13F입니다. 재단 기금의 미국 상장주식 보유분만 나옵니다."),
    dict(id="son", ko="손정의", en="Masayoshi Son", fund="SoftBank Group",
         short="SoftBank", cik="0001065521", cagr=None, period=None, basis=None,
         note="손정의 개인이 아니라 소프트뱅크 그룹 법인의 13F입니다. 비전펀드의 비상장·해외 투자는 대부분 빠집니다."),
    dict(id="thiel", ko="피터 틸", en="Peter Thiel", fund="Thiel Macro",
         short="Thiel Macro", cik="0001562087", cagr=None, period=None, basis=None, note=None),
    dict(id="baron", ko="론 바론", en="Ron Baron", fund="Baron Capital (BAMCO)",
         short="Baron", cik="0001017918", cagr=None, period=None, basis=None,
         note="론 바론이 이끄는 바론 캐피털의 13F입니다. 테슬라를 장기 보유한 것으로 유명합니다."),
    dict(id="nvidia", ko="젠슨 황", en="Jensen Huang", fund="NVIDIA Corp (자사 13F)",
         short="NVIDIA", cik="0001045810", cagr=None, period=None, basis=None,
         note="젠슨 황이 이끄는 NVIDIA 법인의 투자 포트폴리오 13F입니다. 개인 계좌가 아닙니다."),
    dict(id="alphabet", ko="순다르 피차이", en="Sundar Pichai", fund="Alphabet (자사 13F)",
         short="Alphabet", cik="0001652044", cagr=None, period=None, basis=None,
         note="알파벳 법인의 투자 포트폴리오 13F입니다. 구글 모회사의 상장주식 보유분만 나옵니다."),
    dict(id="nps", ko="국민연금", en="National Pension Service", fund="National Pension Service",
         short="NPS", cik="0001608046", cagr=None, period=None, basis=None,
         note="국민연금공단이 미국 SEC에 제출하는 13F입니다. 국내 주식·채권 보유는 포함되지 않습니다."),
    dict(id="pif", ko="사우디 국부펀드", en="Public Investment Fund", fund="Public Investment Fund (PIF)",
         short="PIF", cik="0001767640", cagr=None, period=None, basis=None,
         note="사우디 국부펀드(PIF)의 미국 상장주식 13F입니다."),
    dict(id="nbim", ko="노르웨이 국부펀드", en="Norges Bank Investment Mgmt", fund="Norges Bank (NBIM)",
         short="NBIM", cik="0001374170", cagr=None, period=None, basis=None,
         note="노르웨이 국부펀드(NBIM)를 운용하는 노르웨이은행의 13F입니다. 세계 최대 국부펀드입니다."),
    dict(id="ark", ko="캐시 우드", en="Cathie Wood", fund="ARK Investment Management",
         short="ARK", cik="0001697748", cagr=None, period=None, basis=None,
         note="캐시 우드가 이끄는 ARK 인베스트의 13F입니다. ETF 운용사라 보유 종목이 많습니다."),
    dict(id="oaktree", ko="하워드 막스", en="Howard Marks", fund="Oaktree Capital Management",
         short="Oaktree", cik="0000949509", cagr=None, period=None, basis=None,
         note="하워드 막스가 공동 창업한 오크트리의 13F입니다. 최근 분기가 13F-NT로 접수되면 직전 13F-HR을 보여 줍니다."),
]


# ---------------------------------------------------------------------------
# HTTP
# ---------------------------------------------------------------------------
def _fetch(url: str, binary: bool = False, retries: int = 3):
    global _last_request
    os.makedirs(CACHE, exist_ok=True)
    key = re.sub(r"[^A-Za-z0-9._-]+", "_", url)[-180:]
    path = os.path.join(CACHE, key)
    if os.path.exists(path) and os.path.getsize(path) > 0:
        with open(path, "rb") as f:
            data = f.read()
        return data if binary else data.decode("utf-8", "replace")
    wait = RATE_LIMIT - (time.time() - _last_request)
    if wait > 0:
        time.sleep(wait)
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT,
                                                       "Accept-Encoding": "gzip, deflate",
                                                       "Accept": "*/*"})
            with urllib.request.urlopen(req, timeout=45) as r:
                data = r.read()
                if data[:2] == b"\x1f\x8b":
                    data = gzip.decompress(data)
            _last_request = time.time()
            with open(path, "wb") as f:
                f.write(data)
            return data if binary else data.decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            last_err = e
            time.sleep(1.5 * (attempt + 1))
    msg = f"SEC 요청 실패: {url} ({last_err})"
    WARNINGS.append(msg)
    raise RuntimeError(msg)


def sec_json(url: str):
    return json.loads(_fetch(url))


# ---------------------------------------------------------------------------
# 13F
# ---------------------------------------------------------------------------
def _strip_ns(tag: str) -> str:
    return tag.split("}")[-1]


def list_13f(cik: str):
    """제출된 13F 목록(최신순)."""
    d = sec_json(f"https://data.sec.gov/submissions/CIK{cik}.json")
    f = d["filings"]["recent"]
    rows = []
    for i, form in enumerate(f["form"]):
        if form.startswith("13F-HR"):
            rows.append(dict(form=form, filingDate=f["filingDate"][i], reportDate=f["reportDate"][i],
                             accession=f["accessionNumber"][i], primaryDoc=f["primaryDocument"][i]))
    rows.sort(key=lambda r: (r["reportDate"], r["filingDate"]), reverse=True)
    return d.get("name", ""), rows


_INFO_XML_CACHE: dict[str, list] = {}


def holdings_for(filing: dict) -> list[dict]:
    """13F-HR 공시의 information table XML을 찾아 보유 종목을 파싱한다."""
    acc = filing["accession"]
    key = acc
    if key in _INFO_XML_CACHE:
        return _INFO_XML_CACHE[key]
    acc_nodash = acc.replace("-", "")
    cik_int = str(int(filing["cik"]))
    index_url = f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{acc_nodash}/index.json"
    idx = sec_json(index_url)
    items = idx["directory"]["item"]
    xml_names = [it["name"] for it in items if it["name"].lower().endswith(".xml")]
    rows: list[dict] = []
    for name in xml_names:
        if name == "primary_doc.xml":
            continue
        url = f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{acc_nodash}/{name}"
        try:
            raw = _fetch(url)
        except RuntimeError:
            continue
        if "informationTable" not in raw:
            continue
        try:
            root = ET.fromstring(raw)
        except ET.ParseError:
            continue
        for node in root.iter():
            if _strip_ns(node.tag) != "infoTable":
                continue
            rec = {}
            for child in node.iter():
                t = _strip_ns(child.tag)
                if t in ("nameOfIssuer", "titleOfClass", "cusip", "value",
                         "sshPrnamt", "sshPrnamtType", "putCall", "investmentDiscretion"):
                    rec[t] = (child.text or "").strip()
            if rec.get("cusip") and rec["cusip"].strip("0") != "":
                try:
                    rec["value"] = int(float(rec.get("value", "0") or 0))
                except ValueError:
                    rec["value"] = 0
                try:
                    rec["sshPrnamt"] = int(float(rec.get("sshPrnamt", "0") or 0))
                except ValueError:
                    rec["sshPrnamt"] = 0
                # 13F-NT 대용으로 내는 'NA/000000000/0' 자리표시 행은 버린다.
                if rec["value"] > 0 or rec["sshPrnamt"] > 0:
                    rows.append(rec)
        if rows:
            break
    _INFO_XML_CACHE[key] = rows
    return rows


def _fmt_usd(v: float) -> str:
    if v >= 1e9:
        return f"${v/1e9:,.1f}B"
    if v >= 1e6:
        return f"${v/1e6:,.0f}M"
    return f"${v:,.0f}"


def _aggregate(rows: list[dict]) -> dict:
    """같은 CUSIP(+put/call) 라인을 합산."""
    agg: dict[str, dict] = {}
    for r in rows:
        k = (r["cusip"], r.get("putCall", ""))
        cur = agg.get(k)
        if cur is None:
            agg[k] = dict(cusip=r["cusip"], issuer=r["nameOfIssuer"],
                          titleOfClass=r.get("titleOfClass", ""), putCall=r.get("putCall", ""),
                          value=r["value"], shares=r["sshPrnamt"], shareType=r.get("sshPrnamtType", "SH"))
        else:
            cur["value"] += r["value"]
            if r.get("sshPrnamtType", "SH") == cur["shareType"]:
                cur["shares"] += r["sshPrnamt"]
    return agg


def build_guru(g: dict) -> dict:
    out = dict(id=g["id"], nameKo=g["ko"], nameEn=g["en"], fund=g["fund"], fundShort=g["short"],
               cagr=g["cagr"], cagrPeriod=g["period"], cagrBasis=g["basis"],
               note=g["note"], cik=g["cik"], reportDate=None, filingDate=None,
               accession=None, formType=None, totalValue=None, positionCount=0,
               holdings=[], no13f=False, dataNote=None)

    if not g["cik"]:
        out["no13f"] = True
        out["dataNote"] = g["note"] or "현재 13F 공시가 없습니다."
        return out

    try:
        name, filings = list_13f(g["cik"])
    except RuntimeError:
        out["no13f"] = True
        out["dataNote"] = "SEC 공시 목록을 불러오지 못했습니다."
        return out
    if not filings:
        out["no13f"] = True
        out["dataNote"] = "SEC에 13F-HR 공시가 없습니다."
        return out

    # information table 이 실제로 있는 최신 13F-HR 을 고른다(13F-NT·수정본 대비).
    cur = None
    prev = None
    used = []
    for f in filings[:8]:
        f2 = dict(f, cik=g["cik"])
        try:
            rows = holdings_for(f2)
        except RuntimeError:
            continue
        if not rows or sum(r["value"] for r in rows) <= 0:
            continue
        used.append((f, rows))
        if cur is None:
            cur = (f, rows)
        elif f["reportDate"] != cur[0]["reportDate"]:
            prev = (f, rows)
            break
    if cur is None:
        out["no13f"] = True
        out["dataNote"] = "13F-HR information table을 읽지 못했습니다."
        return out

    f, rows = cur
    agg = _aggregate(rows)
    total = sum(a["value"] for a in agg.values())
    if total <= 0:
        out["no13f"] = True
        out["dataNote"] = "13F 보유 금액이 0으로 보고되었습니다."
        return out
    # 2023년 이전 공시는 천 달러 단위. 그때만 총액이 작으면 1000배 보정한다.
    if f["filingDate"] < "2023-01-01" and total < 5e8 and len(agg) > 3:
        for a in agg.values():
            a["value"] *= 1000
            a["shares"] *= 1000 if a["shareType"] == "SH" else 1
        total = sum(a["value"] for a in agg.values())

    prev_agg = _aggregate(prev[1]) if prev else {}

    holdings = []
    for (cusip, putcall), a in agg.items():
        w = a["value"] / total if total else 0
        p = prev_agg.get((cusip, putcall))
        if p is None:
            change, shares_prev, delta = "new", 0, None
        else:
            shares_prev = p["shares"]
            if a["shares"] > shares_prev * 1.001:
                change = "increase"
            elif a["shares"] < shares_prev * 0.999:
                change = "decrease"
            else:
                change = "unchanged"
            delta = (a["shares"] - shares_prev) / shares_prev if shares_prev else None
        holdings.append(dict(
            cusip=cusip, issuer=a["issuer"], titleOfClass=a["titleOfClass"],
            option=a["putCall"] or None, value=a["value"], shares=a["shares"],
            weight=round(w, 5), change=change, prevShares=shares_prev,
            sharesDelta=None if delta is None else round(delta, 4),
        ))
    holdings.sort(key=lambda h: h["value"], reverse=True)

    # 전 분기 대비 완전 청산 종목
    sold = []
    for (cusip, putcall), p in prev_agg.items():
        if (cusip, putcall) in agg:
            continue
        sold.append(dict(cusip=cusip, issuer=p["issuer"], titleOfClass=p["titleOfClass"],
                         option=p["putCall"] or None, prevValue=p["value"], prevShares=p["shares"]))
    sold.sort(key=lambda s: s["prevValue"], reverse=True)

    out.update(
        reportDate=f["reportDate"], filingDate=f["filingDate"], accession=f["accession"],
        formType=f["form"],
        totalValue=total, totalValueLabel=_fmt_usd(total), positionCount=len(holdings),
        holdings=holdings, soldOut=sold,
        prevReportDate=prev[0]["reportDate"] if prev else None,
    )
    latest_market = None
    if f["reportDate"] < "2026-09-30":
        out["dataNote"] = (f"최근 분기 13F는 13F-NT(보유내역 타사 제출)로 접수되어, "
                           f"마지막 13F-HR인 {f['reportDate']} 기준 데이터를 표시합니다.")
    return out


# ---------------------------------------------------------------------------
# CUSIP → 티커 (OpenFIGI) + 가격 (Yahoo Finance)
# ---------------------------------------------------------------------------
def cusip_to_ticker(cusips: list[str]) -> dict[str, str]:
    """OpenFIGI 무료 API(v3/mapping, 키 없이 10건/요청·25요청/분)로 미국 상장 티커를 찾는다."""
    out: dict[str, str] = {}
    cache_path = os.path.join(CACHE, "cusip_ticker.json")
    if os.path.exists(cache_path):
        with open(cache_path) as f:
            out = json.load(f)
    todo = [c for c in cusips if c not in out]
    for i in range(0, len(todo), 10):
        batch = todo[i:i + 10]
        body = json.dumps([{"idType": "ID_CUSIP", "idValue": c} for c in batch]).encode()
        req = urllib.request.Request("https://api.openfigi.com/v3/mapping", data=body,
                                     headers={"Content-Type": "application/json",
                                              "User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                res = json.loads(r.read())
        except Exception as e:  # noqa: BLE001
            WARNINGS.append(f"OpenFIGI 조회 실패({batch[:2]}…): {e}")
            time.sleep(2)
            continue
        for c, item in zip(batch, res):
            tick = None
            for d in item.get("data", []) or []:
                if d.get("exchCode") == "US" and d.get("marketSector") == "Equity":
                    tick = d.get("ticker")
                    break
            if not tick:
                for d in item.get("data", []) or []:
                    if d.get("marketSector") == "Equity":
                        tick = d.get("ticker")
                        break
            if tick:
                out[c] = tick.replace("/", "-").upper()
        with open(cache_path, "w") as f:
            json.dump(out, f, indent=0)
        time.sleep(2.6 if i + 10 < len(todo) else 0)
    return out


def yahoo_closes(tickers: list[str], start: str, end: str) -> dict[str, dict]:
    """Yahoo Finance chart API(키 불필요)에서 월봉 종가를 받아 날짜→종가로 저장."""
    cache_path = os.path.join(CACHE, "prices.json")
    cache = {}
    if os.path.exists(cache_path):
        with open(cache_path) as f:
            cache = json.load(f)
    p1 = int(datetime.strptime(start, "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp())
    p2 = int(datetime.strptime(end, "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp()) + 3 * 86400
    for t in tickers:
        key = f"{t}|{start}|{end}"
        if key in cache:
            continue
        url = (f"https://query1.finance.yahoo.com/v8/finance/chart/{t}"
               f"?period1={p1}&period2={p2}&interval=1d&events=div%2Csplit")
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}),
                                        timeout=30) as r:
                data = json.loads(r.read())
            res = data["chart"]["result"][0]
            ts = res["timestamp"]
            close = res["indicators"]["quote"][0]["close"]
            adj = (res["indicators"].get("adjclose") or [{}])[0].get("adjclose") or close
            series = {}
            for i, tv in enumerate(ts):
                d = datetime.fromtimestamp(tv, tz=timezone.utc).strftime("%Y-%m-%d")
                c = adj[i] if adj and adj[i] is not None else close[i]
                if c is not None:
                    series[d] = round(float(c), 4)
            cache[key] = series
        except Exception as e:  # noqa: BLE001
            WARNINGS.append(f"Yahoo 가격 조회 실패 {t}: {e}")
            cache[key] = {}
        time.sleep(0.25)
    with open(cache_path, "w") as f:
        json.dump(cache, f)
    return {t: cache.get(f"{t}|{start}|{end}", {}) for t in tickers}


def _close_on_or_before(series: dict, date: str):
    best = None
    for d in sorted(series):
        if d <= date:
            best = series[d]
        else:
            break
    return best


def price_returns(gurus: list[dict], top_n: int = 25) -> None:
    """13F 보유 종목의 가격 변동으로 구루별 '13F 계산 수익률'을 추정한다.

    정의: 분기말(또는 1년 전 분기말)에 보고된 보유 종목을 그 시점 금액으로 가중해,
    다음 분기말/1년 뒤까지의 가격 수익률을 합산한다(배당 재투자 조정 종가 기준).
    매매 시점·레버리지·공매도·비상장 자산은 반영되지 않는 추정치다.
    """
    cusips = []
    for g in gurus:
        for h in g.get("holdings", [])[:top_n]:
            cusips.append(h["cusip"])
    cusips = sorted(set(cusips))
    mapping = cusip_to_ticker(cusips)
    tickers = sorted(set(mapping.values()))
    print(f"  · CUSIP {len(cusips)}개 중 {len(mapping)}개 티커 확인, 가격 조회 {len(tickers)}종목", flush=True)

    start_1y, start_q = "2025-09-29", "2026-06-29"
    end = "2026-09-30"
    px_1y = yahoo_closes(tickers, start_1y, end)
    px_q = yahoo_closes(tickers, start_q, end)

    def weighted(g: dict, px: Dict2, base_date: str, end_date: str):
        num = den = 0.0
        for h in g["holdings"][:top_n]:
            t = mapping.get(h["cusip"])
            if not t:
                continue
            series = px[t]
            a = _close_on_or_before(series, base_date)
            b = _close_on_or_before(series, end_date)
            if not a or not b:
                continue
            r = b / a - 1
            num += h["weight"] * r
            den += h["weight"]
        if den <= 0:
            return None, 0.0
        return num / den, den

    covered = 0
    for g in gurus:
        if not g.get("holdings"):
            continue
        covered += 1
        y, cov_y = weighted(g, px_1y, start_1y, end)
        q, cov_q = weighted(g, px_q, start_q, end)
        g["return13f"] = {
            "oneYear": None if y is None else round(y * 100, 1),
            "quarter": None if q is None else round(q * 100, 1),
            "coverageOneYear": round(cov_y, 3),
            "coverageQuarter": round(cov_q, 3),
            "method": "분기말 13F 보유 종목을 금액 비중으로 가중한 가격 수익률(배당 재투자 조정)",
        }
    print(f"  · 13F 수익률 계산: {covered}명", flush=True)


class Dict2(dict):
    pass


# ---------------------------------------------------------------------------
# 화면용 파생 데이터
# ---------------------------------------------------------------------------
def add_tickers(gurus: list[dict], top_n: int = 40) -> dict[str, str]:
    cusips = []
    for g in gurus:
        for h in g.get("holdings", [])[:top_n]:
            cusips.append(h["cusip"])
    mapping = cusip_to_ticker(sorted(set(cusips)))
    for g in gurus:
        for h in g.get("holdings", []):
            t = mapping.get(h["cusip"])
            if t:
                h["ticker"] = t
    return mapping


def build_consensus(gurus: list[dict]) -> list[dict]:
    """여러 구루가 같은 분기에 함께 산 종목(신규/확대)."""
    book: dict[str, dict] = {}
    for g in gurus:
        if not g.get("holdings"):
            continue
        for h in g["holdings"]:
            if h.get("option"):
                continue
            if h["change"] not in ("new", "increase"):
                continue
            key = h["cusip"]
            e = book.setdefault(key, dict(cusip=key, issuer=h["issuer"], ticker=h.get("ticker"),
                                          titleOfClass=h["titleOfClass"], buyers=[], sellers=[],
                                          totalValue=0))
            e["buyers"].append(dict(guruId=g["id"], nameKo=g["nameKo"], fundShort=g["fundShort"],
                                    weight=h["weight"], change=h["change"],
                                    sharesDelta=h.get("sharesDelta"), value=h["value"]))
            e["totalValue"] += h["value"]
    # 매도한 구루도 표시
    for g in gurus:
        for h in g.get("holdings", []) + g.get("soldOut", []):
            if h.get("option"):
                continue
            if h.get("change") in ("decrease",) or ("prevValue" in h):
                e = book.get(h["cusip"])
                if e:
                    e["sellers"].append(dict(guruId=g["id"], nameKo=g["nameKo"], fundShort=g["fundShort"],
                                             weight=h.get("weight", 0),
                                             change=h.get("change", "sold")))

    out = []
    for e in book.values():
        buyers = sorted(e["buyers"], key=lambda b: b["value"], reverse=True)
        out.append(dict(cusip=e["cusip"], issuer=e["issuer"], ticker=e["ticker"],
                        titleOfClass=e["titleOfClass"], buyerCount=len(buyers),
                        buyers=buyers, sellers=e["sellers"], totalValue=e["totalValue"],
                        totalValueLabel=_fmt_usd(e["totalValue"])))
    out.sort(key=lambda e: (e["buyerCount"], e["totalValue"]), reverse=True)
    return out


def build_by_stock(gurus: list[dict]) -> list[dict]:
    """종목 검색용: 종목별 보유 구루 목록."""
    book: dict[str, dict] = {}
    for g in gurus:
        for h in g.get("holdings", []):
            if h.get("option"):
                continue
            key = h["cusip"]
            e = book.setdefault(key, dict(cusip=key, issuer=h["issuer"], ticker=h.get("ticker"),
                                          titleOfClass=h["titleOfClass"], holders=[],
                                          totalValue=0, buyers=0, sellers=0))
            e["holders"].append(dict(guruId=g["id"], nameKo=g["nameKo"], fundShort=g["fundShort"],
                                     weight=h["weight"], change=h["change"], value=h["value"],
                                     sharesDelta=h.get("sharesDelta"), reportDate=g["reportDate"]))
            e["totalValue"] += h["value"]
            if h["change"] in ("new", "increase"):
                e["buyers"] += 1
            if h["change"] in ("decrease",):
                e["sellers"] += 1
        for s in g.get("soldOut", []):
            e = book.get(s["cusip"])
            if e and not s.get("option"):
                e["sellers"] += 1
    out = []
    for e in book.values():
        e["holders"].sort(key=lambda x: x["value"], reverse=True)
        e["holderCount"] = len(e["holders"])
        e["totalValueLabel"] = _fmt_usd(e["totalValue"])
        out.append(e)
    out.sort(key=lambda e: e["totalValue"], reverse=True)
    return out


def _issuer_from_doc(cik: str, accession: str, doc: str):
    """13D/13G 표지 원본 XML에서 (대상 회사명, 지분율)을 뽑는다."""
    base = doc.split("/")[-1]
    url = (f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/"
           f"{accession.replace('-', '')}/{base}")
    try:
        raw = _fetch(url)
    except RuntimeError:
        return None, None
    name = None
    m = re.search(r"<issuerName>\s*([^<]+?)\s*</issuerName>", raw)
    if m:
        name = re.sub(r"\s+", " ", m.group(1)).strip(" .,")
    else:
        m = re.search(r"nameOfIssuer>\s*([^<]+?)\s*<", raw)
        if m:
            name = re.sub(r"\s+", " ", m.group(1)).strip(" .,")
    pct = None
    m = re.search(r"<percentOfClass>\s*([0-9.]+)\s*</percentOfClass>", raw)
    if m:
        try:
            pct = round(float(m.group(1)), 2)
        except ValueError:
            pct = None
    if name and (len(name) < 2 or len(name) > 60):
        name = None
    return name, pct


def build_bulk(gurus: list[dict]) -> list[dict]:
    """13D/13G 대량지분 변동: 각 구루 CIK의 최근 SC 13D/13G(SCHEDULE 포함) 공시."""
    out = []
    for g in gurus:
        if not g["cik"]:
            continue
        try:
            d = sec_json(f"https://data.sec.gov/submissions/CIK{g['cik']}.json")
        except RuntimeError:
            continue
        f = d["filings"]["recent"]
        for i, form in enumerate(f["form"]):
            norm = form.replace("SCHEDULE ", "SC ")
            if not (norm.startswith("SC 13D") or norm.startswith("SC 13G")):
                continue
            date = f["filingDate"][i]
            if date < "2025-06-30":
                continue
            acc = f["accessionNumber"][i]
            issuer, pct = _issuer_from_doc(g["cik"], acc, f["primaryDocument"][i])
            out.append(dict(guruId=g["id"], nameKo=g["nameKo"], fundShort=g["fundShort"],
                            form=norm + (" (수정)" if form.endswith("/A") else ""),
                            rawForm=form, filedDate=date, accession=acc,
                            issuer=issuer, percent=pct,
                            url=(f"https://www.sec.gov/Archives/edgar/data/{int(g['cik'])}/"
                                 f"{acc.replace('-', '')}/{f['primaryDocument'][i].split('/')[-1]}")))
    seen = set()
    uniq = []
    for b in out:
        k = (b["guruId"], b["issuer"], b["form"])
        if k in seen:
            continue
        seen.add(k)
        uniq.append(b)
    uniq.sort(key=lambda x: x["filedDate"], reverse=True)
    return uniq[:24]


# ---------------------------------------------------------------------------
def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=DEFAULT_OUT)
    ap.add_argument("--no-prices", action="store_true", help="가격/티커 조회 없이 13F만 수집")
    args = ap.parse_args()

    started = time.time()
    print("SEC EDGAR 13F 수집 시작", flush=True)
    gurus = []
    for g in GURUS:
        print(f"  · {g['ko']} ({g['fund']})", flush=True)
        guru = build_guru(g)
        if guru.get("no13f"):
            print(f"      → 13F 없음: {guru.get('dataNote')}", flush=True)
        else:
            print(f"      → {guru['reportDate']} 기준 {guru['positionCount']}종목 "
                  f"{guru['totalValueLabel']}", flush=True)
        gurus.append(guru)

    with_data = [g for g in gurus if g.get("holdings")]
    if len(with_data) < 10:
        print(f"!! 13F 데이터를 가진 구루가 {len(with_data)}명뿐입니다. 최소 10명이 필요합니다.", file=sys.stderr)
        return 2

    if not args.no_prices:
        print("CUSIP→티커 매핑", flush=True)
        add_tickers(gurus)
        print("13F 계산 수익률", flush=True)
        price_returns(gurus)

    consensus = build_consensus(gurus)
    by_stock = build_by_stock(gurus)
    bulk = build_bulk(gurus)

    # 앱 번들 크기 제한: 상세 화면에는 상위 30종목, 검색에는 상위 700종목만 남긴다.
    for g in gurus:
        full = len(g.get("holdings", []))
        g["holdings"] = g.get("holdings", [])[:30]
        g["holdingsShown"] = len(g["holdings"])
        g["holdingsTotal"] = full
        g["soldOut"] = g.get("soldOut", [])[:8]
    consensus = [c for c in consensus if c["buyerCount"] >= 2][:150]
    by_stock = by_stock[:700]

    # 랭킹: 공개 CAGR 있는 구루 → CAGR 내림차순, 없는 구루 → 13F 1년 수익률 내림차순
    ranked = sorted([g for g in gurus if g["cagr"] is not None], key=lambda g: g["cagr"], reverse=True)
    rest = [g for g in gurus if g["cagr"] is None]
    rest.sort(key=lambda g: ((g.get("return13f") or {}).get("oneYear") or -999), reverse=True)
    ranked += rest
    for i, g in enumerate(ranked, 1):
        g["rank"] = i

    latest = max((g["reportDate"] for g in gurus if g.get("reportDate")), default=None)
    payload = dict(
        generatedAt=datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        source="SEC EDGAR 13F-HR 공시 (data.sec.gov)",
        latestReportDate=latest,
        guruCount=len(gurus),
        gurusWithData=len(with_data),
        gurus=ranked,
        consensus=consensus,
        stocks=by_stock,
        bulk=bulk,
        warnings=WARNINGS,
    )
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=1)
    size = os.path.getsize(args.out)
    print(f"저장: {args.out} ({size/1024:.0f} KB, {time.time()-started:.0f}s)", flush=True)
    print(f"구루 {len(gurus)}명 / 13F 보유 {len(with_data)}명 / 컨센서스 {len(consensus)}종목 / "
          f"종목 {len(by_stock)}개 / 13D·G {len(bulk)}건", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
