"""웹 번들(dist)을 로컬에서 띄우고 화면별 스크린샷을 남긴다(디자인 검수용)."""
import asyncio
import http.server
import os
import socketserver
import threading

from playwright.async_api import async_playwright

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "dist")
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "shots")
PORT = 8093


def serve():
    os.chdir(ROOT)
    handler = http.server.SimpleHTTPRequestHandler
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
        await page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
        await page.wait_for_timeout(2800)

        async def shot(name):
            await page.wait_for_timeout(500)
            await page.screenshot(path=os.path.join(OUT, f"{name}.png"))
            print("shot", name)

        await shot("01_home")
        await page.mouse.wheel(0, 780)
        await shot("02_home_scroll")
        await page.mouse.wheel(0, 900)
        await shot("03_home_scroll2")

        await page.get_by_label("탭: 랭킹").click()
        await shot("04_ranking")
        await page.get_by_label("탭: 13F 1년").click()
        await shot("05_ranking_13f")

        await page.get_by_text("짐 사이먼스", exact=True).first.click()
        await shot("06_guru")
        await page.mouse.wheel(0, 520)
        await shot("07_guru_sector")
        await page.get_by_label("탭: 보유 상위").click()
        await page.mouse.wheel(0, 420)
        await shot("08_guru_top")
        await page.get_by_label("탭: 최근 매매").click()
        await page.mouse.wheel(0, -900)
        await page.get_by_text("팔로우", exact=True).first.click()
        await shot("09_guru_followed")

        await page.get_by_label("뒤로").click()
        await page.get_by_label("탭: 검색").click()
        await shot("10_search")
        inp = page.get_by_label("종목 검색")
        await inp.fill("NVDA")
        await inp.press("Enter")
        await shot("11_search_results")
        await page.get_by_text("NVIDIA", exact=False).first.click()
        await shot("12_stock")
        await page.mouse.wheel(0, 560)
        await shot("13_stock_scroll")
        await page.get_by_label("뒤로").click()

        await page.get_by_label("탭: 설정").click()
        await shot("14_settings")
        await page.mouse.move(195, 500)
        await page.mouse.wheel(0, 700)
        await shot("15_settings_scroll")

        # 무료 검색 한도 → Pro 모달 (NVDA로 1회 사용, 두 번 더 검색)
        await page.get_by_label("탭: 검색").click()
        for q in ("AAPL", "MSFT"):
            i = page.get_by_label("종목 검색")
            await i.fill(q)
            await i.press("Enter")
            await page.wait_for_timeout(700)
        await page.wait_for_timeout(700)
        await shot("16_pro_modal")

        print("console errors:", len(errs))
        for e in errs[:8]:
            print("  ", e[:300])
        await b.close()


asyncio.run(main())
