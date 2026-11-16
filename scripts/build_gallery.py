#!/usr/bin/env python3
"""
Builds the homepage gallery from the photos in the /gallery folder.

Runs automatically on GitHub every time you push (see .github/workflows/deploy.yml).
For each photo in /gallery it:
  - fixes rotation, shrinks it for the web, saves it to images/gallery/
  - turns the file name into a description (e.g. "classic-mustang-bellevue.jpg"
    becomes "Classic mustang bellevue")
  - writes the gallery tiles into index.html between the GALLERY markers
Newest photos show first. Any number of photos works.

Usage:  python3 scripts/build_gallery.py          (build, keep originals)
        python3 scripts/build_gallery.py --ci     (build, then remove the large
                                                   originals from the published copy)
"""
import html
import os
import re
import shutil
import subprocess
import sys

from PIL import Image, ImageOps

try:
    from pillow_heif import register_heif_opener  # iPhone HEIC photos
    register_heif_opener()
except ImportError:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "gallery")
OUT = os.path.join(ROOT, "images", "gallery")
INDEX = os.path.join(ROOT, "index.html")
EXTS = (".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif")
MAX_W = 1400
START, END = "<!-- GALLERY:START -->", "<!-- GALLERY:END -->"


def added_time(path):
    """When the photo was first added to the repo (newest first). Falls back to 0."""
    try:
        out = subprocess.run(
            ["git", "log", "--diff-filter=A", "--follow", "--format=%ct", "--", path],
            cwd=ROOT, capture_output=True, text=True, check=True,
        ).stdout.split()
        return int(out[-1]) if out else 0
    except Exception:
        return 0


def describe(filename):
    stem = os.path.splitext(filename)[0]
    stem = re.sub(r"^\d+[-_ ]*", "", stem)          # drop leading "01-"
    words = re.sub(r"[-_]+", " ", stem).strip()
    if not words or re.match(r"^(img|dsc|pxl|image|photo)\s*\d*$", words, re.I):
        return "Andy's Towing Seattle flatbed tow"
    return words[0].upper() + words[1:]


def slug(filename):
    stem = os.path.splitext(filename)[0].lower()
    return re.sub(r"[^a-z0-9]+", "-", stem).strip("-") or "photo"


def main():
    ci = "--ci" in sys.argv
    if not os.path.isdir(SRC):
        print("No gallery folder; nothing to do.")
        return
    files = [f for f in os.listdir(SRC) if f.lower().endswith(EXTS) and not f.startswith(".")]
    files.sort(key=lambda f: (-added_time(os.path.join("gallery", f)), f))

    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)

    tiles = []
    for i, f in enumerate(files):
        try:
            im = ImageOps.exif_transpose(Image.open(os.path.join(SRC, f))).convert("RGB")
        except Exception as e:
            print(f"Skipping {f}: {e}")
            continue
        if im.width > MAX_W:
            im = im.resize((MAX_W, round(im.height * MAX_W / im.width)), Image.LANCZOS)
        name = f"{slug(f)}.jpg"
        im.save(os.path.join(OUT, name), quality=80, optimize=True, progressive=True)
        ratio = im.height / im.width
        cls = "g-item"
        if i == 0 and ratio < 1:
            cls += " g-wide"            # newest landscape photo gets the big spot
        elif ratio > 1.15:
            cls += " g-tall"            # portrait photos
        elif ratio < 0.6:
            cls += " g-wide"            # very wide panoramas
        alt = html.escape(describe(f), quote=True)
        src = f"images/gallery/{name}"
        tiles.append(
            f'<button class="{cls}" data-src="{src}" aria-label="Open photo: {alt}">'
            f'<img src="{src}" alt="{alt}" loading="lazy" width="{im.width}" height="{im.height}"></button>'
        )
        print(f"  {f} -> {src}")

    page = open(INDEX, encoding="utf-8").read()
    if START not in page or END not in page:
        sys.exit("GALLERY markers not found in index.html")
    block = START + "\n        " + "\n        ".join(tiles) + "\n        " + END
    page = page[: page.index(START)] + block + page[page.index(END) + len(END):]
    open(INDEX, "w", encoding="utf-8").write(page)
    print(f"Gallery built with {len(tiles)} photos.")

    if ci:
        shutil.rmtree(SRC)  # originals stay in the repo; only the web copies get published


if __name__ == "__main__":
    main()
