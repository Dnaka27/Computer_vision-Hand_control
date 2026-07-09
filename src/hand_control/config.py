"""Constantes de configuração do Hand Control."""

from pathlib import Path

# --- Captura de vídeo ---
CAMERA_INDEX = 0
CAMERA_WARMUP_SECONDS = 2

# --- Modelos ONNX (detector de palma + landmarks da mão), via cv2.dnn ---
# Convertidos pelo OpenCV Zoo a partir dos modelos BlazePalm/Handpose da MediaPipe.
# https://github.com/opencv/opencv_zoo/tree/main/models/palm_detection_mediapipe
# https://github.com/opencv/opencv_zoo/tree/main/models/handpose_estimation_mediapipe
MODEL_DIR = Path(__file__).resolve().parent.parent.parent / "models"

PALM_DETECTOR_MODEL_PATH = MODEL_DIR / "palm_detection_mediapipe_2023feb.onnx"
PALM_DETECTOR_MODEL_URL = (
    "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/"
    "palm_detection_mediapipe/palm_detection_mediapipe_2023feb.onnx"
)

HAND_LANDMARKER_MODEL_PATH = MODEL_DIR / "handpose_estimation_mediapipe_2023feb.onnx"
HAND_LANDMARKER_MODEL_URL = (
    "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/"
    "handpose_estimation_mediapipe/handpose_estimation_mediapipe_2023feb.onnx"
)

PALM_DETECTOR_SCORE_THRESHOLD = 0.6
PALM_DETECTOR_NMS_THRESHOLD = 0.3
HAND_LANDMARKER_CONF_THRESHOLD = 0.8

# --- Cursor ---
# Fator de suavização exponencial (EMA) da posição do cursor: 0 = travado, 1 = sem suavização.
CURSOR_SMOOTHING_ALPHA = 0.4

# --- Clique / arrastar (polegar recolhido para o centro da mão) ---
# Recolhido e solto rápido = clique. Segurar recolhido além do tempo abaixo = drag.
DRAG_HOLD_SECONDS = 0.35

# --- Copiar / colar (mão fechada / mão aberta sustentadas) ---
# Dispara uma vez por gesto sustentado; só re-arma quando a mão volta a um
# estado neutro (nem punho fechado, nem palma totalmente aberta).
COPY_PASTE_HOLD_SECONDS = 0.4
