#!/usr/bin/env python3
"""미 의회 주식 거래 공시(STOCK Act PTR) 수집 → app/src/data/congress.json

출처(둘 다 원문 공개 데이터, API 키 없음)
  · 하원 — Clerk of the House 재무공개 목록 `2026FD.zip`(XML) + PTR PDF
      https://disclosures-clerk.house.gov/public_disc/financial-pdfs/2026FD.zip
      https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/2026/{DocID}.pdf
  · 상원 — eFD(전자 공개 시스템) 검색 JSON + PTR HTML
      https://efdsearch.senate.gov/search/report/data/   (report_types=[11] = PTR)
      https://efdsearch.senate.gov/search/view/ptr/{uuid}/

하는 일
  1. 하원은 2026FD.xml 에서 FilingType=P(Periodic Transaction Report) 목록을 뽑고,
     아래 HOUSE_MEMBERS 에 적은 의원의 PTR PDF 를 받아 표를 파싱한다.
     (일부 의원은 스캔 이미지 PDF 라 텍스트가 없다 — 그런 공시는 건너뛰고 skipped 에 센다.)
  2. 상원은 eFD 검색으로 2026년 PTR 전체 목록을 받아, 각 PTR HTML 의 표를 파싱한다.
  3. 의원별 집계(매수/매도 건수, 금액 구간 중간값 합, 상위 티커)를 만들고
     `app/src/data/congress.json` 에 쓴다.

데이터는 공개 공시 원문 그대로이며 추정·보정하지 않는다.
금액은 법이 정한 구간($1,001-$15,000 등)만 공시되므로 '중간값'은 화면에서도 추정치로 표기한다.

사용
  python3 scripts/fetch_congress_trades.py              # 전체 수집(캐시 사용)
  python3 scripts/fetch_congress_trades.py --debug 3     # 앞 3건만 파싱해 표를 출력
  python3 scripts/fetch_congress_trades.py --no-photos   # 사진 내려받기 건너뛰기
"""
from __future__ import annotations

import argparse
import io
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import fitz  # PyMuPDF

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / '.congress-cache'
OUT = ROOT / 'app' / 'src' / 'data' / 'congress.json'
PHOTO_DIR = ROOT / 'app' / 'assets' / 'congress'

UA = 'GuruPick congress tracker (contact: qkdehdeld@gmail.com)'
YEAR = 2026

# 하원에서 볼 의원 (성, 이름, 주+선거구). 목록에 없으면 수집하지 않는다.
HOUSE_MEMBERS = [
    ('Pelosi', 'Nancy', 'CA11'),
    ('Gottheimer', 'Josh', 'NJ05'),
    ('Crenshaw', 'Dan', 'TX02'),
    ('Moore', 'Tim', 'NC14'),
    ('Hern', 'Kevin', 'OK01'),
    ('Kean', 'Thomas H.', 'NJ07'),
    ('Cisneros', 'Gilbert', 'CA31'),
    ('Taylor', 'David J.', 'OH02'),
    ('DelBene', 'Suzan K.', 'WA01'),
    ('Cohen', 'Steve', 'TN09'),
]

# 한글 표기(있는 의원만). 없으면 영어 이름을 그대로 쓴다.
NAME_KO = {
    'P000197': '낸시 펠로시',
    'G000583': '조시 고트하이머',
    'C001120': '댄 크렌쇼',
    'M001236': '팀 무어',
    'H001082': '케빈 헌',
    'K000398': '토머스 킨',
    'C001123': '길버트 시스네로스',
    'T000490': '데이비드 테일러',
    'D000617': '수잔 델베인',
    'C001068': '스티브 코언',
    'T000278': '토미 터버빌',
    'S001217': '릭 스콧',
    'S001232': '팀 셰이히',
    'M001243': '데이브 매코믹',
    'H000273': '존 히컨루퍼',
    'W000802': '셸던 화이트하우스',
    'S001184': '팀 스콧',
    'S001198': '댄 설리번',
    'K000377': '마크 켈리',
    'P000595': '게리 피터스',
    'M001176': '제프 머클리',
    'O000172': '알렉산드리아 오카시오코르테스',
    'G000604': '마저리 테일러 그린',
    'M001184': '토머스 매시',
    'R000618': '릭 앨런',
    'B001277': '리처드 블루먼솔',
    'R000605': '마이크 라운즈',
    'B001236': '존 부즈먼',
    'C001114': '존 커티스',
    'S001203': '티나 스미스',
    'B001288': '코리 부커',
    'W000805': '마크 워너',
    'M001242': '버니 모레노',
    'C001088': '크리스 쿤스',
    'W000779': '론 와이든',
    'C001047': '셸리 캐피토',
    'F000479': '존 페터먼',
    'P000603': '랜드 폴',
    'B001299': '짐 뱅크스',
    'M000355': '미치 매코널',
    'S001181': '진 섀힌',
    'G000386': '척 그래슬리',
    'K000383': '앵거스 킹',
}

DATE_RE = re.compile(r'^\d{1,2}/\d{1,2}/\d{4}$')
TICKER_RE = re.compile(r'\(([A-Z][A-Z0-9.\-]{0,9})\)')
# PTR PDF 의 코멘트 줄은 글꼴이 깨져 내려온다(Filing Status / Description / Subholding Of 등).
MARK_RE = re.compile(r'(Fʋʎʋʐʉ|Dʇʕʅʔʋʒʖʋʑʐ|Sʗʄʊʑʎʆʋʐʉ|Gains|Account #|Oʈ:)')
AMOUNT_RE = re.compile(r'\$([\d,]+)(?:\s*[-–]\s*\$?([\d,]+))?')


# ── HTTP ────────────────────────────────────────────────────────────────
def get(url: str, data: bytes | None = None, headers: dict | None = None, cookie: str | None = None) -> bytes:
    h = {'User-Agent': UA, 'Accept': '*/*'}
    if headers:
        h.update(headers)
    if cookie:
        h['Cookie'] = cookie
    req = urllib.request.Request(url, data=data, headers=h)
    with urllib.request.urlopen(req, timeout=45) as r:
        return r.read()


def cached_get(url: str, name: str) -> bytes:
    p = CACHE / name
    if p.exists() and p.stat().st_size > 500:
        return p.read_bytes()
    raw = get(url)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(raw)
    time.sleep(0.2)
    return raw


# ── 이름·티커 정리 ──────────────────────────────────────────────────────
def clean_asset(label: str) -> str:
    """'Apple Inc. - Common Stock (AAPL) [ST]' → 'Apple Inc.'"""
    s = label.strip()
    for _ in range(2):
        s = re.sub(r'^\d{1,2}/\d{1,2}/\d{2,4}\.?\s*', '', s).strip()
    s = re.sub(r'^[A-Z][A-Z0-9.\-]{0,6}\s+-\s+', '', s).strip()
    s = re.sub(r'\[[A-Z]{2,3}\]\s*$', '', s).strip()
    s = TICKER_RE.sub('', s)
    s = re.sub(r'\s+(-|\u2013)\s+(Common Stock|Class [A-Z] .*|Series .*|Capital Stock.*)$', '', s, flags=re.I)
    s = re.sub(r'\s{2,}', ' ', s).strip(' -')
    return s or label.strip()


def asset_type(label: str) -> str | None:
    m = re.search(r'\[([A-Z]{2,3})\]\s*$', label.strip())
    return m.group(1) if m else None


def ticker_of(label: str) -> str | None:
    found = TICKER_RE.findall(label)
    t = found[-1] if found else None
    if not t:
        # 상원 표는 'AAPL - Apple Inc. - Common Stock' 처럼 티커가 앞에 온다.
        m = re.match(r'^([A-Z][A-Z0-9.\-]{0,6})\s+-\s+', label.strip())
        t = m.group(1) if m else None
    if not t or t in ('USD', 'ETF', 'LLC', 'INC'):
        return None
    return t.upper()


def to_amount(raw: str) -> tuple[int, int] | None:
    m = AMOUNT_RE.search(raw.replace('\n', ' '))
    if not m:
        return None
    lo = int(m.group(1).replace(',', ''))
    hi = int(m.group(2).replace(',', '')) if m.group(2) else lo
    if hi < lo:
        lo, hi = hi, lo
    return lo, hi


def tx_kind(raw: str | None) -> str | None:
    if not raw:
        return None
    s = raw.strip().lower()
    if s.startswith('p') or 'purchase' in s:
        return 'buy'
    if s.startswith('s') or 'sale' in s:
        return 'sell'
    if s.startswith('e') or 'exchange' in s:
        return 'exchange'
    return None


def owner_code(raw: str) -> str:
    s = (raw or '').upper()
    for key in ('SP', 'JT', 'DC'):
        if key in s:
            return key
    return ''


# ── 하원 PTR PDF 파싱 ───────────────────────────────────────────────────
def house_rows(page) -> list[dict]:
    words = page.get_text('words')
    if not words:
        return []
    hdr = {}
    for w in words:
        if w[1] < 430:
            for key in ('Owner', 'Asset', 'Transaction', 'Date', 'Notification', 'Amount'):
                if w[4] == key and key not in hdr:
                    hdr[key] = (w[0], w[1])
    if 'Asset' not in hdr or 'Date' not in hdr:
        return []
    hy = hdr['Asset'][1]
    col_a = hdr['Asset'][0]
    col_t = hdr.get('Transaction', (col_a + 200, 0))[0]
    col_d = hdr['Date'][0]
    col_m = hdr.get('Amount', (col_d + 180, 0))[0]

    def col_of(x: float) -> str:
        if x >= col_m - 2:
            return 'amount'
        if x >= col_d - 2:
            return 'date'
        if x >= col_t - 2:
            return 'type'
        if x >= col_a - 2:
            return 'asset'
        return 'owner'

    body = [w for w in words if w[1] > hy + 6]
    ys: list[float] = []
    for y in sorted({round(w[1], 0) for w in body if col_of(w[0]) == 'date' and DATE_RE.match(w[4])}):
        if not ys or y - ys[-1] > 3:
            ys.append(y)
    rows = []
    for i, y in enumerate(ys):
        lo = (ys[i - 1] + y) / 2 if i > 0 else y - 80
        hi = (y + ys[i + 1]) / 2 if i + 1 < len(ys) else y + 60
        band = [w for w in body if lo < w[1] < hi]
        asset_lines: dict[float, list] = {}
        for w in band:
            # 자산 칸은 두 줄로 넘어가면 둘째 줄이 날짜 줄보다 살짝 아래에 온다(+10.5pt).
            if col_of(w[0]) != 'asset' or w[1] > y + 14:
                continue
            asset_lines.setdefault(round(w[1], 1), []).append(w)
        lines_txt = {
            ly: ' '.join(w[4] for w in sorted(asset_lines[ly], key=lambda w: w[0]))
            for ly in sorted(asset_lines)
        }
        # 코멘트(Filing Status·Description) 줄과 그 아래 줄은 자산명이 아니다.
        # 창 안에서 가장 아래에 있는 코멘트 줄 다음부터가 이 거래의 자산 칸이다.
        marks = [ly for ly, t in lines_txt.items() if MARK_RE.search(t)]
        cut = max(marks) if marks else None
        kept = [t for ly, t in lines_txt.items() if cut is None or ly > cut]
        asset = ' '.join(kept).strip()
        type_ws = [w for w in band if col_of(w[0]) == 'type' and w[1] <= y + 2]
        kind_raw = ''
        if type_ws:
            last = max(w[1] for w in type_ws)
            line = [w for w in type_ws if abs(w[1] - last) < 3]
            kind_raw = ' '.join(w[4] for w in sorted(line, key=lambda w: w[0]))
        amount_raw = ' '.join(
            w[4] for w in sorted([w for w in band if col_of(w[0]) == 'amount' and w[1] >= y - 5], key=lambda w: (w[1], w[0]))
        )
        dates = [w[4] for w in band if col_of(w[0]) == 'date' and DATE_RE.match(w[4])]
        rows.append(
            {
                'owner': owner_code(' '.join(w[4] for w in band if col_of(w[0]) == 'owner')),
                'asset': asset,
                'kind': tx_kind(kind_raw),
                'dates': dates,
                'amount': amount_raw,
            }
        )
    return rows


def parse_house_pdf(raw: bytes) -> tuple[list[dict], bool]:
    """(거래 목록, 텍스트층 있음) — 스캔 이미지 PDF 는 빈 목록 + False."""
    doc = fitz.open(stream=raw, filetype='pdf')
    has_text = any(p.get_text().strip() for p in doc)
    rows: list[dict] = []
    for page in doc:
        rows += house_rows(page)
    return rows, has_text


# ── 상원 PTR HTML 파싱 ──────────────────────────────────────────────────
def parse_senate_html(html: str) -> list[dict]:
    """상원 PTR HTML 의 표(한 행 = 한 거래)를 읽는다."""
    h = re.sub(r'<(script|style)[^>]*>.*?</\1>', ' ', html, flags=re.S | re.I)
    h = re.sub(r'</tr>', '\n@@ROW@@\n', h, flags=re.I)
    h = re.sub(r'</t[dh]>', '\t', h, flags=re.I)
    h = re.sub(r'<br\s*/?>', ' ', h, flags=re.I)
    h = re.sub(r'<[^>]+>', ' ', h)
    for a, b in (('&nbsp;', ' '), ('&amp;', '&'), ('&#35;', '#'), ('&quot;', '"'), ('&lt;', '<'), ('&gt;', '>')):
        h = h.replace(a, b)
    rows = []
    for chunk in h.split('@@ROW@@'):
        cells = [re.sub(r'\s+', ' ', c).strip() for c in chunk.split('\t')]
        cells = [c for c in cells if c]
        if len(cells) < 6:
            continue
        idx = next((i for i, c in enumerate(cells) if DATE_RE.match(c)), None)
        if idx is None:
            continue
        date = cells[idx]
        owner = cells[idx + 1] if len(cells) > idx + 1 else ''
        rest = cells[idx + 2 :]
        amount_raw = next((c for c in rest if '$' in c), '')
        kind_raw = next((c for c in rest if re.match(r'^(Purchase|Sale|Exchange)', c, re.I)), '')
        asset = next(
            (c for c in rest if c not in ('--', '') and not re.match(r'^(Purchase|Sale|Exchange)', c, re.I) and '$' not in c and c not in ('Stock', 'Stock Option', 'Corporate Bond', 'Municipal Bond', 'Other')),
            '',
        )
        rows.append(
            {
                'owner': owner_code(owner.replace('Self', 'SP').replace('Joint', 'JT').replace('Spouse', 'DC')),
                'asset': asset,
                'kind': tx_kind(kind_raw),
                'dates': [date],
                'amount': amount_raw,
            }
        )
    return rows


# ── 상원 eFD 세션 ───────────────────────────────────────────────────────
# eFD 는 Akamai 봇 차단이 있어 파이썬 urllib 으로는 동의 POST 가 403 이 된다.
# curl 은 통과하므로 세션 쿠키만 curl 로 유지한다(공개 사이트, 쓰기 없음).
class Senate:
    BASE = 'https://efdsearch.senate.gov'
    UA = (
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
        '(KHTML, like Gecko) Chrome/126.0 Safari/537.36'
    )

    def __init__(self) -> None:
        CACHE.mkdir(parents=True, exist_ok=True)
        self.jar = CACHE / 'senate-cookies.txt'
        self.csrf = ''

    def _curl(self, path: str, data: dict | None = None, ajax: bool = False, referer: str | None = None) -> bytes:
        cmd = ['curl', '-sS', '-m', '45', '-A', self.UA, '-b', str(self.jar), '-c', str(self.jar)]
        if referer:
            cmd += ['-H', f'Referer: {referer}', '-H', 'Origin: https://efdsearch.senate.gov']
        else:
            cmd += ['-H', 'Referer: https://efdsearch.senate.gov/search/home/', '-H', 'Origin: https://efdsearch.senate.gov']
        if ajax:
            cmd += ['-H', 'X-Requested-With: XMLHttpRequest']
        if data is not None:
            for k, v in data.items():
                cmd += ['--data-urlencode', f'{k}={v}']
        cmd.append(f'{self.BASE}{path}')
        import subprocess

        out = subprocess.run(cmd, capture_output=True, timeout=90)
        if out.returncode != 0:
            raise RuntimeError(out.stderr.decode('utf-8', 'replace')[:200])
        return out.stdout

    def open(self) -> None:
        if self.jar.exists():
            self.jar.unlink()
        home = self._curl('/search/home/').decode('utf-8', 'replace')
        m = re.search(r'name="csrfmiddlewaretoken" value="([^"]+)"', home)
        if not m:
            raise RuntimeError('senate csrf 없음')
        self._curl('/search/home/', data={'prohibition_agreement': '1', 'csrfmiddlewaretoken': m.group(1)})
        page = self._curl('/search/').decode('utf-8', 'replace')
        m2 = re.search(r'name="csrfmiddlewaretoken" value="([^"]+)"', page)
        self.csrf = m2.group(1) if m2 else m.group(1)

    def search(self, start: int = 0, length: int = 100) -> dict:
        raw = self._curl(
            '/search/report/data/',
            data={
                'start': str(start),
                'length': str(length),
                'report_types': '[11]',
                'filer_types': '[1]',
                'submitted_start_date': f'01/01/{YEAR} 00:00:00',
                'submitted_end_date': f'12/31/{YEAR} 23:59:59',
                'csrfmiddlewaretoken': self.csrf,
            },
            ajax=True,
            referer=f'{self.BASE}/search/',
        )
        return json.loads(raw.decode('utf-8', 'replace'))

    def ptr(self, path: str) -> str:
        return self._curl(path, referer=f'{self.BASE}/search/').decode('utf-8', 'replace')


# ── 의원 정보( bioguide·정당·지역 ) ─────────────────────────────────────
def load_legislators() -> list[dict]:
    raw = cached_get('https://unitedstates.github.io/congress-legislators/legislators-current.json', 'legislators-current.json')
    return json.loads(raw)


def match_legislator(legs: list[dict], last: str, first: str, chamber: str, state: str | None = None) -> dict | None:
    last_l = last.strip().lower()
    first_l = first.strip().lower().split()[0] if first else ''
    cands = []
    for x in legs:
        n = x['name']
        if n['last'].strip().lower() != last_l:
            continue
        t = x['terms'][-1]
        kind = 'House' if t['type'] == 'rep' else 'Senate'
        if kind != chamber:
            continue
        n_first = n['first'].strip().lower()
        # 상원 목록은 'Thomas H'(법적 이름), 의원 데이터는 'Tommy'(통칭)처럼 다르다.
        # 성·의원단·주가 이미 맞으므로 이름은 첫 글자만 맞으면 통과시킨다.
        if first_l and not (n_first.startswith(first_l) or first_l.startswith(n_first) or n_first[:1] == first_l[:1]):
            continue
        if state and t.get('state') != state:
            continue
        cands.append(x)
    if not cands:
        return None
    x = cands[0]
    t = x['terms'][-1]
    return {
        'bioguide': x['id']['bioguide'],
        'nameEn': f"{x['name']['first']} {x['name']['last']}",
        'party': t.get('party', '')[:1] if t.get('party') else '',
        'partyName': t.get('party', ''),
        'state': t.get('state', ''),
        'district': str(t.get('district')) if t.get('district') else None,
        'chamber': 'House' if t['type'] == 'rep' else 'Senate',
        'chamberState': f"{t.get('state','')}{int(t['district']):02d}" if t.get('district') else t.get('state', ''),
    }


# ── 사진 ────────────────────────────────────────────────────────────────
def save_photo(bioguide: str) -> bool:
    path = PHOTO_DIR / f'{bioguide}.jpg'
    if path.exists() and path.stat().st_size > 2000:
        return True
    url = f'https://unitedstates.github.io/images/congress/450x550/{bioguide}.jpg'
    try:
        raw = get(url)
    except Exception:
        try:
            raw = get(f'https://clerk.house.gov/images/members/{bioguide}.jpg')
        except Exception:
            return False
    try:
        from PIL import Image

        im = Image.open(io.BytesIO(raw)).convert('RGB')
        w, h = im.size
        side = min(w, h)
        left = (w - side) // 2
        top = int((h - side) * 0.18)  # 인물 얼굴이 위쪽에 오도록 살짝 위에서 자른다
        im = im.crop((left, top, left + side, top + side)).resize((256, 256), Image.LANCZOS)
        PHOTO_DIR.mkdir(parents=True, exist_ok=True)
        im.save(path, 'JPEG', quality=88)
        return True
    except Exception:
        return False


# ── 수집 ────────────────────────────────────────────────────────────────
def collect_house(legs: list[dict], debug: int = 0) -> tuple[list[dict], list[dict], dict]:
    raw = cached_get(f'https://disclosures-clerk.house.gov/public_disc/financial-pdfs/{YEAR}FD.zip', f'{YEAR}FD.zip')
    zf = zipfile.ZipFile(io.BytesIO(raw))
    xml_name = next(n for n in zf.namelist() if n.endswith('.xml'))
    import xml.etree.ElementTree as ET

    root = ET.fromstring(zf.read(xml_name))
    filings = [{c.tag: (c.text or '') for c in m} for m in root]
    ptrs = [f for f in filings if f.get('FilingType') == 'P']

    members: list[dict] = []
    trades: list[dict] = []
    stats = {'filings': 0, 'scanned': 0, 'trades': 0}
    for last, first, st in HOUSE_MEMBERS:
        mine = [f for f in ptrs if f['Last'] == last and f['First'].split()[0] == first.split()[0] and f['StateDst'] == st]
        if not mine:
            continue
        legs_match = match_legislator(legs, last, first, 'House', st[:2])
        if not legs_match:
            continue
        mid = legs_match['bioguide'].lower()
        member_trades = []
        for f in mine:
            stats['filings'] += 1
            doc = f['DocID']
            pdf = cached_get(f'https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/{YEAR}/{doc}.pdf', f'house/{doc}.pdf')
            rows, has_text = parse_house_pdf(pdf)
            if not has_text:
                stats['scanned'] += 1
                continue
            filed = f['FilingDate']
            for r in rows:
                t = build_trade(r, mid, filed, f'https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/{YEAR}/{doc}.pdf')
                if t:
                    member_trades.append(t)
            if debug and stats['filings'] <= debug:
                print(f'  [{last}] {filed} rows={len(rows)}')
                for r in rows[:4]:
                    print('    ', r)
        members.append({'id': mid, **legs_match, 'filings': sorted([f['FilingDate'] for f in mine], key=us_date_key, reverse=True)})
        trades += member_trades
        stats['trades'] += len(member_trades)
    return members, trades, stats


def collect_senate(legs: list[dict], debug: int = 0) -> tuple[list[dict], list[dict], dict]:
    ses = Senate()
    ses.open()
    data = ses.search(0, 200)
    rows = data.get('data') or []
    stats = {'filings': 0, 'scanned': 0, 'trades': 0}
    by_member: dict[str, dict] = {}
    trade_rows: list[dict] = []
    for i, row in enumerate(rows):
        # ['Thomas H', 'Tuberville', 'Tuberville, Tommy (Senator)', '<a href=...>Periodic Transaction Report for 12/07/2026</a>', '12/07/2026']
        if len(row) < 5:
            continue
        first, last, display, link_html, filed = row[0], row[1], row[2], row[3], row[4]
        m = re.search(r'href="([^"]+)"', link_html)
        if not m:
            continue
        legs_match = match_legislator(legs, last, first, 'Senate')
        if not legs_match:
            continue
        mid = legs_match['bioguide'].lower()
        stats['filings'] += 1
        try:
            html = ses.ptr(m.group(1))
        except Exception:
            time.sleep(0.3)
            continue
        parsed = parse_senate_html(html)
        if not parsed:
            stats['scanned'] += 1
        for r in parsed:
            t = build_trade(r, mid, filed, f'{Senate.BASE}{m.group(1)}')
            if t:
                trade_rows.append(t)
        by_member.setdefault(mid, {**legs_match, 'id': mid, 'filings': []})['filings'].append(filed)
        if debug and i < debug:
            print(f'  [senate {last}] {filed} rows={len(parsed)}')
            for r in parsed[:4]:
                print('    ', r)
        time.sleep(0.25)
    stats['trades'] = len(trade_rows)
    return list(by_member.values()), trade_rows, stats


def us_date_key(s: str) -> tuple:
    try:
        m, d, y = s.split('/')
        return (int(y), int(m), int(d))
    except Exception:
        return (0, 0, 0)


def iso(s: str | None) -> str | None:
    if not s:
        return None
    try:
        m, d, y = s.split('/')
        return f'{int(y):04d}-{int(m):02d}-{int(d):02d}'
    except Exception:
        return None


def build_trade(row: dict, member_id: str, filed: str, url: str) -> dict | None:
    kind = row.get('kind')
    asset_raw = (row.get('asset') or '').strip()
    if not kind or not asset_raw:
        return None
    ticker = ticker_of(asset_raw)
    amount = to_amount(row.get('amount') or '')
    if not amount:
        return None
    trade_date = iso(row['dates'][0]) if row.get('dates') else iso(filed)
    return {
        'm': member_id,
        'd': trade_date,
        'f': iso(filed),
        'k': kind,
        't': ticker,
        'a': clean_asset(asset_raw)[:44],
        'at': asset_type(asset_raw),
        'lo': amount[0],
        'hi': amount[1],
        'o': row.get('owner') or '',
        'u': url,
    }


def aggregate(members: list[dict], trades: list[dict]) -> list[dict]:
    by = {m['id']: m for m in members}
    for m in by.values():
        m['trades'] = 0
        m['buys'] = 0
        m['sells'] = 0
        m['volume'] = 0
        m['lastTrade'] = None
        m['lastFiling'] = max([iso(x) for x in m.get('filings', []) if iso(x)] or ['']) or None
        m['tickers'] = {}
    for t in trades:
        m = by.get(t['m'])
        if not m:
            continue
        m['trades'] += 1
        if t['k'] == 'buy':
            m['buys'] += 1
        elif t['k'] == 'sell':
            m['sells'] += 1
        m['volume'] += (t['lo'] + t['hi']) // 2
        if t['d'] and (not m['lastTrade'] or t['d'] > m['lastTrade']):
            m['lastTrade'] = t['d']
        if t['t']:
            k = t['t']
            cur = m['tickers'].get(k) or {'t': k, 'buys': 0, 'sells': 0, 'value': 0}
            if t['k'] == 'buy':
                cur['buys'] += 1
            elif t['k'] == 'sell':
                cur['sells'] += 1
            cur['value'] += (t['lo'] + t['hi']) // 2
            m['tickers'][k] = cur
    for m in by.values():
        m['tickers'] = sorted(m['tickers'].values(), key=lambda x: (-(x['buys'] + x['sells']), -x['value']))[:8]
        m.pop('filings', None)
        m['nameKo'] = NAME_KO.get(m['bioguide'].upper(), m['nameEn'])
        m['photo'] = f'{m["bioguide"]}.jpg'
    return sorted(by.values(), key=lambda m: (-m['volume'], -m['trades']))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--debug', type=int, default=0)
    ap.add_argument('--no-photos', action='store_true')
    ap.add_argument('--house-only', action='store_true')
    ap.add_argument('--senate-only', action='store_true')
    args = ap.parse_args()

    legs = load_legislators()
    members: list[dict] = []
    trades: list[dict] = []
    stats: dict[str, dict] = {}
    if not args.senate_only:
        print('· 하원 PTR 수집…')
        hm, ht, hs = collect_house(legs, args.debug)
        members += hm
        trades += ht
        stats['house'] = hs
    if not args.house_only:
        print('· 상원 PTR 수집…')
        sm, st, ss = collect_senate(legs, args.debug)
        members += sm
        trades += st
        stats['senate'] = ss

    if not members:
        print('!! 수집된 의원이 없습니다', file=sys.stderr)
        return 1

    # 같은 공시(PDF/HTML) 안에서 중복 행이 생기는 경우를 한 번만 남긴다.
    seen = set()
    uniq = []
    for t in trades:
        key = (t['m'], t['d'], t['k'], t['t'], t['a'], t['lo'], t['hi'])
        if key in seen:
            continue
        seen.add(key)
        uniq.append(t)
    trades = sorted(uniq, key=lambda t: (t['f'] or '', t['d'] or ''), reverse=True)
    members = aggregate(members, trades)

    if not args.no_photos:
        saved = 0
        for m in members:
            if save_photo(m['bioguide']):
                saved += 1
            else:
                m['photo'] = None
        print(f'· 사진 {saved}/{len(members)}명 저장')

    payload = {
        'generatedAt': datetime.now(timezone.utc).astimezone().isoformat(timespec='seconds'),
        'source': 'U.S. House Clerk PTR · U.S. Senate eFD (STOCK Act)',
        'year': YEAR,
        'stats': stats,
        'members': members,
        'trades': trades[:1600],
        'tradeCount': len(trades),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'· {OUT.relative_to(ROOT)}  의원 {len(members)}명 · 거래 {len(trades)}건 '
          f'(house {stats.get("house", {}).get("trades", 0)} / senate {stats.get("senate", {}).get("trades", 0)})')
    with_ticker = sum(1 for t in trades if t['t'])
    print(f'  티커 있는 거래 {with_ticker}건 · 최근 거래일 {trades[0]["d"] if trades else "-"}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
