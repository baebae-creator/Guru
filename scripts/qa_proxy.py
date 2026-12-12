#!/usr/bin/env python3
"""QA용 로컬 프록시 — 웹 번들 스크린샷에서 시세·검색·목표주가를 실제 데이터로 보여 준다.

브라우저는 Yahoo/Nasdaq 를 직접 부를 수 없다(CORS 헤더 없음). 배포된 Supabase `market-data`
함수가 그 역할을 하는데, 아직 `forecast` 액션이 배포되지 않았을 수 있으므로 QA 에서는
이 프록시가 같은 경로(`/functions/v1/market-data`)를 흉내 낸다.

  · action=forecast → Nasdaq 공개 컨센서스에서 실데이터를 받아 앱 타입으로 돌려준다.
  · 그 외          → 배포된 Supabase 함수로 그대로 전달한다.
  · 모든 응답은 2분 캐시. `warm([...])` 로 미리 받아 두면 스크린샷이 네트워크 지연에 흔들리지 않는다.
"""
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SUPABASE = 'https://kjoorysxugzmvzivpvef.supabase.co'
ANON = (
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtqb29yeXN4dWd6bXZ6aXZwdmVmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4ODM2MTksImV4cCI6MjExMjQ1OTYxOX0.'
    'Y52hGdjSEGJA40eCuShVpf9tg_bOiHajzwFUB3W8liY'
)
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/126.0 Safari/537.36')
TTL = 120

_cache: dict[str, tuple[float, dict]] = {}
# Playwright 을 import 하면 전역 urllib opener 가 프록시용으로 바뀌어 https 핸들러가 사라진다.
# 그래서 이 모듈은 전역 opener 를 쓰지 않고 자기 opener 를 만든다.
OPENER = urllib.request.build_opener()


def nasdaq_forecast(symbol: str) -> dict:
    url = f'https://api.nasdaq.com/api/analyst/{urllib.parse.quote(symbol)}/targetprice'
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json, text/plain, */*'})
    with OPENER.open(req, timeout=25) as r:
        data = json.loads(r.read().decode('utf-8', 'replace'))
    c = (data.get('data') or {}).get('consensusOverview') or {}

    def num(v):
        return float(v) if isinstance(v, (int, float)) else None

    low, mean, high = num(c.get('lowPriceTarget')), num(c.get('priceTarget')), num(c.get('highPriceTarget'))
    buys, holds, sells = num(c.get('buy')), num(c.get('hold')), num(c.get('sell'))
    if low is None and mean is None and high is None:
        return {
            'symbol': symbol, 'name': None, 'currency': 'USD', 'price': None, 'asOf': None,
            'targetLow': None, 'targetMean': None, 'targetHigh': None, 'upsidePct': None,
            'analysts': None, 'buys': None, 'holds': None, 'sells': None, 'rating': None,
            'scenarios': [], 'source': 'public consensus', 'fetchedAt': '', 'note': 'no coverage',
        }
    scen = []
    if low is not None:
        scen.append({'key': 'bear', 'price': low, 'upsidePct': None})
    if mean is not None:
        scen.append({'key': 'base', 'price': mean, 'upsidePct': None})
    if high is not None:
        scen.append({'key': 'bull', 'price': high, 'upsidePct': None})
    rating = 'Buy' if (buys or 0) > (holds or 0) + (sells or 0) else ('Sell' if (sells or 0) > (buys or 0) else 'Hold')
    return {
        'symbol': symbol.upper(), 'name': None, 'currency': 'USD', 'price': None, 'asOf': None,
        'targetLow': low, 'targetMean': mean, 'targetHigh': high, 'upsidePct': None,
        'analysts': int((buys or 0) + (holds or 0) + (sells or 0)) or None,
        'buys': None if buys is None else int(buys), 'holds': None if holds is None else int(holds),
        'sells': None if sells is None else int(sells), 'rating': rating, 'scenarios': scen,
        'source': 'Nasdaq analyst consensus', 'fetchedAt': '', 'note': None,
    }


def upstream(query: str) -> dict:
    url = f'{SUPABASE}/functions/v1/market-data?{query}'
    req = urllib.request.Request(url, headers={'apikey': ANON, 'Authorization': f'Bearer {ANON}', 'User-Agent': UA})
    with OPENER.open(req, timeout=40) as r:
        return json.loads(r.read().decode('utf-8', 'replace'))


FIXTURES_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'qa-fixtures.json')


def canon(query: str) -> str:
    """쿼리 문자열을 정규화한다(인코딩·파라미터 순서 차이 제거)."""
    qs = urllib.parse.parse_qs(query, keep_blank_values=True)
    return '&'.join(f'{k}={v}' for k in sorted(qs) for v in qs[k])


def fixtures() -> dict:
    try:
        with open(FIXTURES_PATH, encoding='utf-8') as f:
            return json.load(f)
    except Exception:  # noqa: BLE001
        return {}


def resolve(query: str) -> dict:
    """쿼리 문자열 → 응답 JSON. 스냅샷 파일 → 캐시 → 실시간 순서."""
    key = canon(query)
    snap = fixtures().get(query, fixtures().get(key))
    if snap is not None:
        return snap
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < TTL:
        return hit[1]
    qs = urllib.parse.parse_qs(query)
    action = (qs.get('action') or ['chart'])[0]
    last: Exception | None = None
    for attempt in range(3):
        try:
            data = nasdaq_forecast((qs.get('symbol') or [''])[0].strip().upper()) if action == 'forecast' else upstream(query)
            _cache[key] = (time.time(), data)
            return data
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(0.6 * (attempt + 1))
    raise last or RuntimeError('upstream failed')


def warm(queries: list[str]) -> None:
    import traceback

    for q in queries:
        try:
            resolve(q)
            print('warm ok', q[:70])
        except Exception as e:  # noqa: BLE001
            print('warm fail', q[:70], e)
            with open('/tmp/qa_proxy_err.log', 'a', encoding='utf-8') as f:
                f.write(f'--- {q}\n{traceback.format_exc()}\n')


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # 조용히
        pass

    def _send(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', '*')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._send({})

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if not parsed.path.endswith('/market-data'):
            self._send({'error': 'not found'}, 404)
            return
        qs = urllib.parse.parse_qs(parsed.query)
        if (qs.get('action') or [''])[0] == 'forecast':
            symbol = (qs.get('symbol') or [''])[0].strip().upper()
            if not re.match(r'^[A-Z0-9.^=-]{1,24}$', symbol):
                self._send({'error': 'invalid symbol'}, 400)
                return
        try:
            self._send(resolve(parsed.query))
        except Exception as e:  # noqa: BLE001
            import traceback

            with open('/tmp/qa_proxy_err.log', 'a', encoding='utf-8') as f:
                f.write(f'--- HTTP {self.path}\n{traceback.format_exc()}\n')
            self._send({'error': str(e)}, 502)


if __name__ == '__main__':
    print('QA proxy on http://127.0.0.1:8791')
    ThreadingHTTPServer(('127.0.0.1', 8791), Handler).serve_forever()
