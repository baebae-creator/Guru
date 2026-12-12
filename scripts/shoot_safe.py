"""구루픽 SafeArea 검수 — 412x915·360x800 에서 온보딩·Pro·홈·탭·상세 화면을 촬영한다.

사용:
    python3 scripts/shoot_safe.py <dist 폴더> <출력 폴더 접두어>

예) python3 scripts/shoot_safe.py dist-safe shots/safe
"""
import asyncio
import http.server
import os
import socketserver
import sys
import threading

from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = sys.argv[1] if len(sys.argv) > 1 else "dist-safe"
OUT_PREFIX = sys.argv[2] if len(sys.argv) > 2 else "shots/safe"
PORT = 8094

SIZES = [(412, 915), (360, 800)]


def serve():
    os.chdir(os.path.join(ROOT, "app", DIST))
    handler = http.server.SimpleHTTPRequestHandler
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


async def main():
    serve()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w, h in SIZES:
            out = os.path.join(ROOT, OUT_PREFIX, f"{w}x{h}")
            os.makedirs(out, exist_ok=True)
            ctx = await b.new_context(
                viewport={"width": w, "height": h},
                device_scale_factor=2,
                locale="ko-KR",
            )
            page = await ctx.new_page()
            errs = []
            page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            await page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
            await page.wait_for_timeout(2600)

            async def shot(name):
                await page.wait_for_timeout(450)
                await page.screenshot(path=os.path.join(out, f"{name}.png"))
                print("shot", w, h, name)

            await shot("01_onboarding_1")
            await page.get_by_text("다음", exact=True).click()
            await shot("02_onboarding_2")
            await page.get_by_text("다음", exact=True).click()
            await shot("03_onboarding_last")
            await page.get_by_text("시작하기", exact=True).click()
            await shot("04_pro_intro")
            await page.get_by_text("닫기", exact=True).first.click()
            await shot("05_home")

            await page.mouse.move(w / 2, h / 2)
            await page.mouse.wheel(0, 2400)
            await shot("06_home_bottom")

            for label, name in [("랭킹", "07_ranking"), ("검색", "08_search"), ("설정", "09_settings")]:
                await page.get_by_text(label, exact=True).last.click()
                await shot(name)

            await page.mouse.move(w / 2, h / 2)
            await page.mouse.wheel(0, 2200)
            await shot("10_settings_bottom")

            await page.get_by_text("랭킹", exact=True).last.click()
            await shot("11_ranking_top")
            try:
                await page.get_by_text("짐 사이먼스", exact=True).first.click()
                await shot("12_guru")
                await page.mouse.wheel(0, 900)
                await shot("13_guru_scroll")
                await page.get_by_label("뒤로").click()
            except Exception as e:  # 인물 목록이 달라지면 건너뛴다
                print("guru skip:", e)

            await page.get_by_text("검색", exact=True).last.click()
            inp = page.get_by_label("종목 검색")
            await inp.fill("NVDA")
            await inp.press("Enter")
            await shot("14_search_results")
            try:
                await page.get_by_text("NVIDIA", exact=False).first.click()
                await shot("15_stock")
                await page.mouse.wheel(0, 1200)
                await shot("16_stock_scroll")
                await page.get_by_label("뒤로").click()
            except Exception as e:
                print("stock skip:", e)

            print("console errors:", errs[:5])
            await ctx.close()
        await b.close()


asyncio.run(main())
