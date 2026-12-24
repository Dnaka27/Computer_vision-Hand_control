"""Calibração dos olhos: mede a pontuação de piscada de cada olho aberto e fechado."""

import json
from statistics import median

from . import config


class EyeCalibration:
    """Primeiro olhos abertos, depois fechados. Cada amostra é (olho esquerdo, olho direito)."""

    def __init__(self, now):
        self._start = now
        self._samples = {"open": [], "closed": []}

    def update(self, scores, now):
        """Guarda a amostra (ou None) e devolve a fase: "open", "closed" ou "done"."""
        elapsed = now - self._start
        if elapsed >= 2 * config.CALIBRATION_SECONDS:
            return "done"
        phase = "open" if elapsed < config.CALIBRATION_SECONDS else "closed"
        if scores and elapsed % config.CALIBRATION_SECONDS >= config.CALIBRATION_SETTLE_SECONDS:
            self._samples[phase].append(scores)
        return phase

    def result(self):
        """[(aberto, fechado) do esquerdo, do direito], ou None se não deu para distinguir."""
        if min(len(s) for s in self._samples.values()) < config.CALIBRATION_MIN_SAMPLES:
            return None
        eyes = [tuple(median(s[eye] for s in self._samples[phase]) for phase in ("open", "closed")) for eye in (0, 1)]
        if any(shut - opened < config.EYE_MIN_SPAN for opened, shut in eyes):
            return None
        return eyes


def load():
    try:
        return json.loads(config.CALIBRATION_PATH.read_text())
    except (OSError, ValueError):
        return None


def save(eyes):
    config.CALIBRATION_PATH.parent.mkdir(exist_ok=True)
    config.CALIBRATION_PATH.write_text(json.dumps(eyes))
