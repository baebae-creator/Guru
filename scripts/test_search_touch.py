"""검색 사전·차트 터치 동작 확인."""
import asyncio
import http.server
import os
import socketserver
import threading

from playwright.async_api import async_playwright

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "dist")
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "shots", "new")
PORT = 8099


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
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        await page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
        await page.wait_for_timeout(2500)
        await page.evaluate(
            "() => { const k = 'gurufollow.v1'; let st = {}; try { st = JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) {} st.pro = true; st.searchCount = 0; localStorage.setItem(k, JSON.stringify(st)); }"
        )
        await page.reload(wait_until="networkidle")
        await page.wait_for_timeout(2500)
        await page.get_by_label("탭: 검색").click()
        inp = page.get_by_label("종목 검색")

        for q, label in [("samsung", "삼성전자 종목"), ("하이닉스", "SK하이닉스 종목"), ("솔라나", "솔라나 종목")]:
            await inp.fill(q)
            await page.wait_for_timeout(2200)
            names = await page.get_by_text("종목", exact=False).all_inner_texts()
            print(q, "→", [n for n in names if "종목" in n][:4], "label found:", await page.get_by_label(label).count())
            await page.screenshot(path=os.path.join(OUT, f"search_{q}.png"))

        await inp.fill("삼성전자")
        await page.wait_for_timeout(2000)
        await page.get_by_label("삼성전자 종목").first.click()
        await page.wait_for_timeout(2500)
        # 차트 중앙을 눌러 툴팁이 뜨는지 확인
        box = await page.get_by_text("1개월 수익률").first.bounding_box()
        print("chart box", box)
        await page.mouse.move(195, 470)
        await page.mouse.down()
        await page.mouse.move(240, 470, steps=5)
        await page.wait_for_timeout(600)
        await page.screenshot(path=os.path.join(OUT, "chart_touch.png"))
        await page.mouse.up()
        print("errors", errs[:5])
        await b.close()


if __name__ == "__main__":
    asyncio.run(main())
