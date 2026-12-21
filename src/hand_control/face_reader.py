"""Leitura de rosto via MediaPipe Tasks (FaceLandmarker): nariz e piscadas."""

from dataclasses import dataclass

import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import vision
from mediapipe.tasks.python.core.base_options import BaseOptions

from . import config
from .landmarks import NOSE_TIP
from .model_files import ensure_model


@dataclass
class FaceReading:
    nose: tuple[float, float]  # ponta do nariz normalizada (0-1) no quadro espelhado
    blink_left: float  # olho esquerdo do usuário: 0 = aberto, 1 = fechado
    blink_right: float  # olho direito do usuário
    brow_raise: float  # sobrancelhas levantadas: 0 = relaxadas, 1 = máximo
    jaw_open: float  # boca aberta: 0 = fechada, 1 = máximo


class FaceReader:
    def __init__(self):
        options = vision.FaceLandmarkerOptions(
            base_options=BaseOptions(
                model_asset_path=ensure_model(config.FACE_LANDMARKER_MODEL_PATH, config.FACE_LANDMARKER_MODEL_URL)
            ),
            num_faces=1,
            min_face_detection_confidence=config.MIN_FACE_DETECTION_CONFIDENCE,
            output_face_blendshapes=True,
        )
        self._landmarker = vision.FaceLandmarker.create_from_options(options)

    def read(self, mirrored_frame_bgr) -> "FaceReading | None":
        """Recebe o quadro já espelhado (como na tela)."""
        rgb = np.ascontiguousarray(mirrored_frame_bgr[:, :, ::-1])
        image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        result = self._landmarker.detect(image)
        if not result.face_landmarks:
            return None

        nose = result.face_landmarks[0][NOSE_TIP]
        scores = {b.category_name: b.score for b in result.face_blendshapes[0]}
        # No quadro espelhado o modelo vê o rosto invertido: o "Right" dele é o olho esquerdo do usuário.
        blink_left = scores["eyeBlinkRight"]
        blink_right = scores["eyeBlinkLeft"]
        if config.SWAP_EYES:
            blink_left, blink_right = blink_right, blink_left
        brow_raise = (scores["browInnerUp"] + scores["browOuterUpLeft"] + scores["browOuterUpRight"]) / 3
        return FaceReading(
            nose=(nose.x, nose.y),
            blink_left=blink_left,
            blink_right=blink_right,
            brow_raise=brow_raise,
            jaw_open=scores["jawOpen"],
        )

    def close(self):
        self._landmarker.close()
