import json
import os
import re
import subprocess
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

THUMB_W = 480
TINY_W = 240   # the strip under a car's main photo, and the preview while a big photo loads
OG_W, OG_H = 1200, 630

FORCE = os.environ.get("FORCE") == "1"

def stale(src, dst):
    return FORCE or not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src)

def open_rgb(path):
    im = Image.open(path)
    im.load()
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGB", im.size, (255, 255, 255))
        bg.paste(im, mask=im.split()[-1])
        return bg
    return im.convert("RGB")

def make_thumb(src, dst, width=THUMB_W, quality=72):
    im = open_rgb(src)
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    im.save(dst, "WEBP", quality=quality, method=6)

def without_hidden_data(b):
    """A WebP file without its hidden data (place, date, camera, editing history). The picture itself is not touched."""
    if b[:4] != b"RIFF" or b[8:12] != b"WEBP":
        return b
    out, i = b"", 12
    while i + 8 <= len(b):
        kind, size = b[i:i + 4], int.from_bytes(b[i + 4:i + 8], "little")
        part = b[i:i + 8 + size + (size & 1)]
        if kind == b"VP8X":
            part = part[:8] + bytes([part[8] & ~0x0C]) + part[9:]   # the marks that say "has EXIF" and "has XMP"
        if kind not in (b"EXIF", b"XMP "):
            out += part
        i += 8 + size + (size & 1)
    return b"RIFF" + (len(out) + 4).to_bytes(4, "little") + b"WEBP" + out

def fit_on_white(im, w, h, margin=40):
    canvas = Image.new("RGB", (w, h), (255, 255, 255))
    box_w, box_h = w - 2 * margin, h - 2 * margin
    scale = min(box_w / im.width, box_h / im.height)
    im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
    canvas.paste(im, ((w - im.width) // 2, (h - im.height) // 2))
    return canvas

def lead_image(r):
    imgs = r.get("images") or []
    t = r.get("thumb")
    if isinstance(t, int) or (isinstance(t, str) and t.isdigit()):
        return imgs[int(t)] if int(t) < len(imgs) else (imgs[0] if imgs else None)
    if isinstance(t, str) and t:
        return t
    return imgs[0] if imgs else None

def main():
    made_t = made_o = cleaned = 0
    for dirpath, _, files in os.walk("img/releases"):
        for f in files:
            if not re.search(r"\.(webp|jpe?g|png)$", f, re.I):
                continue
            src = os.path.join(dirpath, f)
            with open(src, "rb") as fh:
                was = fh.read()
            now = without_hidden_data(was)
            if now != was:
                with open(src, "wb") as fh:
                    fh.write(now)
                subprocess.run(["git", "add", src], check=False)
                cleaned += 1
            dst = os.path.join("img/thumbs", os.path.relpath(src, "img/releases"))
            dst = os.path.splitext(dst)[0] + ".webp"
            if stale(src, dst):
                make_thumb(src, dst)
                made_t += 1
            tiny = dst.replace("thumbs", "tiny", 1)
            if "notes" not in dirpath and stale(src, tiny):
                make_thumb(src, tiny, TINY_W, 70)

    with open("data/releases.json", encoding="utf-8") as fh:
        data = json.load(fh)
    os.makedirs("img/og", exist_ok=True)
    for r in data.get("releases", []):
        rid = r.get("id") or r.get("sku")
        src = lead_image(r)
        if not rid or not src or src.startswith("http") or not os.path.exists(src):
            continue
        dst = os.path.join("img/og", re.sub(r"[^A-Za-z0-9_.-]", "_", rid) + ".jpg")
        if stale(src, dst) or stale("data/releases.json", dst):
            fit_on_white(open_rgb(src), OG_W, OG_H).save(dst, "JPEG", quality=84, optimize=True, progressive=True)
            made_o += 1

    # The preview of the home page and "All releases": the GTMAX logo. Narrower than OG_H, so apps that cut a square from the middle keep all of it
    if stale("img/gtmax_logo.png", "img/og/logo.jpg"):
        logo = Image.open("img/gtmax_logo.png").convert("RGBA")
        logo = logo.resize((580, round(logo.height * 580 / logo.width)), Image.LANCZOS)
        site = Image.new("RGB", (OG_W, OG_H), (0, 0, 0))
        site.paste(logo, ((OG_W - logo.width) // 2, (OG_H - logo.height) // 2), logo)
        site.save("img/og/logo.jpg", "JPEG", quality=92, subsampling=0, optimize=True, progressive=True)

    print(f"thumbnails made: {made_t}, previews made: {made_o}" + (f", hidden data removed from {cleaned} photos" if cleaned else ""))

if __name__ == "__main__":
    sys.exit(main())
