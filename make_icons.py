#!/usr/bin/env python3
"""자동차 속도계 앱 아이콘 생성 (검정 바탕 + 코랄 7세그먼트 '75')."""
from PIL import Image, ImageDraw, ImageFilter
import math

CORAL = (255, 90, 78, 255)
GLOW = (255, 42, 23)
W, H, T, GAP = 62, 112, 14, 12
SS = 4  # 슈퍼샘플


def hex_h(x, y, w, t):
    h = t / 2
    return [(x + h, y), (x + w - h, y), (x + w, y + h), (x + w - h, y + t), (x + h, y + t), (x, y + h)]


def hex_v(x, y, t, ln):
    m = t / 2
    return [(x + m, y), (x + t, y + m), (x + t, y + ln - m), (x + m, y + ln), (x, y + ln - m), (x, y + m)]


SEG = {
    'a': hex_h(0, 0, W, T),
    'b': hex_v(W - T, T / 2, T, H / 2 - T / 2 - 3),
    'c': hex_v(W - T, H / 2 + 3, T, H / 2 - T / 2 - 3),
    'd': hex_h(0, H - T, W, T),
    'e': hex_v(0, H / 2 + 3, T, H / 2 - T / 2 - 3),
    'f': hex_v(0, T / 2, T, H / 2 - T / 2 - 3),
    'g': hex_h(0, (H - T) / 2, W, T),
}
DIGITS = {'7': 'abc', '5': 'afgcd', '0': 'abcdef', '8': 'abcdefg'}

SKEW = math.tan(math.radians(8))


def draw_icon(size, maskable=False, text='75', ghost=False):
    S = size * SS
    img = Image.new('RGBA', (S, S), (0, 0, 0, 255))
    layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    lit = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    dl = ImageDraw.Draw(lit)

    # 배치 계산
    n = len(text)
    gw, gh = n * W + (n - 1) * GAP, H
    pad = 0.24 if maskable else 0.16        # maskable 은 안전영역 안에
    avail = S * (1 - 2 * pad)
    scale = min(avail / (gw + H * SKEW), avail / gh)
    ox = (S - (gw + H * SKEW) * scale) / 2
    oy = (S - gh * scale) / 2

    def tx(p, dx):
        x, y = p
        return (ox + (dx + x + (H - y) * SKEW) * scale, oy + y * scale)

    for i, ch in enumerate(text):
        dx = i * (W + GAP)
        on = DIGITS.get(ch, '')
        for k, pts in SEG.items():
            poly = [tx(p, dx) for p in pts]
            if k in on:
                d.polygon(poly, fill=CORAL)
                dl.polygon(poly, fill=CORAL)
            elif ghost:
                d.polygon(poly, fill=(38, 10, 8, 255))

    # 네온 글로우
    glow = lit.filter(ImageFilter.GaussianBlur(radius=S * 0.022))
    glow2 = lit.filter(ImageFilter.GaussianBlur(radius=S * 0.006))
    out = img
    for g, a in ((glow, 0.85), (glow2, 0.7)):
        tint = Image.new('RGBA', (S, S), GLOW + (0,))
        tint.putalpha(g.getchannel('A').point(lambda v: int(v * a)))
        out = Image.alpha_composite(out, tint)
    out = Image.alpha_composite(out, layer)

    return out.resize((size, size), Image.LANCZOS).convert('RGB')


if __name__ == '__main__':
    draw_icon(512).save('icon-512.png')
    draw_icon(192).save('icon-192.png')
    draw_icon(512, maskable=True).save('icon-maskable-512.png')
    draw_icon(180).save('apple-touch-icon.png')
    print('icons written')
