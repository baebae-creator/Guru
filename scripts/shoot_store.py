"""Play 스토어 등록용 화면 캡처 (구루픽). app/dist 웹 번들을 띄워 6장을 찍는다."""
import asyncio
import http.server
import os
import socketserver
import threading

from playwright.async_api import async_playwright

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.join(BASE, "app", "dist")
OUT = os.path.join(BASE, "store_shot_raw")
PORT = 8099


def serve():
    os.chdir(ROOT)
    handler = http.server.SimpleHTTPRequestHandler
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()


async def main():
    os.makedirs(OUT, exist_ok=True)
    serve()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errs = []
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        await page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
        await page.wait_for_timeout(3000)

        async def shot(name):
            await page.wait_for_timeout(600)
            await page.screenshot(path=os.path.join(OUT, f"{name}.png"))
            print("shot", name)

        # 1) 홈
        await shot("1_home")

        # 2) 랭킹 (13F 1년)
        await page.get_by_label("탭: 랭킹").click()
        await page.wait_for_timeout(500)
        await page.get_by_label("탭: 13F 1년").click()
        await shot("2_ranking")

        # 3) 구루 상세
        await page.get_by_text("짐 사이먼스", exact=True).first.click()
        await page.wait_for_timeout(900)
        await shot("3_guru")
        await page.get_by_label("뒤로").click()

        # 4) 검색 → 미국 NVDA 상세
        await page.get_by_label("탭: 검색").click()
        inp = page.get_by_label("종목 검색")
        await inp.fill("NVDA")
        await inp.press("Enter")
        await page.wait_for_timeout(1200)
        await shot("4_search")
        # 미국 상장 NVDA 행(첫 결과)을 고른다 — 캐나다 NVDA.TO 가 아니라
        await page.get_by_text("엔비디아", exact=True).first.click()
        await page.wait_for_timeout(1500)
        await shot("5_stock")

        # 6) Pro 모달 (알림 벨 → Pro 안내)
        await page.get_by_label("뒤로").click()
        await page.get_by_label("탭: 홈").click()
        await page.wait_for_timeout(600)
        await page.get_by_label("알림").first.click()
        await page.wait_for_timeout(900)
        await shot("6_pro")

        print("console errors:", len(errs))
        await b.close()


asyncio.run(main())
