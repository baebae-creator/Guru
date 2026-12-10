"""무료 한도 → Pro 모달 동작 확인용 디버그."""
import asyncio
import http.server
import os
import socketserver
import threading

from playwright.async_api import async_playwright

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "dist")
PORT = 8094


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
        await page.wait_for_timeout(2000)
        await page.get_by_text("검색", exact=True).first.click()
        for q in ("NVDA", "AAPL"):
            i = page.get_by_label("종목 검색")
            await i.fill(q)
            await i.press("Enter")
            await page.wait_for_timeout(500)
        print("after 2 searches, body text:", (await page.inner_text("body"))[:200].replace("\n", " | "))
        i = page.get_by_label("종목 검색")
        await i.fill("MSFT")
        await i.press("Enter")
        await page.wait_for_timeout(900)
        body = await page.inner_text("body")
        print("modal headline present:", "오늘 검색 2회를" in body)
        print("body tail:", body[-260:].replace("\n", " | "))
        await page.screenshot(path=os.path.join(os.path.dirname(ROOT), "shots", "dbg_modal.png"))
        # 폴로우 한도: 랭킹 → 구루 두 명 팔로우
        await page.get_by_text("랭킹", exact=True).first.click()
        await page.get_by_text("짐 사이먼스", exact=True).first.click()
        await page.get_by_text("팔로우", exact=True).first.click()
        await page.get_by_text("‹ 뒤로", exact=True).first.click()
        await page.get_by_text("줄리언 로버트슨", exact=True).first.click()
        await page.get_by_text("팔로우", exact=True).first.click()
        await page.wait_for_timeout(800)
        body = await page.inner_text("body")
        print("follow limit modal:", "두 번째 구루부터는" in body)
        await page.screenshot(path=os.path.join(os.path.dirname(ROOT), "shots", "dbg_follow_modal.png"))
        await b.close()


asyncio.run(main())
