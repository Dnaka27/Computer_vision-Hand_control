"""Download e cache local dos modelos ONNX (detector de palma + landmarks da mão)."""

import urllib.request
from pathlib import Path

from . import config


def _ensure_downloaded(path: Path, url: str) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        return path

    print(f"Modelo não encontrado em {path}. Baixando de {url} ...")
    try:
        urllib.request.urlretrieve(url, path)
    except Exception as exc:
        raise IOError(
            f"Falha ao baixar o modelo ({url}). Verifique sua conexão com a "
            f"internet ou baixe manualmente para {path}."
        ) from exc
    print("Download concluído.")
    return path


def ensure_palm_detector_model() -> Path:
    return _ensure_downloaded(config.PALM_DETECTOR_MODEL_PATH, config.PALM_DETECTOR_MODEL_URL)


def ensure_hand_landmarker_model() -> Path:
    return _ensure_downloaded(config.HAND_LANDMARKER_MODEL_PATH, config.HAND_LANDMARKER_MODEL_URL)
