"""무료 검색 한도 동작 검증: 결과 없음·입력만으로는 차감되지 않고, 결과를 열 때만 1회."""
import asyncio
import http.server
import os
import socketserver
import threading

from playwright.async_api import async_playwright

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "dist")
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "shots", "new")
PORT = 8098


def serve():
    os.chdir(ROOT)
    handler = http.server.SimpleHTTPRequestHandler
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


async def main():
    serve()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        page = await ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        await page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
        await page.wait_for_timeout(2500)
        await page.get_by_label("탭: 검색").click()
        await page.wait_for_timeout(500)

        async def quota():
            await page.wait_for_timeout(300)
            return await page.get_by_text("무료 검색", exact=False).first.inner_text()

        print("start:", await quota())

        inp = page.get_by_label("종목 검색")
        await inp.fill("zzzqqq없는종목")
        await page.wait_for_timeout(2200)
        print("after empty search:", await quota())
        await page.screenshot(path=os.path.join(OUT, "quota_empty.png"))

        await inp.fill("삼성전자")
        await page.wait_for_timeout(2000)
        print("after typing only:", await quota())
        await page.get_by_label("삼성전자 종목").first.click()
        await page.wait_for_timeout(1200)
        await page.get_by_label("뒤로").click()
        await page.wait_for_timeout(500)
        print("after 1st open:", await quota())

        await inp.fill("MSTR")
        await page.wait_for_timeout(2000)
        await page.get_by_label("마이크로스트래티지 종목").first.click()
        await page.wait_for_timeout(1200)
        await page.get_by_label("뒤로").click()
        await page.wait_for_timeout(500)
        print("after 2nd open:", await quota())
        await page.screenshot(path=os.path.join(OUT, "quota_used.png"))

        await inp.fill("비트코인")
        await page.wait_for_timeout(2000)
        await page.get_by_label("비트코인 종목").first.click()
        await page.wait_for_timeout(1000)
        modal = await page.get_by_text("무료 검색을 다 썼", exact=False).count()
        print("pro modal text count:", modal)
        await page.screenshot(path=os.path.join(OUT, "quota_modal.png"))
        print("page errors:", errs)
        await b.close()


if __name__ == "__main__":
    asyncio.run(main())
