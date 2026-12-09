# 미니홈피 그림 PNG → WebP 변환: 화면은 WebP를 불러 내려받는 양을 줄이고, PNG는 원본으로 그대로 둠
# (DB의 아이템 image_path가 PNG 경로를 가리키고, 그림 스크립트도 PNG를 만들기 때문).
# minihome-sheets.py / minihome-recolor.py / minihome-room-fit.py 로 PNG를 새로 만든 뒤에 이것도 실행:
#   pip install Pillow
#   python scripts/minihome-webp.py           # PNG보다 오래된(또는 없는) WebP만 다시 만듦
#   python scripts/minihome-webp.py --all     # 전부 다시 만듦
# 48px 픽셀 그림(items, item-masks)은 점이 뭉개지지 않게 무손실, 큰 그림(items-v2~v4, rooms)은 품질 90
# (투명도는 손실 없이 유지).
import sys
from pathlib import Path

from PIL import Image

ASSETS = Path(__file__).resolve().parent.parent / "public" / "minihome" / "assets"
LOSSLESS = {"items", "item-masks"}
FOLDERS = ["items", "item-masks", "items-v2", "items-v3", "items-v4", "rooms"]


def convert(png: Path, lossless: bool) -> None:
    with Image.open(png) as im:
        im.load()
        options = dict(lossless=True) if lossless else dict(quality=90, alpha_quality=100)
        im.save(png.with_suffix(".webp"), "WEBP", method=6, **options)


def main() -> None:
    everything = "--all" in sys.argv
    made = 0
    for folder in FOLDERS:
        for png in sorted((ASSETS / folder).glob("*.png")):
            webp = png.with_suffix(".webp")
            if everything or not webp.exists() or webp.stat().st_mtime < png.stat().st_mtime:
                convert(png, folder in LOSSLESS)
                made += 1
    print(f"WebP {made}장 만듦")


if __name__ == "__main__":
    main()
