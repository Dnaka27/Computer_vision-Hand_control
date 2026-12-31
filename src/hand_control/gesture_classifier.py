"""Classificação de gestos a partir dos 21 landmarks da mão (ver README)."""

import numpy as np

from .landmarks import (
    INDEX_FINGER_MCP,
    INDEX_FINGER_PIP,
    INDEX_FINGER_TIP,
    MIDDLE_FINGER_MCP,
    MIDDLE_FINGER_PIP,
    MIDDLE_FINGER_TIP,
    PINKY_PIP,
    PINKY_TIP,
    RING_FINGER_PIP,
    RING_FINGER_TIP,
    THUMB_TIP,
    WRIST,
)

_FINGER_JOINT_PAIRS = (
    (INDEX_FINGER_PIP, INDEX_FINGER_TIP),
    (MIDDLE_FINGER_PIP, MIDDLE_FINGER_TIP),
    (RING_FINGER_PIP, RING_FINGER_TIP),
    (PINKY_PIP, PINKY_TIP),
)


def _distance(landmarks_xy, a, b):
    return float(np.hypot(*(landmarks_xy[a] - landmarks_xy[b])))


def finger_states(landmarks_xy):
    """Retorna 4 booleanos (indicador, médio, anelar, mindinho) — True = esticado."""
    return tuple(
        _distance(landmarks_xy, WRIST, tip) > _distance(landmarks_xy, WRIST, joint)
        for joint, tip in _FINGER_JOINT_PAIRS
    )


def thumb_spread(landmarks_xy):
    """Abertura do polegar em relação ao tamanho da palma."""
    palm = _distance(landmarks_xy, WRIST, MIDDLE_FINGER_MCP) or 1.0
    return _distance(landmarks_xy, THUMB_TIP, INDEX_FINGER_MCP) / palm
