from functools import lru_cache
from hashlib import file_digest
from pathlib import Path, PurePosixPath


@lru_cache(maxsize=1024)
def _cached_audio_sha256(path: Path, _file_identity: tuple[int, ...]) -> str:
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def audio_sha256(path: Path) -> str:
    stat = path.stat()
    # 파일이 바뀌면 다시 확인하고, 같은 파일의 Range 요청은 해시를 재사용합니다.
    identity = (stat.st_dev, stat.st_ino, stat.st_size, stat.st_mtime_ns, stat.st_ctime_ns)
    return _cached_audio_sha256(path, identity)


def resolve_audio_path(root: Path, filename: str, expected_sha256: str | None = None) -> Path | None:
    relative = PurePosixPath(filename)
    # DB 안에도 서버별 절대 경로 대신 MP3 상대 경로만 허용합니다.
    if (relative.is_absolute() or ".." in relative.parts or relative.suffix.lower() != ".mp3"
            or any(char in filename for char in ("\\", ":", "\x00"))):
        return None
    try:
        path = (root / relative).resolve(strict=True)
        if (
            path.is_relative_to(root) and path.suffix.lower() == ".mp3" and path.is_file()
            and (expected_sha256 is None or audio_sha256(path) == expected_sha256)
        ):
            return path
    except (OSError, RuntimeError, ValueError):
        # 삭제된 파일, 접근 불가 경로, 잘못된 링크는 목록에서 제외합니다.
        return None
    return None
