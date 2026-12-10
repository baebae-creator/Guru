"""새 화면(차트·전체 검색·코인·Form 4) 웹 스크린샷 QA."""
import asyncio
import http.server
import os
import socketserver
import threading

from playwright.async_api import async_playwright

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "dist")
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "shots", "new")
PORT = 8097


def serve():
    os.chdir(ROOT)
    handler = http.server.SimpleHTTPRequestHandler
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


async def main():
    os.makedirs(OUT, exist_ok=True)
    serve()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errs = []
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs.append(f"PAGEERROR {e}"))
        await page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
        await page.wait_for_timeout(2500)
        keys = await page.evaluate("Object.keys(localStorage)")
        print("localStorage keys:", keys)
        await page.evaluate(
            "() => { const k = Object.keys(localStorage).find((x) => x.includes('gurufollow')) || 'gurufollow.v1';"
            " let st = {}; try { st = JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) {}"
            " st.pro = true; st.searchDate = ''; st.searchCount = 0;"
            " localStorage.setItem(k, JSON.stringify(st)); }"
        )
        await page.reload(wait_until="networkidle")
        await page.wait_for_timeout(3000)

        async def shot(name):
            await page.wait_for_timeout(450)
            await page.screenshot(path=os.path.join(OUT, f"{name}.png"))
            print("shot", name)

        async def back():
            await page.mouse.wheel(0, -2600)
            await page.wait_for_timeout(250)
            await page.get_by_label("뒤로").click()
            await page.wait_for_timeout(500)

        await shot("home")
        await page.mouse.wheel(0, 700)
        await shot("home_scroll")
        await page.mouse.wheel(0, 700)
        await shot("home_scroll2")

        # 검색 → 삼성전자
        await page.get_by_label("탭: 검색").click()
        await page.wait_for_timeout(500)
        await shot("search_empty")
        inp = page.get_by_label("종목 검색")
        await inp.fill("삼성전자")
        await page.wait_for_timeout(2500)
        await shot("search_samsung")
        await page.get_by_label("삼성전자 종목").first.click()
        await page.wait_for_timeout(2500)
        await shot("stock_samsung")
        await page.mouse.wheel(0, 520)
        await shot("stock_samsung2")
        await back()

        # MSTR (13F 없음)
        await inp.fill("MSTR")
        await page.wait_for_timeout(2500)
        await shot("search_mstr")
        await page.get_by_label("마이크로스트래티지 종목").first.click()
        await page.wait_for_timeout(2500)
        await shot("stock_mstr")
        await page.mouse.wheel(0, 700)
        await shot("stock_mstr2")
        await back()

        # 비트코인
        await inp.fill("비트코인")
        await page.wait_for_timeout(2500)
        await shot("search_btc")
        await page.get_by_label("비트코인 종목").first.click()
        await page.wait_for_timeout(2800)
        await shot("crypto_btc")
        await page.mouse.wheel(0, 620)
        await shot("crypto_btc2")
        await page.mouse.wheel(0, 620)
        await shot("crypto_btc3")
        await back()

        # 엔비디아 (13F 종목)
        await inp.fill("엔비디아")
        await page.wait_for_timeout(2500)
        await shot("search_nvda")
        await page.get_by_label("엔비디아 종목").first.click()
        await page.wait_for_timeout(2500)
        await shot("stock_nvda")
        await back()

        # 랭킹
        await page.get_by_label("탭: 랭킹").click()
        await page.wait_for_timeout(700)
        await shot("ranking_all")
        await page.get_by_label("탭: Form 4 8").click()
        await page.wait_for_timeout(700)
        await shot("ranking_form4")
        await page.get_by_label("일론 머스크 상세").first.click()
        await page.wait_for_timeout(900)
        await shot("guru_musk")
        await page.mouse.wheel(0, 620)
        await shot("guru_musk2")
        await back()
        await page.get_by_label("탭: 13F 32").click()
        await page.wait_for_timeout(600)
        await page.get_by_text("빌 게이츠", exact=True).first.click()
        await page.wait_for_timeout(900)
        await shot("guru_gates")
        await page.mouse.wheel(0, 700)
        await shot("guru_gates2")

        print("ERRORS", len(errs))
        for e in errs[:20]:
            print("  ", e[:220])
        await b.close()


if __name__ == "__main__":
    asyncio.run(main())
