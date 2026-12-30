"""Converte leituras do rosto em ações de mouse: nariz move, piscar um olho clica."""

import math
import time
import winsound

import pyautogui

from . import calibration, config
from .smoothing import OneEuroFilter

pyautogui.FAILSAFE = False
pyautogui.PAUSE = 0  # padrão de 0,1 s após cada chamada travava o loop em <10 FPS


class _HoldGesture:
    """Dispara uma vez quando a expressão é mantida; só rearma depois de relaxar."""

    def __init__(self, hold_seconds):
        self._hold_seconds = hold_seconds
        self._start = None
        self._armed = True

    def update(self, active, now):
        if not active:
            self._start = None
            self._armed = True
            return False
        if self._start is None:
            self._start = now
        if self._armed and now - self._start >= self._hold_seconds:
            self._armed = False
            return True
        return False


class _Eye:
    """Estado de um olho com limiares relativos à pontuação do próprio usuário de olho aberto."""

    def __init__(self):
        self.baseline = None
        self.closed = False
        self.shut = config.EYE_DEFAULT_SHUT  # pontuação do olho fechado
        self.level = 0.0  # fechamento relativo à linha de base: 0 = aberto, 1 = fechado total
        self.score = 0.0
        self._previous = None  # referência anterior a um reaprendizado

    def relearn(self):
        """A leitura atual passa a ser a de olho aberto, até o olho voltar à faixa de antes."""
        if self._previous is None:
            self._previous = self.baseline
        self.baseline = min(self.score, config.EYE_BASELINE_MAX, self.shut - config.EYE_MIN_SPAN)
        self.closed = False

    def calibrate(self, opened, shut):
        self._previous = None
        self.baseline = min(opened, config.EYE_BASELINE_MAX)
        self.shut = shut
        self.closed = False

    def update(self, score):
        self.score = score
        if self._previous is not None and score <= self._previous + config.EYE_MIN_SPAN:
            self.baseline, self._previous = self._previous, None
        if self.baseline is None:
            self.baseline = min(score, config.EYE_BASELINE_MAX)
        span = max(self.shut - self.baseline, config.EYE_MIN_SPAN)
        self.level = max(0.0, min(1.0, (score - self.baseline) / span))
        ratio = config.EYE_OPEN_RATIO if self.closed else config.EYE_CLOSED_RATIO
        self.closed = score > self.baseline + span * ratio
        if not self.closed:
            self.baseline += config.EYE_BASELINE_ADAPT * (score - self.baseline)
            self.baseline = min(self.baseline, config.EYE_BASELINE_MAX, self.shut - config.EYE_MIN_SPAN)
        return self.closed


class FaceController:
    """Nariz = cursor. Olho esq. = clique esq. (segurar = arrastar). Olho dir. = clique dir.

    Sobrancelhas levantadas = copiar. Olho dir. fechado + boca aberta (segurar) = liga/desliga ditado.
    """

    def __init__(self, on_voice_toggle=None):
        self._screen_width, self._screen_height = pyautogui.size()
        self._filter = OneEuroFilter(config.FACE_FILTER_MIN_CUTOFF, config.FACE_FILTER_BETA)
        self._center = (0.5, 0.5)
        self._last_nose = (0.5, 0.5)
        self._centered = False
        self._center_samples = []  # (nariz, instante)
        self._waiting_since = None
        self._lost_since = None
        self._shut_since = None
        self._cursor = (self._screen_width / 2, self._screen_height / 2)

        self.left_eye = _Eye()
        self.right_eye = _Eye()
        self._left_closed = False
        self._right_closed = False
        self._left_start = None
        self._right_start = None
        self._dragging = False
        self._release_start = None

        self._brow_active = False
        self._copy_gesture = _HoldGesture(config.GESTURE_HOLD_SECONDS)

        self._jaw_open = False
        self._right_cancelled = False  # piscada direita usada no gesto de voz: não clica
        self._on_voice_toggle = on_voice_toggle
        self._voice_gesture = _HoldGesture(config.VOICE_TOGGLE_HOLD_SECONDS)

        self._calibration = None
        self._calibration_phase = None
        self._apply_calibration(calibration.load())

        self.paused = False
        self.status = "IDLE"

    def recenter(self):
        """Define a posição atual do nariz como o centro da tela."""
        self._center = self._last_nose
        self._centered = True
        self._center_samples = []
        self._filter.reset()

    def toggle_pause(self):
        self.paused = not self.paused
        self._left_start = self._right_start = None  # uma piscada interrompida não clica ao voltar
        self._release_drag()
        winsound.Beep(500 if self.paused else 1000, 80)

    def start_calibration(self):
        """Mede os olhos abertos e fechados; um bipe marca a hora de fechar e dois a de abrir."""
        self._release_drag()
        self._left_start = self._right_start = None
        self._calibration = calibration.EyeCalibration(time.time())
        self._calibration_phase = "open"

    def update(self, reading):
        """Processa a leitura de um quadro (ou None, se nenhum rosto foi detectado)."""
        if self._calibration:
            self._calibrate(reading)
            return
        if reading is None:
            if self._dragging and not self._release_after_grace(time.time()):
                return
            self._left_start = self._right_start = None
            self._left_closed = self._right_closed = self.left_eye.closed = self.right_eye.closed = False
            self._brow_active = self._jaw_open = self._right_cancelled = False
            self._center_samples = []
            self._waiting_since = None
            now = time.time()
            self._shut_since = None
            if self._lost_since is None:
                self._lost_since = now
            if now - self._lost_since >= config.FACE_CENTER_LOST_SECONDS:
                self._centered = False
            self.status = "SEM ROSTO"
            return

        self._lost_since = None
        self._last_nose = reading.nose
        self._left_closed = self.left_eye.update(reading.blink_left)
        self._right_closed = self.right_eye.update(reading.blink_right)
        self._brow_active = self._update_gesture(self._brow_active, reading.brow_raise)
        if self._jaw_open:
            self._jaw_open = reading.jaw_open > config.JAW_CLOSED_THRESHOLD
        else:
            self._jaw_open = reading.jaw_open > config.JAW_OPEN_THRESHOLD

        now = time.time()
        asymmetry = self.left_eye.level - self.right_eye.level
        wink_left = self._left_closed and (not self._right_closed or asymmetry > config.WINK_ASYMMETRY)
        wink_right = self._right_closed and (not self._left_closed or -asymmetry > config.WINK_ASYMMETRY)
        both_closed = self._left_closed and self._right_closed and not (wink_left or wink_right)

        if both_closed and not self._dragging:
            if self._shut_since is None:
                self._shut_since = now
            elif now - self._shut_since >= config.EYE_STUCK_SECONDS:
                self.left_eye.relearn()
                self.right_eye.relearn()
                self._shut_since = None
        else:
            self._shut_since = None

        if self.paused:
            self.status = "DESATIVADO"
            return

        self.status = "OLHOS FECHADOS" if both_closed else "MOVENDO"

        expression_active = self._brow_active
        # O cursor congela enquanto uma piscada ou expressão se forma, para não deslocar o alvo.
        still = not (wink_left or wink_right or both_closed or expression_active)
        if not self._centered:
            if self._waiting_since is None:
                self._waiting_since = now
            # Passada a espera máxima, centraliza mesmo com os olhos lidos como fechados.
            if still or now - self._waiting_since >= config.FACE_CENTER_MAX_WAIT_SECONDS:
                self._find_center(reading.nose, now)
        if not self._centered:
            self.status = "CENTRALIZANDO"
        elif self._dragging or still:
            self._move_cursor(reading.nose)

        self._handle_left(wink_left, both_closed, now)
        self._handle_right(wink_right, both_closed, now)
        self._handle_expressions(wink_left or wink_right or both_closed or self._dragging, now)
        self._handle_voice_toggle(wink_right and self._jaw_open, now)

    def _apply_calibration(self, eyes):
        if eyes:
            for eye, values in zip((self.left_eye, self.right_eye), eyes):
                eye.calibrate(*values)

    def _calibrate(self, reading):
        scores = (reading.blink_left, reading.blink_right) if reading else None
        phase = self._calibration.update(scores, time.time())
        if phase != self._calibration_phase:
            self._calibration_phase = phase
            for _ in range(1 if phase == "closed" else 2):
                winsound.Beep(900, 150)
        if phase != "done":
            self.status = "CALIBRANDO: ABRA OS OLHOS" if phase == "open" else "CALIBRANDO: FECHE OS OLHOS"
            return
        eyes = self._calibration.result()
        self._calibration = None
        if eyes:
            self._apply_calibration(eyes)
            calibration.save(eyes)
        self.status = "OLHOS CALIBRADOS" if eyes else "CALIBRACAO FALHOU"
        # o status do HUD muda no quadro seguinte, então o resultado também vai para o terminal
        print(f"Olhos calibrados (aberto, fechado): {eyes}" if eyes else
              "Calibração falhou: ilumine o rosto, deixe a câmera na altura dos olhos e aperte K de novo.")

    def shutdown(self):
        self._release_drag()

    @staticmethod
    def _update_gesture(was_active, score):
        if was_active:
            return score > config.GESTURE_RELEASE_THRESHOLD
        return score > config.GESTURE_ACTIVE_THRESHOLD

    def _handle_expressions(self, blocked, now):
        if self._copy_gesture.update(self._brow_active and not blocked, now):
            pyautogui.hotkey("ctrl", "c")
            self.status = "COPIAR"
        elif self._brow_active and not blocked:
            self.status = "SOBRANCELHAS"

    def _handle_voice_toggle(self, active, now):
        if active:
            self._right_cancelled = True
            self.status = "GESTO DE VOZ"
        if self._voice_gesture.update(active, now):
            self.status = "DITADO ALTERNADO"
            if self._on_voice_toggle:
                self._on_voice_toggle()

    def _find_center(self, nose, now):
        """Centraliza no primeiro trecho estável; se a pessoa não parar, usa a média depois de um tempo."""
        samples = self._center_samples
        samples.append((nose, now))
        first = len(samples) - 1
        while first > 0 and math.dist(samples[first - 1][0], nose) <= config.FACE_CENTER_SPREAD:
            first -= 1
        recent = samples[first:]
        settled = now - recent[0][1] >= config.FACE_CENTER_SETTLE_SECONDS
        if not settled and now - self._waiting_since < config.FACE_CENTER_MAX_WAIT_SECONDS:
            return
        self._center = tuple(sum(point[axis] for point, _ in recent) / len(recent) for axis in (0, 1))
        self._centered = True
        self._center_samples = []
        self._waiting_since = None
        self._filter.reset()

    def _move_cursor(self, nose):
        dx = (nose[0] - self._center[0]) / (config.FACE_WINDOW_WIDTH / 2)
        dy = (nose[1] - self._center[1]) / (config.FACE_WINDOW_HEIGHT / 2)
        norm_x = (max(-1.0, min(1.0, dx)) + 1) / 2
        norm_y = (max(-1.0, min(1.0, dy)) + 1) / 2

        fx, fy = self._filter.update(norm_x, norm_y, time.time())
        self._cursor = (
            max(0, min(fx * self._screen_width, self._screen_width - 1)),
            max(0, min(fy * self._screen_height, self._screen_height - 1)),
        )
        pyautogui.moveTo(*self._cursor)

    def _handle_left(self, winking, both_closed, now):
        if self._dragging:
            # Arrastando, só a reabertura do olho esquerdo solta; o outro olho não interfere.
            if self._left_closed:
                self._release_start = None
            released = not self._left_closed and self._release_after_grace(now)
            self.status = "SOLTOU" if released else "ARRASTANDO"
            return
        if both_closed:
            self._left_start = None  # piscar natural (os dois olhos), não é clique
        if winking:
            if self._left_start is None:
                self._left_start = now
            if now - self._left_start > config.WINK_DRAG_SECONDS:
                pyautogui.mouseDown()
                self._dragging = True
                self._release_start = None
                self._left_start = None
                self.status = "ARRASTANDO"
            else:
                self.status = "OLHO ESQ"
            return

        if self._left_start is not None and not self._left_closed:
            if now - self._left_start >= config.WINK_MIN_SECONDS_LEFT:
                pyautogui.click()
                self.status = "CLIQUE"
        self._left_start = None

    def _handle_right(self, winking, both_closed, now):
        if both_closed:
            self._right_start = None
        if winking:
            if self._right_start is None:
                self._right_start = now
            self.status = "OLHO DIR"
            return

        if self._right_start is not None and not self._right_closed:
            if not self._right_cancelled and now - self._right_start >= config.WINK_MIN_SECONDS_RIGHT:
                pyautogui.click(button="right")
                self.status = "CLIQUE DIREITO"
        self._right_start = None
        self._right_cancelled = False

    def _release_after_grace(self, now):
        """Solta o arraste se o gesto continuar solto por DRAG_RELEASE_SECONDS."""
        if self._release_start is None:
            self._release_start = now
        if now - self._release_start < config.DRAG_RELEASE_SECONDS:
            return False
        self._release_drag()
        return True

    def _release_drag(self):
        if self._dragging:
            pyautogui.mouseUp()
            self._dragging = False
