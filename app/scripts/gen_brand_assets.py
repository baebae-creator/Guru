"""구루픽(GuruPick) 브랜드 에셋 생성.

원본 마크: downloads/guru_sleek_1.png (미니멀 'G' + 에메랄드 점)
  · 마크만 알파로 뽑아(배경색 역산) #0B0D12 풀블리드 위에 다시 얹는다.
    둥근 모서리 테두리·비네트가 따라오지 않게 하려는 것.
  · 글로우까지 담되, 잘린 자리가 보이지 않도록 넉넉히 크롭하고 아주 옅은
    잔여 알파는 0으로 눌러 배경을 평평하게 만든다.

출력
  assets/icon.png                     1024  (스토어/런처 아이콘, 풀블리드)
  assets/android-icon-foreground.png   1024  (Adaptive Icon 전경, 투명, 안전영역 66%)
  assets/android-icon-background.png   1024  (단색 #0B0D12)
  assets/android-icon-monochrome.png   1024  (테마 아이콘용 흰 실루엣)
  assets/splash-icon.png               1024
  assets/favicon.png                    64
  assets/store/icon_512.png            512
  assets/store/feature_graphic_1024x500.png

사용: python3 scripts/gen_brand_assets.py
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "..", "..", "downloads", "guru_sleek_1.png")
ASSETS = os.path.join(ROOT, "assets")
STORE = os.path.join(ASSETS, "store")
BG = (11, 13, 18)          # #0B0D12
GREEN = (52, 211, 153)     # 에메랄드
FONT_KR = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf"
FONT_SANS = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"


def extract_mark():
    """원본에서 마크(G + 점 + 글로우)를 RGBA로 뽑는다.

    return: (mark RGBA, core box) — core box 는 글로우를 뺀 마크 본체 영역.
    """
    im = Image.open(SRC).convert("RGB")
    a = np.asarray(im).astype(np.float64)

    # 배경색: 마크에서 먼 지점(캔버스 상단 중앙)의 색
    B = a[150, 560:700].reshape(-1, 3).mean(axis=0)

    core_mask = a.max(axis=2) > 128          # 마크 본체
    cy, cx = np.where(core_mask)
    core = (cx.min(), cy.min(), cx.max() + 1, cy.max() + 1)

    pad = 90                                  # 글로우가 자연히 사라질 만큼
    x0, y0 = max(0, core[0] - pad), max(0, core[1] - pad)
    x1 = min(a.shape[1], core[2] + pad)
    y1 = min(a.shape[0], core[3] + pad)
    crop = a[y0:y1, x0:x1]

    # 점(에메랄드) 색
    sat = crop[:, :, 1] - np.maximum(crop[:, :, 0], crop[:, :, 2])
    py, px = np.unravel_index(np.argmax(sat), sat.shape)
    F_g = crop[py - 4:py + 5, px - 4:px + 5].reshape(-1, 3).mean(axis=0)
    F_w = np.array([255.0, 255.0, 255.0])

    def alpha_of(F):
        d = F - B
        return np.clip(((crop - B) @ d) / (d @ d), 0.0, 1.0)

    a_w, a_g = alpha_of(F_w), alpha_of(F_g)
    # 초록 기미가 있는 픽셀만 점으로 본다(부드럽게 섞어 잡티 방지)
    w = np.clip((sat - 2.0) / 14.0, 0.0, 1.0)[..., None]
    alpha = (1 - w[..., 0]) * a_w + w[..., 0] * a_g
    rgb = (1 - w) * F_w + w * F_g

    # 옅은 잔여 알파(배경 밝기 차·노이즈)는 눌러 평평한 #0B0D12 로
    alpha = np.clip((alpha - 0.06) / 0.94, 0.0, 1.0)
    alpha = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8), "L")
                       .filter(ImageFilter.GaussianBlur(0.7)), dtype=np.float64) / 255.0
    alpha = np.where(alpha < 0.02, 0.0, alpha)

    out = np.dstack([np.clip(rgb, 0, 255), alpha * 255.0])
    mark = Image.fromarray(out.astype(np.uint8), "RGBA")
    return mark, (core[0] - x0, core[1] - y0, core[2] - x0, core[3] - y0)


def place(mark, core, canvas, core_h, bg=None, offset=(0, 0)):
    """마크 본체 높이가 core_h 가 되게 스케일해 canvas 중앙에 얹는다."""
    s = core_h / (core[3] - core[1])
    w, h = round(mark.width * s), round(mark.height * s)
    m = mark.resize((w, h), Image.LANCZOS)
    base = Image.new("RGBA", canvas, (bg + (255,)) if bg else (0, 0, 0, 0))

    ccx, ccy = (core[0] + core[2]) / 2 * s, (core[1] + core[3]) / 2 * s
    x = round(canvas[0] / 2 - ccx) + offset[0]
    y = round(canvas[1] / 2 - ccy) + offset[1]
    base.alpha_composite(m, (x, y))
    return base


def monochrome(mark):
    """테마 아이콘용 실루엣: 글로우·잡티를 걷어내고 본체만 남긴다."""
    a = np.asarray(mark).astype(np.float64)
    al = np.clip((a[..., 3] / 255.0 - 0.35) / 0.30, 0.0, 1.0)
    out = np.zeros_like(a)
    out[..., :3] = 255.0
    out[..., 3] = al * 255.0
    return Image.fromarray(out.astype(np.uint8), "RGBA")


def glow_layer(size, center, radius, color, opacity):
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse(
        [center[0] - radius, center[1] - radius, center[0] + radius, center[1] + radius],
        fill=color + (opacity,),
    )
    return layer.filter(ImageFilter.GaussianBlur(radius / 2.2))


def feature_graphic(mark, core):
    W, H = 1024, 500
    base = Image.new("RGBA", (W, H), BG + (255,))
    base.alpha_composite(glow_layer((W, H), (860, 300), 380, GREEN, 42))
    base.alpha_composite(glow_layer((W, H), (140, -60), 300, (255, 255, 255), 10))

    grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    for x in range(0, W, 64):
        gd.line([(x, 0), (x, H)], fill=(255, 255, 255, 7))
    for y in range(0, H, 64):
        gd.line([(0, y), (W, y)], fill=(255, 255, 255, 7))
    base.alpha_composite(grid)

    # 마크를 담은 라운드 타일
    ts = 268
    tile = Image.new("RGBA", (ts, ts), (0, 0, 0, 0))
    td = ImageDraw.Draw(tile)
    td.rounded_rectangle([1, 1, ts - 2, ts - 2], radius=62, fill=(16, 19, 26, 255),
                         outline=(255, 255, 255, 24), width=2)
    tile.alpha_composite(place(mark, core, (ts, ts), 196), (0, 0))
    base.alpha_composite(tile, (92, (H - ts) // 2))

    d = ImageDraw.Draw(base)
    tx = 92 + ts + 60
    f_kr = ImageFont.truetype(FONT_KR, 94)
    f_en = ImageFont.truetype(FONT_SANS, 34)
    f_en_s = ImageFont.truetype(FONT_SANS, 22)
    f_tag = ImageFont.truetype(FONT_KR, 30)

    d.text((tx, 156), "구루픽", font=f_kr, fill=(255, 255, 255, 255),
           stroke_width=3, stroke_fill=(255, 255, 255, 255))
    cx = tx + 2
    for ch in "GURUPICK":
        d.text((cx, 120), ch, font=f_en, fill=GREEN + (255,))
        cx += d.textlength(ch, font=f_en) + 4
    d.text((tx, 298), "미국 주식 구루 13F 공시 트래커", font=f_tag, fill=(196, 203, 216, 255))
    d.text((tx, 348), "SEC 13F · 13D · 13G   DISCLOSURE ALERTS", font=f_en_s,
           fill=(118, 130, 148, 255))
    return base.convert("RGB")


def main():
    os.makedirs(STORE, exist_ok=True)
    mark, core = extract_mark()
    print("mark", mark.size, "core", core)

    icon = place(mark, core, (1024, 1024), 600, BG)
    icon.convert("RGB").save(os.path.join(ASSETS, "icon.png"))

    # Adaptive Icon: 안전영역 66% = 676px, 글로우 포함 폭이 넘지 않게 600
    place(mark, core, (1024, 1024), 560).save(
        os.path.join(ASSETS, "android-icon-foreground.png"))

    Image.new("RGB", (1024, 1024), BG).save(os.path.join(ASSETS, "android-icon-background.png"))

    place(monochrome(mark), core, (1024, 1024), 620).save(
        os.path.join(ASSETS, "android-icon-monochrome.png"))

    place(mark, core, (1024, 1024), 400, BG).convert("RGB").save(
        os.path.join(ASSETS, "splash-icon.png"))

    place(mark, core, (64, 64), 40, BG).convert("RGB").save(os.path.join(ASSETS, "favicon.png"))

    icon.convert("RGB").resize((512, 512), Image.LANCZOS).save(
        os.path.join(STORE, "icon_512.png"))
    feature_graphic(mark, core).save(os.path.join(STORE, "feature_graphic_1024x500.png"))

    for p in ["icon.png", "android-icon-foreground.png", "android-icon-monochrome.png",
              "splash-icon.png", "favicon.png", "store/icon_512.png",
              "store/feature_graphic_1024x500.png"]:
        im = Image.open(os.path.join(ASSETS, p))
        print(p, im.size, im.mode)


if __name__ == "__main__":
    main()
