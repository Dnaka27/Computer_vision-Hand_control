"""Leitura de mãos: detector de palma + regressor de landmarks, via cv2.dnn/ONNX.

Substitui o pacote `mediapipe` por dois modelos ONNX pequenos (convertidos pelo
OpenCV Zoo a partir dos modelos da MediaPipe) executados diretamente pelo
`cv2.dnn` já presente no OpenCV — sem trazer matplotlib, sounddevice, protobuf,
flatbuffers ou absl-py como dependências transitivas.
"""

from dataclasses import dataclass

import numpy as np

from . import config, model_loader
from .hand_landmarker import HandLandmarker
from .palm_detector import PalmDetector


@dataclass
class HandReading:
    """Leitura de uma mão em um único quadro."""

    landmarks: np.ndarray  # (21, 3) em pixels da imagem (x, y, z relativo ao pulso)
    handedness: str
    confidence: float


class HandReader:
    """Orquestra o detector de palma e o regressor de landmarks por quadro."""

    def __init__(self):
        palm_model_path = model_loader.ensure_palm_detector_model()
        hand_model_path = model_loader.ensure_hand_landmarker_model()

        self._palm_detector = PalmDetector(
            palm_model_path,
            nms_threshold=config.PALM_DETECTOR_NMS_THRESHOLD,
            score_threshold=config.PALM_DETECTOR_SCORE_THRESHOLD,
        )
        self._hand_landmarker = HandLandmarker(
            hand_model_path,
            conf_threshold=config.HAND_LANDMARKER_CONF_THRESHOLD,
        )

    def read(self, frame_bgr) -> "HandReading | None":
        """Processa um quadro BGR e retorna a leitura da mão mais confiante, ou None."""
        palms = self._palm_detector.infer(frame_bgr)
        if len(palms) == 0:
            return None

        result = self._hand_landmarker.infer(frame_bgr, palms[0])
        if result is None:
            return None

        landmarks = result[4:67].reshape(21, 3)
        handedness = "Right" if result[130] > 0.5 else "Left"
        confidence = float(result[131])

        return HandReading(landmarks=landmarks, handedness=handedness, confidence=confidence)

    def close(self):
        """Sem recursos externos a liberar; mantido por simetria com outros componentes."""
