#!/usr/bin/env python3
"""영어(en) 화면 스크린샷 — 미국 타겟 출시 검수용.

- `app/dist-qa` 웹 번들을 띄우고 Playwright 로 캡처한다.
- 번들은 `EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:8791` 로 빌드해야 한다
  (scripts/qa_proxy.py 가 market-data 흉내를 내며, 목표주가는 Nasdaq 실데이터).
- 새 프로필은 온보딩 → Pro 안내(닫기) → 홈 순서로 진행한다.

  python3 scripts/qa_proxy.py &                 # 프록시
  (cd app && EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:8791 EXPO_PUBLIC_SUPABASE_ANON_KEY=qa \
     npx expo export --platform web --output-dir dist-qa)
  python3 scripts/shoot_en.py
"""
import asyncio
import http.server
import os
import socketserver
import sys
import threading
from http.server import ThreadingHTTPServer

from playwright.async_api import async_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qa_proxy  # noqa: E402  (market-data 프록시를 같은 프로세스에서 띄운다)

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'app', 'dist-qa')
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'docs', 'screens_en')
PORT = 8096


def serve():
    os.chdir(ROOT)
    handler = http.server.SimpleHTTPRequestHandler

    class Quiet(handler):
        def log_message(self, *args):
            pass

    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(('127.0.0.1', PORT), Quiet)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


async def main():
    os.makedirs(OUT, exist_ok=True)
    serve()
    proxy = ThreadingHTTPServer(('127.0.0.1', 8791), qa_proxy.Handler)
    threading.Thread(target=proxy.serve_forever, daemon=True).start()
    print('QA proxy started')
    # 네트워크는 별도 프로세스(qa_snapshot.py)가 미리 받아 둔 스냅샷을 쓴다.
    print('fixtures:', len(qa_proxy.fixtures()))
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='en-US')
        errs = []
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await page.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
        await page.wait_for_timeout(2500)

        async def shot(name, wait=450):
            await page.wait_for_timeout(wait)
            await page.screenshot(path=os.path.join(OUT, f'{name}.png'))
            print('shot', name)

        # 1) 온보딩 3장 → Pro 안내
        await shot('onboarding_1')
        for i in (2, 3):
            await page.get_by_text('Continue', exact=True).first.click()
            await shot(f'onboarding_{i}')
        await page.get_by_text('Get started', exact=True).first.click()
        await page.wait_for_timeout(700)
        await shot('paywall_intro')
        await page.get_by_text('Close', exact=True).first.click()
        await page.wait_for_timeout(500)

        # 2) 홈
        await shot('home')
        await page.mouse.wheel(0, 900)
        await shot('home_congress')
        await page.mouse.wheel(0, 900)
        await shot('home_consensus')

        # 3) 랭킹 → 의회
        await page.get_by_label('Tab: Ranking').click()
        await shot('ranking')
        await page.get_by_text('13F 1Y', exact=True).first.click()
        await shot('ranking_13f')
        await page.get_by_label('Congress 29').click()
        await shot('ranking_congress')
        await page.get_by_label('Nancy Pelosi — Congress Stock Tracker').first.click(timeout=10000)
        await shot('congress_member')
        await page.mouse.wheel(0, 700)
        await shot('congress_member_trades')

        # 4) 종목 상세 — 목표주가 컨센서스
        await page.get_by_label('Back').first.click()
        await page.wait_for_timeout(500)
        await page.get_by_label('Tab: Search').click()
        await shot('search')
        inp = page.get_by_label('Search tickers')
        await inp.fill('NVDA')
        await inp.press('Enter')
        await page.wait_for_timeout(1200)
        await page.get_by_text('NVIDIA', exact=False).first.click()
        await page.wait_for_timeout(2500)
        await shot('stock_forecast', 1200)
        await page.mouse.wheel(0, 760)
        await shot('stock_forecast_scenarios')
        await page.mouse.wheel(0, 700)
        await shot('stock_holders')

        # 5) 설정 + 페이월(3티어)
        await page.get_by_label('Back').first.click()
        await page.get_by_label('Tab: Settings').click()
        await shot('settings')
        await page.mouse.wheel(0, 820)
        await shot('settings_plans')
        await page.get_by_text('Start 7-Day Free Trial', exact=True).first.click()
        await page.wait_for_timeout(700)
        await shot('paywall_tiers')

        # 6) 코인 상세(영문 크립토 패널) — 이 화면에서 영어 캡처를 끝낸다
        await page.get_by_text('Close', exact=True).first.click()
        await page.wait_for_timeout(400)
        await page.get_by_label('Tab: Search').click()
        box = page.get_by_label('Search tickers')
        await box.fill('BTC-USD')
        await box.press('Enter')
        await page.wait_for_timeout(1200)
        await page.get_by_text('Bitcoin', exact=True).first.click()
        await page.wait_for_timeout(2500)
        await page.mouse.wheel(0, 1000)
        await shot('stock_crypto', 2500)

        # 7) 한국어 화면 검수 — 새로 열어 홈부터(저장된 언어는 영어)
        await page.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
        await page.wait_for_timeout(1200)
        # 무료 검색 한도(하루 2회)에 걸려 페이월이 뜨지 않도록 이 QA 세션은 Pro 로 둔다.
        await page.evaluate(
            """() => {
                const KEY = 'gurufollow.v1';
                const raw = localStorage.getItem(KEY);
                const s = raw ? JSON.parse(raw) : {};
                s.pro = true;
                localStorage.setItem(KEY, JSON.stringify(s));
            }"""
        )
        await page.reload(wait_until='networkidle')
        await page.wait_for_timeout(1600)
        await page.get_by_label('Tab: Settings').click()
        await page.wait_for_timeout(400)
        await page.get_by_label('한국어').click()
        await page.wait_for_timeout(700)
        await shot('ko_settings')
        await page.get_by_label('탭: 홈').click()
        await page.wait_for_timeout(900)
        await shot('ko_home')
        await page.mouse.wheel(0, 1500)
        await shot('ko_home_congress')
        await page.get_by_label('탭: 검색').click()
        inp2 = page.get_by_label('종목 검색')
        await inp2.fill('NVDA')
        await inp2.press('Enter')
        await page.wait_for_timeout(1200)
        await page.get_by_text('엔비디아', exact=False).first.click()
        await page.wait_for_timeout(2200)
        await shot('ko_stock_forecast', 900)
        await page.mouse.wheel(0, 800)
        await shot('ko_stock_scenarios')
        await page.get_by_label('뒤로').first.click()
        await page.wait_for_timeout(500)
        await page.get_by_label('탭: 랭킹').click()
        await page.get_by_label('의회 29').click()
        await page.wait_for_timeout(600)
        await shot('ko_ranking_congress')

        print('console errors:', len(errs))
        for e in errs[:8]:
            print('  ', e[:240])
        await b.close()


asyncio.run(main())
