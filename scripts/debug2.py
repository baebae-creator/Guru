import asyncio
import http.server
import os
import socketserver
import threading

from playwright.async_api import async_playwright

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "dist")
PORT = 8095


def serve():
    os.chdir(ROOT)
    handler = http.server.SimpleHTTPRequestHandler
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()


async def main():
    serve()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await b.new_page(viewport={"width": 390, "height": 844})
        await page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
        await page.wait_for_timeout(1800)
        await page.get_by_text("검색", exact=True).first.click()
        for q in ("NVDA", "AAPL", "MSFT"):
            i = page.get_by_label("종목 검색")
            await i.fill(q)
            await i.press("Enter")
            await page.wait_for_timeout(400)
        info = await page.evaluate(
            """() => {
              const de = document.documentElement;
              const els = [...document.querySelectorAll('div')].filter(e => e.textContent.trim().startsWith('오늘 검색 2회를'));
              const m = els[els.length-1];
              const r = m ? m.getBoundingClientRect() : null;
              return {
                scrollLeft: de.scrollLeft, scrollWidth: de.scrollWidth, clientWidth: de.clientWidth,
                bodyScroll: document.body.scrollWidth,
                modalRect: r ? {x:r.x,y:r.y,w:r.width,h:r.height} : null,
                modalCount: els.length,
              };
            }"""
        )
        print(info)
        await page.screenshot(path=os.path.join(os.path.dirname(ROOT), "shots", "dbg2.png"))
        await b.close()


asyncio.run(main())
