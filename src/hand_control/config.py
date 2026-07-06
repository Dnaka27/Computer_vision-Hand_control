"""Constantes de configuração do Hand Control."""

# Captura de vídeo
CAMERA_INDEX = 1
CAMERA_WARMUP_SECONDS = 3

# MediaPipe Hands
MAX_NUM_HANDS = 1
MIN_DETECTION_CONFIDENCE = 0.7

# Gestos de clique
# 💡 IMPORTANTE: Tente ajustar este valor com base na distância exibida na tela
CLICK_THRESHOLD_DISTANCE = 50
HOLD_TIME_THRESHOLD = 1  # Tempo em segundos para considerar um hold
