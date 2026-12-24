// Mesmos valores de src/hand_control/config.py; ajuste os dois juntos.

const MODELS = 'https://storage.googleapis.com/mediapipe-models'
export const HAND_MODEL_URL = `${MODELS}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
export const FACE_MODEL_URL = `${MODELS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`
export const MIN_HAND_DETECTION_CONFIDENCE = 0.7
export const MIN_FACE_DETECTION_CONFIDENCE = 0.5

export const CURSOR_SMOOTHING_ALPHA = 0.4
export const DRAG_HOLD_SECONDS = 0.35
export const DRAG_RELEASE_SECONDS = 0.2
export const COPY_PASTE_HOLD_SECONDS = 0.4

export const FACE_WINDOW_WIDTH = 0.28
export const FACE_WINDOW_HEIGHT = 0.2
export const FACE_FILTER_MIN_CUTOFF = 1.2
export const FACE_FILTER_BETA = 12

export const EYE_CLOSED_RATIO = 0.4
export const EYE_OPEN_RATIO = 0.25
export const EYE_DEFAULT_SHUT = 0.75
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

export const GESTURE_ACTIVE_THRESHOLD = 0.5
export const GESTURE_RELEASE_THRESHOLD = 0.3
export const GESTURE_HOLD_SECONDS = 0.5
