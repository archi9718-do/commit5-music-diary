"""Galmuri11을 앱에 필요한 글자만 남긴 woff2(MoodWave Pixel)로 줄인다. OFL 예약 이름 규정에 따라 이름을 바꾼다.
준비: pip install fonttools brotli, npm install (galmuri 패키지)
사용법(frontend 폴더에서): python scripts/subset-font.py node_modules/galmuri/dist .. src/fonts
화면 문구에 새 글자가 생기면 다시 실행한다."""
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

dist, root, out = map(Path, sys.argv[1:4])
out.mkdir(parents=True, exist_ok=True)

chars = set(chr(c) for c in range(0x20, 0x7F))
for lead in range(0xB0, 0xC9):  # KS X 1001 완성형 한글 2,350자
    for trail in range(0xA1, 0xFF):
        try: chars.add(bytes([lead, trail]).decode("euc-kr"))
        except UnicodeDecodeError: pass
chars |= set(chr(c) for c in range(0x3131, 0x3164))  # 한글 자모
chars |= set("·•‘’“”…–—▸▶◀←→↑↓★☆♥♡✓✔✦☀≈◒○●◎·、。「」『』〈〉《》※％℃")
for pattern in ("frontend/src/**/*.js*", "frontend/index.html", "backend/app/**/*.py"):
    for f in root.glob(pattern):
        chars |= set(f.read_text(encoding="utf-8"))
chars = {c for c in chars if c.isprintable() or c == " "}

text = "".join(sorted(chars))
for src_name, out_name, family_style in [("Galmuri11.woff2", "MoodWavePixel-Regular.woff2", "Regular"),
                                         ("Galmuri11-Bold.woff2", "MoodWavePixel-Bold.woff2", "Bold")]:
    font = TTFont(dist / src_name)
    opts = subset.Options(); opts.flavor = "woff2"; opts.layout_features = ["*"]; opts.name_IDs = ["*"]; opts.notdef_outline = True
    sub = subset.Subsetter(opts); sub.populate(text=text); sub.subset(font)
    # OFL 3항: 수정본은 예약 이름 "Galmuri"를 쓸 수 없으므로 사용자에게 보이는 이름을 바꿈 (저작권·라이선스 표기는 유지)
    names = {1: "MoodWave Pixel", 2: family_style, 4: f"MoodWave Pixel {family_style}",
             6: f"MoodWavePixel-{family_style}", 16: "MoodWave Pixel", 17: family_style,
             3: f"MoodWavePixel-{family_style}; subset of Galmuri11"}
    for rec in list(font["name"].names):
        if rec.nameID in names: rec.string = names[rec.nameID]
    font.save(out / out_name)
    left = len(font.getBestCmap())
    print(f"{out_name}: {left} glyph mappings, {(out / out_name).stat().st_size // 1024} KB (원본 {(dist / src_name).stat().st_size // 1024} KB)")

license_text = (dist / "LICENSE.txt").read_text(encoding="utf-8")
(out / "OFL.txt").write_text(
    "MoodWave Pixel is a subset of Galmuri11 (https://github.com/quiple/galmuri),\n"
    "renamed under section 3 of the SIL Open Font License because \"Galmuri\" is a Reserved Font Name.\n"
    "It keeps only the characters the app uses (KS X 1001 Hangul, ASCII and symbols found in the source).\n\n"
    + license_text, encoding="utf-8")
print("chars:", len(chars))
