// Mesmos valores de src/hand_control/config.py; ajuste os dois juntos.

const MODELS = 'https://storage.googleapis.com/mediapipe-models'
export const HAND_MODEL_URL = `${MODELS}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
export const FACE_MODEL_URL = `${MODELS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`
export const MIN_HAND_DETECTION_CONFIDENCE = 0.7
export const MIN_FACE_DETECTION_CONFIDENCE = 0.5

export const CURSOR_SMOOTHING_ALPHA = 0.4
export const DRAG_HOLD_SECONDS = 0.35
export const DRAG_RELEASE_SECONDS = 0.2
export const COPY_HOLD_SECONDS = 0.6
export const PASTE_HOLD_SECONDS = 1.0
// Polegar: distância da ponta à base do indicador, em frações da palma (pulso à base do dedo médio).
export const THUMB_OPEN_RATIO = 0.6
export const THUMB_CLOSED_RATIO = 0.45
export const THUMB_ARM_SECONDS = 0.15
// Recolhida mais curta que isso é falha de um quadro, não clique.
export const PINCH_MIN_SECONDS = 0.06
// Fechar o punho logo depois de o arraste começar cancela o arraste: era um punho feito devagar.
export const FIST_CANCEL_SECONDS = 0.6
// Parte central do quadro que cobre a tela inteira, para alcançar as bordas sem a mão sair da imagem.
export const HAND_AREA_LEFT = 0.18
export const HAND_AREA_RIGHT = 0.82
export const HAND_AREA_TOP = 0.12
export const HAND_AREA_BOTTOM = 0.68

export const FACE_WINDOW_WIDTH = 0.28
export const FACE_WINDOW_HEIGHT = 0.2
export const FACE_FILTER_MIN_CUTOFF = 1.2
export const FACE_FILTER_BETA = 12
// Centro automático: o nariz precisa ficar parado (dentro do espalhamento) por SETTLE segundos;
// depois de MAX_WAIT usa a média mesmo com movimento. Ausência de LOST segundos pede um novo centro.
export const FACE_CENTER_SETTLE_SECONDS = 0.5
export const FACE_CENTER_SPREAD = 0.03
export const FACE_CENTER_MAX_WAIT_SECONDS = 2.5
export const FACE_CENTER_LOST_SECONDS = 2

export const EYE_CLOSED_RATIO = 0.4
export const EYE_OPEN_RATIO = 0.25
export const EYE_DEFAULT_SHUT = 0.75
// Dois olhos "fechados" por tanto tempo é a referência que ficou errada (olhar para baixo): ela é reaprendida.
export const EYE_STUCK_SECONDS = 3
export const EYE_MIN_SPAN = 0.1
export const CALIBRATION_SECONDS = 3
export const CALIBRATION_SETTLE_SECONDS = 1
export const CALIBRATION_MIN_SAMPLES = 10
export const EYE_BASELINE_ADAPT = 0.01
export const EYE_BASELINE_MAX = 0.6
export const WINK_MIN_SECONDS_LEFT = 0.25
export const WINK_MIN_SECONDS_RIGHT = 0.35
export const WINK_ASYMMETRY = 0.25
export const WINK_DRAG_SECONDS = 1.1

// Só na web: quanto o cursor anda para o mesmo movimento (1 = janela e área acima). Na mão, abaixo de
// 0,8 a área útil encostaria na borda do quadro e os cantos ficariam fora de alcance.
export const SENSITIVITY = { face: { min: 0.6, max: 2 }, hand: { min: 0.8, max: 2 } }

export const GESTURE_ACTIVE_THRESHOLD = 0.5
export const GESTURE_RELEASE_THRESHOLD = 0.3
export const GESTURE_HOLD_SECONDS = 0.5

// Só na web: olho direito fechado com a boca aberta cola (no desktop o mesmo gesto alterna o ditado).
export const JAW_OPEN_THRESHOLD = 0.4
export const JAW_CLOSED_THRESHOLD = 0.25
export const FACE_PASTE_HOLD_SECONDS = 0.6

// Só na web: clique por permanência, para quem não pisca um olho só.
export const DWELL_SECONDS = 1.2
export const DWELL_RADIUS = 0.035 // fração da área de teste
