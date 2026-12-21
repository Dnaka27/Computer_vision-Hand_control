"""Download sob demanda dos modelos (MediaPipe e Vosk)."""

import shutil
import tempfile
import urllib.request
import zipfile
from pathlib import Path


def ensure_model(path: Path, url: str) -> str:
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(url, path)
    return str(path)


def ensure_model_dir(path: Path, url: str) -> str:
    """Baixa e extrai um modelo distribuído como .zip cuja pasta raiz tem o nome de `path`."""
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
            archive = Path(tmp) / "model.zip"
            urllib.request.urlretrieve(url, archive)
            with zipfile.ZipFile(archive) as zf:
                zf.extractall(tmp)
            shutil.move(str(Path(tmp) / path.name), path)
    return str(path)
