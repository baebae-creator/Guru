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
        await page.wait_for_timeout(2500)

        async def shot(name):
            await page.wait_for_timeout(500)
            await page.screenshot(path=os.path.join(OUT, f"{name}.png"))
            print("shot", name)

        await shot("01_radar")
        await page.get_by_text("랭킹", exact=True).first.click()
        await shot("02_ranking")
        await page.get_by_text("13F 계산 1년", exact=True).first.click()
        await shot("03_ranking_13f")
        # 구루 상세
        await page.get_by_text("짐 사이먼스", exact=True).first.click()
        await shot("04_guru")
        await page.mouse.wheel(0, 700)
        await shot("05_guru_scroll")
        await page.get_by_text("팔로우", exact=True).first.click()
        await shot("06_guru_followed")
        await page.get_by_text("‹ 뒤로", exact=True).first.click()
        # 검색
        await page.get_by_text("검색", exact=True).first.click()
        await shot("07_search")
        inp = page.get_by_label("종목 검색")
        await inp.fill("NVDA")
        await inp.press("Enter")
        await shot("08_search_results")
        await page.get_by_text("NVIDIA", exact=False).first.click()
        await shot("09_stock")
        await page.get_by_text("‹ 뒤로", exact=True).first.click()
        # 설정
        await page.get_by_text("설정", exact=True).first.click()
        await shot("10_settings")
        await page.mouse.wheel(0, 600)
        await shot("11_settings_scroll")
        # 무료 검색 한도 → Pro 모달 (두 번 더 검색)
        await page.get_by_text("검색", exact=True).first.click()
        for q in ("AAPL", "MSFT", "TSLA"):
            i = page.get_by_label("종목 검색")
            await i.fill(q)
            await i.press("Enter")
            await page.wait_for_timeout(400)
        await shot("12_pro_modal")
        print("console errors:", len(errs))
        for e in errs[:5]:
            print("  ", e[:200])
        await b.close()


asyncio.run(main())
