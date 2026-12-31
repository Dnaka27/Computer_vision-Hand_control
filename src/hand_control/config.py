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

# Parte central do quadro que cobre a tela inteira, para alcançar as bordas sem a mão sair da imagem.
HAND_AREA_LEFT = 0.18
HAND_AREA_RIGHT = 0.82
HAND_AREA_TOP = 0.12
HAND_AREA_BOTTOM = 0.68

# --- Clique / arrastar (polegar recolhido para o centro da mão) ---
# Polegar: distância da ponta à base do indicador, em frações da palma (pulso à base do dedo médio).
# Abre acima de OPEN e recolhe abaixo de CLOSED; o clique só vale depois de ver o polegar aberto por ARM segundos.
THUMB_OPEN_RATIO = 0.6
THUMB_CLOSED_RATIO = 0.45
THUMB_ARM_SECONDS = 0.15
# Recolhida mais curta que isso é falha de um quadro, não clique.
PINCH_MIN_SECONDS = 0.06
# Fechar o punho logo depois de o arraste começar cancela o arraste: era um punho feito devagar.
FIST_CANCEL_SECONDS = 0.6
# Recolhido e solto rápido = clique. Segurar recolhido além do tempo abaixo = drag.
DRAG_HOLD_SECONDS = 0.35

# Arrastando, o gesto precisa ficar solto por esse tempo para soltar o botão (ignora falhas de um quadro).
DRAG_RELEASE_SECONDS = 0.2

# --- Copiar / colar (mão fechada / mão aberta sustentadas) ---
# Dispara uma vez por gesto sustentado; só re-arma quando a mão sai da pose.
COPY_HOLD_SECONDS = 0.6
PASTE_HOLD_SECONDS = 1.0

# --- Detecção de rosto (MediaPipe Tasks — FaceLandmarker) ---
FACE_LANDMARKER_MODEL_PATH = Path(__file__).resolve().parent.parent.parent / "models" / "face_landmarker.task"
FACE_LANDMARKER_MODEL_URL = (
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"
)
MIN_FACE_DETECTION_CONFIDENCE = 0.5

# --- Cursor pelo nariz ---
# Janela (fração do quadro) em volta da posição neutra do nariz que cobre a tela inteira.
# Menor = cursor mais sensível; a cabeça precisa se mover menos.
FACE_WINDOW_WIDTH = 0.28
FACE_WINDOW_HEIGHT = 0.20
# Filtro One Euro: min_cutoff menor = mais firme parado; beta maior = menos atraso em movimento rápido.
FACE_FILTER_MIN_CUTOFF = 1.2
FACE_FILTER_BETA = 12.0
# Centro automático: o nariz precisa ficar parado (dentro do espalhamento) por SETTLE segundos;
# depois de MAX_WAIT usa a média mesmo com movimento. Ausência de LOST segundos pede um novo centro.
FACE_CENTER_SETTLE_SECONDS = 0.5
FACE_CENTER_SPREAD = 0.03
FACE_CENTER_MAX_WAIT_SECONDS = 2.5
FACE_CENTER_LOST_SECONDS = 2.0

# --- Cliques por piscada (um olho só) ---
# Pontuação de blendshape (0 = aberto, 1 = fechado). Olhos menores/puxados já leem acima de 0 abertos,
# então os limiares são relativos à linha de base de cada olho (pontuação com o olho aberto, aprendida sozinha):
# fecha acima de base + (fechado - base) * CLOSED_RATIO, reabre abaixo de base + (fechado - base) * OPEN_RATIO.
# "fechado" é a pontuação medida na calibração (tecla K). Muitos olhos fechados não chegam perto de 1.
EYE_CLOSED_RATIO = 0.4
EYE_OPEN_RATIO = 0.25
# Pontuação de olho fechado presumida sem calibração.
EYE_DEFAULT_SHUT = 0.75
# Dois olhos "fechados" por tanto tempo é a referência que ficou errada (olhar para baixo): ela é reaprendida.
EYE_STUCK_SECONDS = 3.0
# Menor diferença entre aberto e fechado para a calibração valer.
EYE_MIN_SPAN = 0.1
# Calibração: duração de cada fase (abertos, depois fechados) e tempo de reação descartado no início dela.
CALIBRATION_SECONDS = 3.0
CALIBRATION_SETTLE_SECONDS = 1.0
CALIBRATION_MIN_SAMPLES = 10
CALIBRATION_PATH = Path(__file__).resolve().parent.parent.parent / "models" / "eyes.json"
# Quanto a linha de base acompanha o olho aberto a cada quadro (0,01 ≈ 3 s a 30 FPS).
EYE_BASELINE_ADAPT = 0.01
# Teto da linha de base, para o fechamento continuar alcançável.
EYE_BASELINE_MAX = 0.6
# Piscada de um olho mais curta que isso é ignorada. Piscar espontâneo dura ~50-145 ms e fecha os dois olhos;
# estudos de gestos de pálpebra usam ~220 ms como limiar de fechamento voluntário. Um tempo por olho.
WINK_MIN_SECONDS_LEFT = 0.25
WINK_MIN_SECONDS_RIGHT = 0.35
# Com os dois olhos acima do limiar (o outro olho costuma apertar junto), ainda é piscadela se o fechamento
# relativo (0 = aberto na linha de base, 1 = fechado total) de um olho superar o do outro por esta margem.
WINK_ASYMMETRY = 0.25
# Olho esquerdo fechado além disso vira arrastar (botão segurado até abrir o olho).
WINK_DRAG_SECONDS = 1.1
# Inverte esquerdo/direito caso as piscadas saiam trocadas na sua câmera.
SWAP_EYES = False

# --- Copiar por expressão (sobrancelhas levantadas) ---
# Ativa acima de ACTIVE, solta abaixo de RELEASE (0 = relaxado, 1 = máximo). O cursor congela enquanto ativo.
GESTURE_ACTIVE_THRESHOLD = 0.5
GESTURE_RELEASE_THRESHOLD = 0.3
# Segurar a expressão por esse tempo dispara uma vez; só rearma ao relaxar o rosto.
GESTURE_HOLD_SECONDS = 0.5

# --- Liga/desliga o ditado por expressão (olho direito fechado + boca aberta) ---
# Boca: abre acima de OPEN, fecha abaixo de CLOSED. O olho direito usa os limiares de piscada acima.
JAW_OPEN_THRESHOLD = 0.4
JAW_CLOSED_THRESHOLD = 0.25
# Tempo segurando a combinação para alternar o ditado; o clique direito dessa piscada é cancelado.
VOICE_TOGGLE_HOLD_SECONDS = 1.0

# --- Voz para texto (faster-whisper, local/offline) ---
# Modelos: tiny, base, small, medium, large-v3. small = bom equilíbrio em CPU (~500 MB, baixado na 1ª execução).
WHISPER_MODEL = "small"
WHISPER_MODEL_DIR = Path(__file__).resolve().parent.parent.parent / "models" / "whisper"
WHISPER_COMPUTE_TYPE = "int8"
WHISPER_CPU_THREADS = 4  # deixa núcleos livres para o rastreamento do rosto
WHISPER_BEAM_SIZE = 1  # 5 = um pouco mais preciso, porém mais lento
WHISPER_LANGUAGE = "pt"
# Descarta trechos que o modelo acha que não são fala (evita "Obrigado." inventado em ruído).
WHISPER_MAX_NO_SPEECH_PROB = 0.6
WHISPER_MIN_AVG_LOGPROB = -1.0

VOICE_SAMPLE_RATE = 16000
VOICE_BLOCK_SECONDS = 0.1
# Detecção de fala por energia: fala = volume acima de max(MIN_RMS, ruído de fundo * NOISE_FACTOR).
VOICE_MIN_RMS = 0.01
VOICE_NOISE_FACTOR = 3.0
VOICE_PREROLL_SECONDS = 0.3  # áudio guardado antes do início detectado, para não cortar a 1ª sílaba
VOICE_END_SILENCE_SECONDS = 0.6  # silêncio que encerra a frase e manda transcrever
VOICE_MIN_SPEECH_SECONDS = 0.3
VOICE_MAX_UTTERANCE_SECONDS = 15.0
# Com o ditado desligado só frases curtas são transcritas, para ouvir "iniciar ditado" sem gastar CPU.
VOICE_COMMAND_MAX_SECONDS = 2.5
# Comandos falados sozinhos (frase inteira, ignorando pontuação e maiúsculas). O ditado começa desligado.
VOICE_START_COMMANDS = {"iniciar ditado", "começar ditado", "ativar ditado", "ligar ditado"}
VOICE_STOP_COMMANDS = {"parar ditado", "desativar ditado", "desligar ditado"}
VOICE_SEND_COMMANDS = {"enviar", "mandar"}  # Enter
VOICE_UNDO_COMMANDS = {"apagar", "desfazer"}  # apaga a última frase digitada
