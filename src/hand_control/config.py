"""Constantes de configuração do Hand Control."""

from pathlib import Path

# --- Captura de vídeo ---
CAMERA_INDEX = 0
CAMERA_WARMUP_SECONDS = 2

# --- Detecção de mão (MediaPipe Tasks — HandLandmarker) ---
HAND_LANDMARKER_MODEL_PATH = Path(__file__).resolve().parent.parent.parent / "models" / "hand_landmarker.task"
HAND_LANDMARKER_MODEL_URL = (
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
)
MAX_NUM_HANDS = 1
MIN_DETECTION_CONFIDENCE = 0.7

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
