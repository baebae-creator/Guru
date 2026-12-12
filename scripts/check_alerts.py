#!/usr/bin/env python3
"""
GuruFollow — 푸시 알림 워커

하는 일(15분 간격 실행 권장)
  1) 팔로우한 구루의 새 13F-HR 을 확인하고, 직전 분기 공시와 비교해
     · 새로 산 종목 / 비중 확대  → `alert_guru_buy`
     · 비중 축소 / 전량 매도     → `alert_guru_sell`
     알림을 만든다.
  2) 팔로우한 구루의 새 13D·13G 공시 → `alert_bulk_filing`
  3) 구독자들의 관심 종목 티커를 Yahoo Finance 에서 조회해
     전일 종가 대비 ±5% 이상이면 → `alert_price_move`
  4) Expo Push API 로 발송하고 `sent_alerts` 에 기록해 같은 공시·같은 날 중복 발송을 막는다.
  5) 알림 타이밍(KST): 00:00~08:00 에 뜬 구루 매수·매도 공시는 `alert_queue` 에 쌓아 두었다가
     08시대 한 번의 '모닝 요약'으로 보낸다. ±5% 급등락·13D/13G 는 방해금지 시간에도 즉시 보낸다.
     (같은 규칙이 functions/check-alerts/index.ts 에도 있으니 한쪽을 고치면 다른 쪽도 같이 고칠 것)

환경변수
  SUPABASE_URL               예: https://xxxx.supabase.co
  SUPABASE_SERVICE_ROLE_KEY  워커용(서버에서만). 앱의 anon 키와 다르다.
  EXPO_ACCESS_TOKEN          (선택) Expo 액세스 토큰. Enhanced Push Security 를 켠 경우 필요.
  GURU_UA                    (선택) SEC User-Agent 연락처

사용법
  python3 scripts/check_alerts.py                 # 실제 조회 + 발송 + 기록
  python3 scripts/check_alerts.py --dry-run       # 발송·기록 없이 만들어진 알림만 출력
  python3 scripts/check_alerts.py --only price    # 관심 종목 급등락만
  python3 scripts/check_alerts.py --dry-run --watch NVDA,TSLA --guru buffett
                                                  # Supabase 없이 특정 종목·구루만 시험

GitHub Actions: `.github/workflows/check-alerts.yml` 가 15분마다 이 파일을 실행한다.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, SCRIPT_DIR)

# 13F/13D/13G 수집 함수는 앱 데이터를 만드는 스크립트와 같은 것을 쓴다(규칙이 갈라지지 않게).
from fetch_sec_13f import holdings_for, list_13f, sec_json  # noqa: E402

DATASET = os.path.join(ROOT, "app", "src", "data", "gurus_13f.json")
UA = os.environ.get("GURU_UA", "GuruFollow alerts (contact: qkdehdeld@gmail.com)")

PRICE_THRESHOLD = 5.0      # 관심 종목 급등락 기준(%)
FILING_WINDOW_DAYS = 5     # 새 13F 를 '새 공시'로 볼 기간
BULK_WINDOW_DAYS = 3       # 13D/13G 를 '새 공시'로 볼 기간
KEEP_SENT_DAYS = 30        # 중복 방지 기록 보관 기간

# 알림 타이밍(한국 시간)
KST = timezone(timedelta(hours=9))
DIGEST_HOUR = 8            # 모닝 요약 발송 시간대(08:00~08:59)
DIGEST_CATCHUP_HOUR = 9    # 08시대 실행이 실패했을 때 한 번 더
QUIET_END_HOUR = 8         # 방해금지 종료(이 시간 전까지는 묶는다)
OVERNIGHT_HOURS = 14       # 밤사이 즉시 알림을 세는 구간


# ---------------------------------------------------------------------------
# 공통 HTTP
# ---------------------------------------------------------------------------
def http_json(url: str, method: str = "GET", body=None, headers: dict | None = None, retries: int = 2):
    data = None if body is None else json.dumps(body).encode("utf-8")
    h = {"User-Agent": UA, "Accept": "application/json"}
    if data is not None:
        h["Content-Type"] = "application/json"
    h.update(headers or {})
    last = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, data=data, headers=h, method=method)
            with urllib.request.urlopen(req, timeout=45) as r:
                raw = r.read()
            if not raw:
                return None
            try:
                return json.loads(raw)
            except json.JSONDecodeError:
                return raw.decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "replace")[:300]
            last = f"{e.code} {detail}"
            if e.code < 500:
                break
        except Exception as e:  # noqa: BLE001
            last = str(e)
        time.sleep(1.2 * (attempt + 1))
    raise RuntimeError(f"{method} {url} 실패: {last}")


class Supabase:
    """워커용 최소 REST 클라이언트(service_role)."""

    def __init__(self, url: str, key: str):
        self.url = url.rstrip("/")
        self.key = key

    def _headers(self, prefer: str | None = None) -> dict:
        h = {"apikey": self.key, "Authorization": f"Bearer {self.key}"}
        if prefer:
            h["Prefer"] = prefer
        return h

    def subscriptions(self) -> list[dict]:
        rows = http_json(
            f"{self.url}/rest/v1/push_subscriptions?select=*&order=updated_at.desc&limit=5000",
            headers=self._headers(),
        )
        return rows or []

    def sent_keys(self, since_days: int = 10) -> set[str]:
        since = (datetime.now(timezone.utc) - timedelta(days=since_days)).isoformat()
        rows = http_json(
            f"{self.url}/rest/v1/sent_alerts?select=alert_key&sent_at=gte.{urllib.parse.quote(since)}",
            headers=self._headers(),
        )
        return {r["alert_key"] for r in (rows or [])}

    def mark_sent(self, rows: list[dict]) -> None:
        if not rows:
            return
        http_json(
            f"{self.url}/rest/v1/sent_alerts",
            method="POST",
            body=rows,
            headers=self._headers("resolution=ignore-duplicates,return=minimal"),
        )

    def delete_device(self, device_id: str) -> None:
        http_json(
            f"{self.url}/rest/v1/push_subscriptions?device_id=eq.{urllib.parse.quote(device_id)}",
            method="DELETE",
            headers=self._headers("return=minimal"),
        )

    # ---- 모닝 요약 대기열 ----
    def queue_alerts(self, rows: list[dict]) -> None:
        if not rows:
            return
        http_json(
            f"{self.url}/rest/v1/alert_queue?on_conflict=device_id,alert_key",
            method="POST",
            body=rows,
            headers=self._headers("resolution=ignore-duplicates,return=minimal"),
        )

    def load_queue(self, device_id: str) -> list[dict]:
        since = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
        rows = http_json(
            f"{self.url}/rest/v1/alert_queue?select=id,kind,title,body"
            f"&device_id=eq.{urllib.parse.quote(device_id)}"
            f"&created_at=gte.{urllib.parse.quote(since)}"
            "&order=created_at.asc&limit=50",
            headers=self._headers(),
        )
        return rows or []

    def clear_queue(self, device_id: str, ids: list[int]) -> None:
        if not ids:
            return
        joined = ",".join(str(int(i)) for i in ids)
        http_json(
            f"{self.url}/rest/v1/alert_queue?device_id=eq.{urllib.parse.quote(device_id)}&id=in.({joined})",
            method="DELETE",
            headers=self._headers("return=minimal"),
        )

    def overnight_counts(self, device_id: str) -> dict[str, int]:
        since = (datetime.now(timezone.utc) - timedelta(hours=OVERNIGHT_HOURS)).isoformat()
        rows = http_json(
            f"{self.url}/rest/v1/sent_alerts?select=kind"
            f"&device_id=eq.{urllib.parse.quote(device_id)}"
            f"&sent_at=gte.{urllib.parse.quote(since)}"
            "&kind=in.(guru_buy,guru_sell,price_move,bulk_filing)",
            headers=self._headers(),
        ) or []
        out: dict[str, int] = {}
        for r in rows:
            out[r["kind"]] = out.get(r["kind"], 0) + 1
        return out


# ---------------------------------------------------------------------------
# 데이터
# ---------------------------------------------------------------------------
def load_gurus() -> dict[str, dict]:
    with open(DATASET, encoding="utf-8") as f:
        data = json.load(f)
    out = {}
    tickers: dict[str, str] = {}
    for g in data.get("gurus", []):
        if not g.get("cik"):
            continue
        out[g["id"]] = dict(
            id=g["id"], nameKo=g.get("nameKo") or g["id"], nameEn=g.get("nameEn") or "",
            fundShort=g.get("fundShort") or "", cik=g["cik"],
        )
        for h in g.get("holdings") or []:
            if h.get("ticker"):
                tickers.setdefault(h["cusip"], h["ticker"])
    for s in data.get("stocks", []):
        if s.get("ticker"):
            tickers.setdefault(s["cusip"], s["ticker"])
    return {"gurus": out, "tickers": tickers}


def issuer_name(raw: str) -> str:
    """SEC 원문 이름(대문자 축약)을 알림에 읽기 좋게 다듬는다."""
    t = " ".join((raw or "").split())
    for suffix in (" INC", " INCORPORATED", " CORP", " CORPORATION", " CO", " LTD", " PLC", " NV", " SA", " AG", " TR"):
        if t.endswith(suffix):
            t = t[: -len(suffix)]
            break
    if len(t) < 3:
        t = " ".join((raw or "").split())
    return t.title() if t.isupper() else t




def fetch_quote(ticker: str) -> dict | None:
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(ticker)}?range=1d&interval=15m"
    try:
        j = http_json(url, retries=1)
        meta = j["chart"]["result"][0]["meta"]
        price = meta.get("regularMarketPrice")
        prev = meta.get("chartPreviousClose") or meta.get("previousClose")
        if not price or not prev:
            return None
        return dict(ticker=ticker, price=float(price), prev=float(prev), pct=(float(price) / float(prev) - 1) * 100)
    except Exception as e:  # noqa: BLE001
        print(f"  ! {ticker} 시세 조회 실패: {e}", flush=True)
        return None


# ---------------------------------------------------------------------------
# 13F 변동 계산
# ---------------------------------------------------------------------------
def _positions(filing: dict) -> dict[tuple, dict]:
    rows = holdings_for(filing)
    out: dict[tuple, dict] = {}
    for r in rows:
        key = (r["cusip"], r.get("putCall", ""))
        cur = out.get(key)
        if cur is None:
            out[key] = dict(cusip=r["cusip"], issuer=r["nameOfIssuer"], option=r.get("putCall", ""),
                            value=r["value"], shares=r["sshPrnamt"])
        else:
            cur["value"] += r["value"]
            cur["shares"] += r["sshPrnamt"]
    return out


def diff_filings(new_filing: dict, prev_filing: dict | None, tickers: dict[str, str]) -> dict:
    """신규/확대(매수)와 축소/전량매도(매도) 목록. 비중은 공시 금액 기준."""
    cur = _positions(new_filing)
    prev = _positions(prev_filing) if prev_filing else {}
    total = sum(p["value"] for p in cur.values()) or 1
    total_prev = sum(p["value"] for p in prev.values()) or 1

    buys, sells = [], []
    for key, p in cur.items():
        old = prev.get(key)
        ticker = tickers.get(p["cusip"])
        weight = p["value"] / total
        if old is None:
            if weight >= 0.005:
                buys.append(dict(cusip=p["cusip"], issuer=p["issuer"], ticker=ticker,
                                 kind="new", weight=weight, delta=None, prevWeight=0.0,
                                 value=p["value"]))
            continue
        if old["shares"] <= 0:
            continue
        ratio = p["shares"] / old["shares"] - 1
        prev_weight = old["value"] / total_prev
        if ratio >= 0.05 and weight >= 0.002:  # 5% 이상 늘면 '확대'
            buys.append(dict(cusip=p["cusip"], issuer=p["issuer"], ticker=ticker,
                             kind="increase", weight=weight, delta=ratio,
                             prevWeight=prev_weight, value=p["value"]))
        elif ratio <= -0.05 and prev_weight >= 0.002:  # 5% 이상 줄면 '축소'
            sells.append(dict(cusip=p["cusip"], issuer=p["issuer"], ticker=ticker,
                              kind="decrease", weight=weight, delta=ratio,
                              prevWeight=prev_weight, value=p["value"]))
    # 전량 매도
    for key, p in prev.items():
        if key in cur or p["shares"] <= 0:
            continue
        prev_weight = p["value"] / total_prev
        if prev_weight < 0.002:
            continue
        sells.append(dict(cusip=p["cusip"], issuer=p["issuer"], ticker=tickers.get(p["cusip"]),
                          kind="soldOut", weight=0.0, delta=-1.0,
                          prevWeight=prev_weight, value=0.0))

    buys.sort(key=lambda x: x["value"], reverse=True)
    sells.sort(key=lambda x: x["prevWeight"], reverse=True)
    return {"buys": buys, "sells": sells}


def _pct(v: float) -> str:
    if v >= 3:
        return f"×{v + 1:.0f}"
    return f"{v * 100:+.0f}%"


def _label(p: dict) -> str:
    name = p["ticker"] or issuer_name(p["issuer"])
    if p["kind"] == "new":
        return f"{name} 신규 {p['weight'] * 100:.1f}%"
    if p["kind"] == "soldOut":
        return f"{name} 전량 매도"
    # 주식수 변동(매매 규모)을 앞세우고, 비중은 참고로 뒤에 붙인다.
    return f"{name} {_pct(p['delta'])} (비중 {p['weight'] * 100:.1f}%)"


def filing_messages(guru: dict, diff: dict, followers: list[dict]) -> list[dict]:
    out: list[dict] = []
    if diff["buys"]:
        body = " · ".join(_label(p) for p in diff["buys"][:2])
        if len(diff["buys"]) > 2:
            body += f" 외 {len(diff['buys']) - 2}건"
        out.append(dict(kind="guru_buy", title=f"{guru['nameKo']} 매수", body=body,
                        data={"guru": guru["id"], "type": "buy"}, flag="alert_guru_buy",
                        subject=guru["id"], followers=followers))
    if diff["sells"]:
        body = " · ".join(_label(p) for p in diff["sells"][:2])
        if len(diff["sells"]) > 2:
            body += f" 외 {len(diff['sells']) - 2}건"
        out.append(dict(kind="guru_sell", title=f"{guru['nameKo']} 매도", body=body,
                        data={"guru": guru["id"], "type": "sell"}, flag="alert_guru_sell",
                        subject=guru["id"], followers=followers))
    return out


def price_message(q: dict) -> dict:
    up = q["pct"] >= 0
    word = "올랐어요" if up else "떨어졌어요"
    arrow = "📈" if up else "📉"
    return dict(
        kind="price_move",
        title=f"{q['ticker']} {arrow} {q['pct']:+.1f}%",
        body=f"주가가 {abs(q['pct']):.1f}% {word} (${q['price']:,.2f})",
        data={"ticker": q["ticker"], "type": "price"},
        flag="alert_price_move",
        subject=q["ticker"],
        direction="up" if up else "down",
    )


# ---------------------------------------------------------------------------
# 발송
# ---------------------------------------------------------------------------
KIND_KO = {"guru_buy": "구루 매수", "guru_sell": "구루 매도", "price_move": "급등락", "bulk_filing": "대량지분"}


def kst_now(now: datetime | None = None) -> datetime:
    """지금 한국 시간."""
    return (now or datetime.now(timezone.utc)).astimezone(KST)


def in_quiet_hours(now: datetime | None = None) -> bool:
    """방해금지 시간(00:00~08:00 KST)인지."""
    return kst_now(now).hour < QUIET_END_HOUR


def should_hold(kind: str, quiet_hours: bool, quiet: bool) -> bool:
    """밤에 뜬 알림을 아침 모닝 요약으로 미룰지(구루 매수·매도만, 방해금지 켠 구독자만)."""
    if not quiet or not quiet_hours:
        return False
    return kind in ("guru_buy", "guru_sell")


def digest_content(items: list[dict], counts: dict[str, int]) -> tuple[str, str] | None:
    """모닝 요약 한 통의 (제목, 본문). 보낼 게 없으면 None."""
    if items:
        n = len(items)
        names = " · ".join(i["title"] for i in items[:3])
        return (f"모닝 요약 · 밤사이 {n}건", f"{names} 외 {n - 3}건" if n > 3 else names)
    parts = [f"{KIND_KO.get(k, k)} {v}건" for k, v in counts.items() if v > 0]
    if not parts:
        return None
    return ("모닝 요약", f"밤사이 {' · '.join(parts)}이 있었어요. 앱에서 확인해 보세요.")


def allowed(sub: dict, alert: dict) -> bool:
    if not sub.get(alert["flag"], True):
        return False
    # 무료 구독자는 '구루 신규 매수' 알림만 받는다(앱의 무료/Pro 정책과 같게).
    if not sub.get("is_pro", False) and alert["kind"] != "guru_buy":
        return False
    return True


def send_expo(messages: list[dict]) -> list[dict]:
    """Expo Push API. 100건씩 나눠 보내고 티켓을 돌려준다."""
    tickets: list[dict] = []
    for i in range(0, len(messages), 100):
        chunk = messages[i:i + 100]
        headers = {"Accept": "application/json", "Accept-Encoding": "gzip, deflate"}
        access = os.environ.get("EXPO_ACCESS_TOKEN")
        if access:
            headers["Authorization"] = f"Bearer {access}"
        try:
            res = http_json("https://exp.host/--/api/v2/push/send", method="POST",
                            body=chunk, headers=headers, retries=1) or {}
        except Exception as e:  # noqa: BLE001
            print(f"  ! Expo 발송 실패: {e}", flush=True)
            tickets.extend([{"status": "error", "message": str(e)}] * len(chunk))
            continue
        tickets.extend(res.get("data") or [])
    return tickets


# ---------------------------------------------------------------------------
# 메인
# ---------------------------------------------------------------------------
def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="발송·기록 없이 출력만")
    ap.add_argument("--only", choices=["all", "filings", "price"], default="all")
    ap.add_argument("--digest", action="store_true", help="시각과 상관없이 모닝 요약을 한 번 만든다(시험용)")
    ap.add_argument("--watch", default="", help="관심 종목 티커(쉼표). Supabase 없이 시험할 때")
    ap.add_argument("--guru", default="", help="구루 id(쉼표). Supabase 없이 시험할 때")
    args = ap.parse_args()

    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    live = bool(url and key) and not args.dry_run

    supa = Supabase(url, key) if (url and key) else None
    if supa and not args.dry_run:
        subs = supa.subscriptions()
        seen = supa.sent_keys()
    elif supa:
        subs = supa.subscriptions()
        seen = supa.sent_keys()
    else:
        # 백엔드 없이(--dry-run 시험): 인자로 받은 구루·티커만 확인한다.
        subs = []
        seen = set()
        demo_tickers = [t.strip().upper() for t in args.watch.split(",") if t.strip()]
        demo_gurus = [g.strip() for g in args.guru.split(",") if g.strip()]
        if not demo_tickers and not demo_gurus:
            print("Supabase 환경변수가 없습니다. --dry-run 에 --watch/--guru 를 주거나 "
                  "SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY 를 설정하세요.", flush=True)
            return 2
        subs = [dict(device_id="demo", expo_push_token="", follows=demo_gurus,
                     watch_tickers=demo_tickers, alert_guru_buy=True, alert_guru_sell=True,
                     alert_price_move=True, alert_bulk_filing=True, is_pro=True)]

    meta = load_gurus()
    gurus: dict[str, dict] = meta["gurus"]
    tickers: dict[str, str] = meta["tickers"]

    today = date.today()
    jobs: list[dict] = []   # {alert..., devices:[sub]}
    if args.only in ("all", "filings"):
        # ---- 13F / 13D·13G ----
        followed: dict[str, list[dict]] = {}
        for s in subs:
            for gid in s.get("follows") or []:
                followed.setdefault(gid, []).append(s)

        for gid, followers in followed.items():
            guru = gurus.get(gid)
            if not guru:
                continue
            print(f"[13F] {guru['nameKo']} ({gid})", flush=True)
            try:
                _, rows = list_13f(guru["cik"])
            except Exception as e:  # noqa: BLE001
                print(f"  ! 공시 목록 실패: {e}", flush=True)
                continue
            if not rows:
                continue
            newest = rows[0]
            key_seen = f"13f:{gid}:{newest['accession']}"
            filed = newest.get("filingDate") or ""
            fresh = False
            try:
                fresh = (today - datetime.strptime(filed, "%Y-%m-%d").date()).days <= FILING_WINDOW_DAYS
            except Exception:  # noqa: BLE001
                fresh = False
            if key_seen in seen or not fresh:
                continue
            # 직전 분기(다른 reportDate) 공시
            prev = next((r for r in rows[1:] if r.get("reportDate") != newest.get("reportDate")), None)
            try:
                diff = diff_filings(dict(newest, cik=guru["cik"]),
                                    dict(prev, cik=guru["cik"]) if prev else None, tickers)
            except Exception as e:  # noqa: BLE001
                print(f"  ! 비교 실패: {e}", flush=True)
                continue
            print(f"  {newest['accession']} 매수 {len(diff['buys'])} / 매도 {len(diff['sells'])}", flush=True)
            for alert in filing_messages(guru, diff, followers):
                alert["dedupe"] = f"13f:{gid}:{newest['accession']}:{alert['kind']}"
                jobs.append(alert)
            seen.add(key_seen)
            if live:
                supa.mark_sent([dict(alert_key=key_seen, kind="filing_seen", subject=gid)])

        # ---- 13D / 13G ----
        for gid, followers in followed.items():
            guru = gurus.get(gid)
            if not guru or not any(s.get("alert_bulk_filing") for s in followers):
                continue
            try:
                d = sec_json(f"https://data.sec.gov/submissions/CIK{guru['cik']}.json")
            except Exception:  # noqa: BLE001
                continue
            rec = d.get("filings", {}).get("recent", {})
            for i, form in enumerate(rec.get("form", [])):
                if not (form.startswith("13D") or form.startswith("13G")):
                    continue
                filed = rec["filingDate"][i]
                try:
                    if (today - datetime.strptime(filed, "%Y-%m-%d").date()).days > BULK_WINDOW_DAYS:
                        continue
                except Exception:  # noqa: BLE001
                    continue
                acc = rec["accessionNumber"][i]
                key_seen = f"bulk:{acc}"
                if key_seen in seen:
                    continue
                seen.add(key_seen)
                label = "13D" if form.startswith("13D") else "13G"
                jobs.append(dict(
                    kind="bulk_filing", title=f"{guru['nameKo']} {label} 공시",
                    body=f"{label} 대량지분 공시가 새로 접수됐어요 ({filed})",
                    data={"guru": gid, "type": "bulk", "accession": acc},
                    flag="alert_bulk_filing", subject=gid,
                    dedupe=f"bulk:{acc}:{label}", followers=followers,
                ))
                if live:
                    supa.mark_sent([dict(alert_key=key_seen, kind="bulk_seen", subject=gid)])

    if args.only in ("all", "price") and PRICE_THRESHOLD > 0:
        # ---- 관심 종목 ±5% ----
        by_ticker: dict[str, list[dict]] = {}
        for s in subs:
            for t in s.get("watch_tickers") or []:
                if t and s.get("alert_price_move", True):
                    by_ticker.setdefault(t.upper(), []).append(s)
        print(f"[가격] 관심 종목 {len(by_ticker)}개", flush=True)
        for ticker, followers in sorted(by_ticker.items()):
            q = fetch_quote(ticker)
            if not q or abs(q["pct"]) < PRICE_THRESHOLD:
                continue
            msg = price_message(q)
            msg["followers"] = followers
            msg["dedupe"] = f"px:{ticker}:{today.isoformat()}:{msg['direction']}"
            jobs.append(msg)
            print(f"  {ticker} {q['pct']:+.1f}%", flush=True)

    # ---- 구독자별 메시지 만들기(중복 방지 키 확인) ----
    messages: list[dict] = []
    marks: list[dict] = []
    queued: list[dict] = []
    quiet = in_quiet_hours()
    for job in jobs:
        for sub in job["followers"]:
            if not allowed(sub, job):
                continue
            dkey = f"{job['dedupe']}:{sub['device_id']}"
            if dkey in seen:
                continue
            seen.add(dkey)
            # 밤(00:00~08:00 KST)에 뜬 구루 매수·매도 공시는 모닝 요약으로 모은다.
            # 급등락·13D/13G 는 방해금지 시간에도 즉시 보낸다.
            if should_hold(job["kind"], sub.get("alert_quiet_hours", True), quiet):
                queued.append(dict(
                    device_id=sub["device_id"], alert_key=dkey, kind=job["kind"],
                    title=job["title"], body=job["body"], data=job.get("data"),
                ))
                marks.append(dict(alert_key=dkey, kind=job["kind"], subject=job.get("subject"),
                                  device_id=sub["device_id"]))
                print(f"  ⏳ {sub['device_id'][:14]}… {job['title']} → 모닝 요약 대기열", flush=True)
                continue
            token = sub.get("expo_push_token")
            if token:
                messages.append({
                    "to": token,
                    "title": job["title"],
                    "body": job["body"],
                    "sound": "default",
                    "data": job["data"],
                    "channelId": "alerts",
                })
            marks.append(dict(alert_key=dkey, kind=job["kind"], subject=job.get("subject"),
                              device_id=sub["device_id"]))
            print(f"  → {sub['device_id'][:14]}… {job['title']} | {job['body']}", flush=True)

    if not live:
        if queued:
            print(f"[dry-run] 대기열 행 {len(queued)}건(모닝 요약으로 묶임)", flush=True)
        print(f"[dry-run] {len(messages)}건 발송 예정 (발송·기록 안 함)", flush=True)
        return 0

    # 대기열은 발송과 별개로 먼저 쌓아 둔다(발송이 실패해도 아침에 모아 보낸다).
    if queued:
        try:
            supa.queue_alerts(queued)
        except Exception as e:  # noqa: BLE001
            print(f"  ! 대기열 저장 실패: {e}", flush=True)

    # ---- 발송(즉시 알림) ----
    tickets = send_expo(messages) if messages else []
    if messages:
        print(f"발송 {len(messages)}건 / 티켓 {len(tickets)}개", flush=True)

    # 만료된 기기 토큰 정리
    dead = set()
    for msg, t in zip(messages, tickets):
        if (t or {}).get("status") == "error":
            err = ((t.get("details") or {}).get("error") or t.get("message") or "")
            if "DeviceNotRegistered" in str(err):
                dead.add(msg["to"])
    dead_devices = {sub["device_id"] for sub in subs if sub.get("expo_push_token") in dead}
    if dead:
        for sub in subs:
            if sub.get("expo_push_token") in dead:
                supa.delete_device(sub["device_id"])
        marks = [m for m in marks if m["device_id"] not in dead_devices]

    # ---- 모닝 요약(08시대, 08시대 실행이 실패했으면 09시대에 한 번 더) ----
    clock = kst_now()
    digest_window = clock.hour in (DIGEST_HOUR, DIGEST_CATCHUP_HOUR) or args.digest
    digests = 0
    flushed = 0
    if args.only != "price" and digest_window:
        for sub in subs:
            token = sub.get("expo_push_token")
            if not token:
                continue

            # 모닝 요약을 끈 구독자: 08:00 이 되면 기다린 알림을 하나씩 풀어 보낸다.
            if not sub.get("alert_morning_digest", True):
                items = supa.load_queue(sub["device_id"])
                if not items:
                    continue
                batch = [{"to": token, "title": i["title"], "body": i["body"],
                          "sound": "default", "data": {"type": i["kind"]}, "channelId": "alerts"}
                         for i in items]
                tk = send_expo(batch)
                ok_ids = []
                for it, t in zip(items, tk):
                    if (t or {}).get("status") == "ok":
                        ok_ids.append(it["id"])
                if ok_ids:
                    flushed += len(ok_ids)
                    supa.clear_queue(sub["device_id"], ok_ids)
                continue

            key = f"digest:{sub['device_id']}:{clock.date().isoformat()}"
            if key in seen:
                continue
            try:
                items = supa.load_queue(sub["device_id"])
                counts = {} if items else supa.overnight_counts(sub["device_id"])
            except Exception as e:  # noqa: BLE001
                print(f"  ! 모닝 요약 준비 실패 {sub['device_id'][:14]}…: {e}", flush=True)
                continue
            content = digest_content(items, counts)
            if not content:
                # 아무 일도 없었으면 빈 알림을 보내지 않고, 오늘은 다시 시도하지 않는다.
                seen.add(key)
                marks.append(dict(alert_key=key, kind="digest_empty", subject=None, device_id=sub["device_id"]))
                continue
            title, body = content
            tk = send_expo([{"to": token, "title": title, "body": body,
                             "sound": "default", "data": {"type": "digest"}, "channelId": "alerts"}])
            t = tk[0] if tk else {}
            if (t or {}).get("status") != "ok":
                print(f"  ! 모닝 요약 발송 실패: {str(t)[:160]}", flush=True)
                continue
            digests += 1
            marks.append(dict(alert_key=key, kind="digest", subject=None, device_id=sub["device_id"]))
            supa.clear_queue(sub["device_id"], [i["id"] for i in items])
            print(f"  ☀️ {sub['device_id'][:14]}… {title} | {body}", flush=True)

    supa.mark_sent(marks)
    print(json.dumps({"sent": len(messages), "queued": len(queued), "digests": digests,
                      "flushed": flushed, "dead_tokens": len(dead)}, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
