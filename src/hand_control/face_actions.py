"""Converte leituras do rosto em ações de mouse: nariz move, piscar um olho clica."""

import time

import pyautogui

from . import config
from .smoothing import OneEuroFilter

pyautogui.FAILSAFE = False


class FaceController:
    """Nariz = cursor. Olho esquerdo = clique esquerdo (segurar = arrastar). Olho direito = clique direito."""

    def __init__(self):
        self._screen_width, self._screen_height = pyautogui.size()
        self._filter = OneEuroFilter(config.FACE_FILTER_MIN_CUTOFF, config.FACE_FILTER_BETA)
        self._center = (0.5, 0.5)
        self._last_nose = (0.5, 0.5)
        self._cursor = (self._screen_width / 2, self._screen_height / 2)

        self._left_closed = False
        self._right_closed = False
        self._left_start = None
        self._right_start = None
        self._dragging = False

        self.paused = False
        self.status = "IDLE"

    def recenter(self):
        """Define a posição atual do nariz como o centro da tela."""
        self._center = self._last_nose
        self._filter.reset()

    def toggle_pause(self):
        self.paused = not self.paused
        self._release_drag()

    def update(self, reading):
        """Processa a leitura de um quadro (ou None, se nenhum rosto foi detectado)."""
        if reading is None:
            self._release_drag()
            self._left_start = self._right_start = None
            self._left_closed = self._right_closed = False
            self.status = "SEM ROSTO"
            return

        self._last_nose = reading.nose
        self._left_closed = self._update_eye(self._left_closed, reading.blink_left)
        self._right_closed = self._update_eye(self._right_closed, reading.blink_right)

        if self.paused:
            self.status = "PAUSADO"
            return

        wink_left = self._left_closed and not self._right_closed
        wink_right = self._right_closed and not self._left_closed
        both_closed = self._left_closed and self._right_closed
        self.status = "OLHOS FECHADOS" if both_closed else "MOVENDO"

        # O cursor congela enquanto uma piscada se forma, para o clique não deslocar o alvo.
        if self._dragging or not (wink_left or wink_right or both_closed):
            self._move_cursor(reading.nose)

        now = time.time()
        self._handle_left(wink_left, both_closed, now)
        self._handle_right(wink_right, both_closed, now)

    def shutdown(self):
        self._release_drag()

    @staticmethod
    def _update_eye(was_closed, score):
        if was_closed:
            return score > config.EYE_OPEN_THRESHOLD
        return score > config.EYE_CLOSED_THRESHOLD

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
        if both_closed:
            self._left_start = None  # piscar natural (os dois olhos), não é clique
        if winking:
            if self._left_start is None:
                self._left_start = now
            if self._dragging:
                self.status = "ARRASTANDO"
            elif now - self._left_start > config.WINK_DRAG_SECONDS:
                pyautogui.mouseDown()
                self._dragging = True
                self.status = "ARRASTANDO"
            else:
                self.status = "OLHO ESQ"
            return

        if self._dragging:
            self._release_drag()
            self.status = "SOLTOU"
        elif self._left_start is not None and not self._left_closed:
            if now - self._left_start >= config.WINK_MIN_SECONDS:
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
            if now - self._right_start >= config.WINK_MIN_SECONDS:
                pyautogui.click(button="right")
                self.status = "CLIQUE DIREITO"
        self._right_start = None

    def _release_drag(self):
        if self._dragging:
            pyautogui.mouseUp()
            self._dragging = False
