"""Download sob demanda dos modelos do MediaPipe."""

import urllib.request
from pathlib import Path


def ensure_model(path: Path, url: str) -> str:
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(url, path)
    return str(path)
