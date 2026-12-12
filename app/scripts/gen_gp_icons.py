"""구루픽(GuruPick) 런처 아이콘 — 'GP.' 워드마크.

ApexQuant(apexvault)의 'AQ.' 아이콘에서 잰 값을 그대로 쓴다. 런처에서
AQ. · GP. 가 같은 크기·같은 무게로 보이게 하는 것이 목적이다.

  배경 #0B0E14 · 글자 #F5F7FA · 점 #22C55E
  Oxanium ExtraBold, 1024 캔버스 기준 430px  (→ 대문자 높이 297px)
  점 지름 65px, 글자 끝과 점 사이 65px
  점은 글자 기준선에 앉힌다 — VG.와 같은 규칙. (AQ.만 Q 꼬리 때문에 점이 조금 내려가 있다.)
  글자+점 덩어리 전체를 캔버스 정중앙에 놓는다.

출력
  assets/icon.png                        1024  둥근 사각 타일(#0B0E14) 위 마크
  assets/android-icon-foreground.png     1024  투명, 마크를 0.7배 해 안전영역(716px 박스) 안에
  assets/android-icon-background.png     1024  단색 #0B0E14
  assets/android-icon-monochrome.png     1024  같은 마크의 흰 실루엣(테마 아이콘용)
  assets/splash-icon.png                  512  마크만, 투명
  assets/favicon.png                       64
  assets/store/icon_512.png               512

사용: python3 scripts/gen_gp_icons.py
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")
STORE = os.path.join(ASSETS, "store")
FONT_PATH = os.path.join(ASSETS, "fonts", "Oxanium-ExtraBold.ttf")

LETTERS = "GP"
N = 1024                 # 기준 캔버스
SS = 4                   # 슈퍼샘플링 배율
FONT_SIZE = 430          # 1024 기준 (AQ.와 동일)
DOT_D = 65               # 점 지름 (AQ.와 동일)
DOT_GAP = 65             # 글자 잉크 끝 ↔ 점 왼쪽 (AQ.와 동일)

BG = (11, 14, 20)        # #0B0E14
WHITE = (245, 247, 250)  # #F5F7FA
GREEN = (34, 197, 94)    # #22C55E

# 둥근 사각 타일 — ApexQuant icon.png 실루엣에 맞춘 슈퍼에클립스(오차 1px 안팎)
TILE_R = 212.5
TILE_N = 1.84


def tile_mask(size, radius=TILE_R, n=TILE_N, ss=4):
    """둥근 사각 알파 마스크(슈퍼에클립스)."""
    h = size * ss
    yy, xx = np.mgrid[0:h, 0:h] / ss
    dx = np.minimum(xx, size - 1 - xx)
    dy = np.minimum(yy, size - 1 - yy)
    corner = (dx < radius) & (dy < radius)
    a = (radius - np.clip(dx[corner], 0, radius)) / radius
    b = (radius - np.clip(dy[corner], 0, radius)) / radius
    m = np.ones_like(xx)
    m[corner] = ((a ** n + b ** n) <= 1.0).astype(float)
    return Image.fromarray((m * 255).astype(np.uint8), "L").resize((size, size), Image.LANCZOS)


def mark_layer():
    """흰 'GP' + 초록 점, 투명 배경 1024. 글자+점 덩어리를 정중앙에 둔다."""
    big = N * SS
    font = ImageFont.truetype(FONT_PATH, FONT_SIZE * SS)

    probe = Image.new("L", (big, big), 0)
    ImageDraw.Draw(probe).text((0, 0), LETTERS, font=font, fill=255)
    l, t, r, b = probe.getbbox()
    ink_w, ink_h = r - l, b - t

    total_w = ink_w + DOT_GAP * SS + DOT_D * SS
    ink_left = (big - total_w) / 2
    ink_top = (big - ink_h) / 2

    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.text((ink_left - l, ink_top - t), LETTERS, font=font, fill=WHITE + (255,))

    baseline = ink_top + ink_h
    dot_left = ink_left + ink_w + DOT_GAP * SS
    d.ellipse([dot_left, baseline - DOT_D * SS, dot_left + DOT_D * SS, baseline],
              fill=GREEN + (255,))
    return img.resize((N, N), Image.LANCZOS)


def icon_tile(mark):
    tile = Image.new("RGBA", (N, N), BG + (255,))
    tile.putalpha(tile_mask(N))
    tile.alpha_composite(mark)
    return tile


def scaled_center(mark, box, canvas):
    """마크를 box 크기로 줄여 canvas 정중앙에 얹는다."""
    m = mark.resize((box, box), Image.LANCZOS)
    out = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    off = round((canvas - box) / 2)
    out.alpha_composite(m, (off, off))
    return out


def monochrome(mark):
    a = np.array(mark)
    out = np.zeros_like(a)
    out[..., :3] = 255
    out[..., 3] = a[..., 3]
    return Image.fromarray(out, "RGBA")


def main():
    if not os.path.exists(FONT_PATH):
        sys.exit(f"폰트가 없다: {FONT_PATH}")
    os.makedirs(STORE, exist_ok=True)

    mark = mark_layer()
    tile = icon_tile(mark)

    tile.save(os.path.join(ASSETS, "icon.png"))
    scaled_center(mark, round(N * 0.7), N).save(
        os.path.join(ASSETS, "android-icon-foreground.png"))
    Image.new("RGB", (N, N), BG).save(os.path.join(ASSETS, "android-icon-background.png"))
    scaled_center(monochrome(mark), round(N * 0.7), N).save(
        os.path.join(ASSETS, "android-icon-monochrome.png"))
    # 스플래시는 1024 아트를 0.534배(547px 박스)로 줄여 512 캔버스에 — ApexQuant와 같은 비율
    scaled_center(mark, round(N * 0.534), 512).save(
        os.path.join(ASSETS, "splash-icon.png"))
    tile.resize((64, 64), Image.LANCZOS).save(os.path.join(ASSETS, "favicon.png"))
    tile.resize((512, 512), Image.LANCZOS).save(os.path.join(STORE, "icon_512.png"))

    # 잰 값 확인용
    a = np.array(tile.convert("RGBA"))
    rgb = a[:, :, :3].astype(int)
    al = a[:, :, 3]
    white = (rgb.sum(axis=2) > 700) & (al > 128)
    green = (rgb[:, :, 1] - np.maximum(rgb[:, :, 0], rgb[:, :, 2]) > 40) & (al > 128)
    for name, m in (("글자", white), ("점", green)):
        ys, xs = np.where(m)
        print(f"{name}: x {xs.min()}~{xs.max()}  y {ys.min()}~{ys.max()}  "
              f"{xs.max() - xs.min() + 1}x{ys.max() - ys.min() + 1}px")
    for p in ("icon.png", "android-icon-foreground.png", "android-icon-background.png",
              "android-icon-monochrome.png", "splash-icon.png", "favicon.png",
              "store/icon_512.png"):
        im = Image.open(os.path.join(ASSETS, p))
        print(f"{p:34s} {im.size[0]}x{im.size[1]} {im.mode}")


if __name__ == "__main__":
    main()
