"""Classificação de gestos a partir dos 21 landmarks da mão (ver README)."""

import numpy as np

from .landmarks import (
    INDEX_FINGER_MCP,
    INDEX_FINGER_PIP,
    INDEX_FINGER_TIP,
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
    (INDEX_FINGER_MCP, THUMB_TIP),
    (INDEX_FINGER_PIP, INDEX_FINGER_TIP),
    (MIDDLE_FINGER_PIP, MIDDLE_FINGER_TIP),
    (RING_FINGER_PIP, RING_FINGER_TIP),
    (PINKY_PIP, PINKY_TIP),
)


def finger_states(landmarks_xy):
    """Retorna 5 booleanos (polegar, indicador, médio, anelar, mindinho) — True = esticado."""
    wrist = landmarks_xy[WRIST]
    states = []
    for proximal_idx, tip_idx in _FINGER_JOINT_PAIRS:
        proximal = landmarks_xy[proximal_idx]
        tip = landmarks_xy[tip_idx]
        tip_distance = np.hypot(tip[0] - wrist[0], tip[1] - wrist[1])
        proximal_distance = np.hypot(proximal[0] - wrist[0], proximal[1] - wrist[1])
        states.append(bool(tip_distance > proximal_distance))
    return tuple(states)


def is_thumb_closed(states):
    return not states[0]


def is_fist(states):
    """Todos os 5 dedos recolhidos (punho fechado)."""
    return not any(states)


def is_open_palm(states):
    """Todos os 5 dedos esticados."""
    return all(states)
