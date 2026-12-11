# 앱 아이콘(파비콘·홈 화면 바로가기) 만들기: 음악 행성(images/login-orb.webp, 98×77칸)을
# 로그인 하늘과 같은 파스텔 띠 배경(128×128칸) 가운데에 원래 칸 크기 그대로 얹음.
#   pip install Pillow
#   python scripts/app-icon.py
# 512는 4배 정수배라 칸이 고르고, 192·180·32는 512를 면적 평균으로 줄임(작은 크기는 정수배가 불가능).
# 행성이 128칸 판에서 지름 80% 원(안드로이드 마스커블 안전 영역) 밖으로 나가는 칸은 왼쪽 위 반짝이 끝 몇 칸뿐.
import base64
import io
from pathlib import Path

from PIL import Image

PUBLIC = Path(__file__).resolve().parent.parent / "public"
N = 128
SKY = ["#c79dfd", "#daadfd", "#f7c4f2", "#fcd6e6", "#fef3e2"]  # .sky 배경과 같은 색


def rgb(h: str) -> tuple:
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def master() -> Image.Image:
    cols = [rgb(h) for h in SKY]
    bg = Image.new("RGBA", (N, N))
    px = bg.load()
    band = N / len(cols)
    for y in range(N):
        b = min(int(y / band), len(cols) - 1)
        for x in range(N):
            c = cols[b]
            # 띠 경계 4줄은 체크무늬로 다음 색과 섞음(.sky의 디더링과 같은 느낌)
            if b + 1 < len(cols) and y - b * band >= band - 4 and (x + y) % 2 == 0:
                c = cols[b + 1]
            px[x, y] = c + (255,)
    cloud = Image.open(PUBLIC / "images" / "deco-cloud.webp").convert("RGBA")  # 64×32칸
    bg.alpha_composite(cloud, (-cloud.width // 3, N - cloud.height + 8))
    bg.alpha_composite(cloud.transpose(Image.FLIP_LEFT_RIGHT), (N - cloud.width * 2 // 3, N - cloud.height + 4))
    orb = Image.open(PUBLIC / "images" / "login-orb.webp").convert("RGBA")
    bg.alpha_composite(orb, ((N - orb.width) // 2, (N - orb.height) // 2))
    return bg.convert("RGB")


def main() -> None:
    art = master()
    big = art.resize((512, 512), Image.NEAREST)
    big.save(PUBLIC / "icon-512.png", optimize=True)
    for name, size in (("icon-192.png", 192), ("apple-touch-icon.png", 180), ("favicon-32.png", 32)):
        big.resize((size, size), Image.BOX).save(PUBLIC / name, optimize=True)
    buf = io.BytesIO()
    art.save(buf, "PNG", optimize=True)
    data = base64.b64encode(buf.getvalue()).decode()
    (PUBLIC / "icon.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">'
        f'<image width="128" height="128" style="image-rendering:pixelated" href="data:image/png;base64,{data}"/></svg>\n',
        encoding="utf-8",
    )
    print("앱 아이콘 5개를 새로 만듦:", PUBLIC)


if __name__ == "__main__":
    main()
