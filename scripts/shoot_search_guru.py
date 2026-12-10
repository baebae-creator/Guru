"""검색 결과의 구루 행(실사 사진)을 docs/screens/search_guru.png로 남긴다.

무료 검색 한도(하루 2회) 때문에 본 스크린샷 스크립트와 분리해 새 브라우저 세션에서 한 번만 검색한다.
"""
import asyncio
import http.server
import os
import socketserver
import threading

from playwright.async_api import async_playwright

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.join(BASE, "app", "dist")
OUT = os.path.join(BASE, "docs", "screens")
PORT = 8097


def serve():
    os.chdir(ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), http.server.SimpleHTTPRequestHandler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


async def main():
    serve()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errs = []
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        await page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
        await page.wait_for_timeout(2500)
        await page.get_by_label("탭: 검색").click()
        inp = page.get_by_label("종목 검색")
        await inp.fill("버핏")
        await inp.press("Enter")
        await page.wait_for_timeout(900)
        await page.mouse.wheel(0, 420)
        await page.screenshot(path=os.path.join(OUT, "search_guru.png"))
        print("shot search_guru; console errors:", len(errs))
        await b.close()


asyncio.run(main())
