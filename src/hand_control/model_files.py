"""Download sob demanda dos modelos do MediaPipe."""

import os
import shutil
import urllib.request
from pathlib import Path

_TIMEOUT_SECONDS = 30  # sem dados por esse tempo, o download é abortado


def ensure_model(path: Path, url: str) -> str:
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        _download(path, url)
    return str(path)


def _download(path: Path, url: str):
    """Baixa para um arquivo .part e só o renomeia quando completo."""
    partial = path.with_name(path.name + ".part")
    try:
        with urllib.request.urlopen(url, timeout=_TIMEOUT_SECONDS) as response, partial.open("wb") as file:
            shutil.copyfileobj(response, file)
            expected = response.headers.get("Content-Length")
            # a conexão pode cair sem erro, deixando o arquivo incompleto
            if expected and file.tell() < int(expected):
                raise OSError("download incompleto")
        os.replace(partial, path)
    except BaseException as error:
        partial.unlink(missing_ok=True)
        if not isinstance(error, Exception):  # Ctrl+C
            raise
        raise RuntimeError(
            f"Não foi possível baixar o modelo {path.name}. Verifique a internet e rode de novo."
        ) from error
