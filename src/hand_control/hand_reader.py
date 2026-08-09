"""Leitura de mãos via MediaPipe Tasks (HandLandmarker)."""

import urllib.request
from dataclasses import dataclass

import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import vision
from mediapipe.tasks.python.core.base_options import BaseOptions

from . import config


@dataclass
class HandReading:
    landmarks: np.ndarray  # (21, 3) em pixels da imagem (x, y, z relativo ao pulso)
    handedness: str
    confidence: float


def _ensure_model() -> str:
    path = config.HAND_LANDMARKER_MODEL_PATH
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(config.HAND_LANDMARKER_MODEL_URL, path)
    return str(path)


class HandReader:
    def __init__(self):
        options = vision.HandLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=_ensure_model()),
            num_hands=config.MAX_NUM_HANDS,
            min_hand_detection_confidence=config.MIN_DETECTION_CONFIDENCE,
        )
        self._landmarker = vision.HandLandmarker.create_from_options(options)

    def read(self, frame_bgr) -> "HandReading | None":
        rgb = np.ascontiguousarray(frame_bgr[:, :, ::-1])
        image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        result = self._landmarker.detect(image)
        if not result.hand_landmarks:
            return None

        height, width = frame_bgr.shape[:2]
        landmarks = np.array([(lm.x * width, lm.y * height, lm.z * width) for lm in result.hand_landmarks[0]])
        category = result.handedness[0][0]
        return HandReading(landmarks=landmarks, handedness=category.category_name, confidence=category.score)

    def close(self):
        self._landmarker.close()
