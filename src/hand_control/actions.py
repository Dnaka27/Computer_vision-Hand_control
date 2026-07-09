"""Converte leituras da mão em ações do sistema.

Gestos suportados:
    - Mover: posição da ponta do indicador -> posição do cursor (com suavização EMA)
    - Clique / arrastar: polegar recolhido para o centro da mão
      (toque rápido = clique, sustentado = drag)
    - Copiar: punho fechado (todos os 5 dedos recolhidos) sustentado
    - Colar: palma totalmente aberta (todos os 5 dedos esticados) sustentada

O indicador nunca participa do gesto de clique — o polegar recolher não move a
ponta do indicador, então o cursor não é afetado pelo próprio gesto de clicar.
Copiar/colar exigem a mão inteira num estado bem distinto de apontar ou clicar,
então não se confundem com os outros dois gestos.
"""

import time

import pyautogui

from . import config, gesture_classifier
from .landmarks import INDEX_FINGER_TIP
from .smoothing import ExponentialSmoother

pyautogui.FAILSAFE = False


class ActionController:
    """Mantém o estado entre quadros e traduz leituras da mão em ações de mouse/teclado."""

    def __init__(self):
        self._screen_width, self._screen_height = pyautogui.size()
        self._cursor_smoother = ExponentialSmoother(config.CURSOR_SMOOTHING_ALPHA)

        self._pinch_active = False
        self._pinch_start_time = None
        self._dragging = False

        self._fist_start_time = None
        self._fist_armed = True
        self._open_palm_start_time = None
        self._open_palm_armed = True

        self.status = "IDLE"

    def update(self, reading, frame_width, frame_height):
        """Processa a leitura de um quadro (ou None, se nenhuma mão foi detectada)."""
        if reading is None:
            self._release_transient_state()
            self.status = "SEM MAO"
            return

        landmarks_xy = reading.landmarks[:, :2]
        states = gesture_classifier.finger_states(landmarks_xy)

        is_copy_active = self._handle_hold_gesture(
            gesture_classifier.is_fist(states),
            attr_prefix="_fist",
            hold_seconds=config.COPY_PASTE_HOLD_SECONDS,
            action=lambda: pyautogui.hotkey("ctrl", "c"),
        )
        is_paste_active = self._handle_hold_gesture(
            gesture_classifier.is_open_palm(states),
            attr_prefix="_open_palm",
            hold_seconds=config.COPY_PASTE_HOLD_SECONDS,
            action=lambda: pyautogui.hotkey("ctrl", "v"),
        )

        if is_copy_active or is_paste_active:
            self._release_transient_state()
            self.status = "COPIAR" if is_copy_active else "COLAR"
            return

        index_tip_px = landmarks_xy[INDEX_FINGER_TIP]
        self._move_cursor(index_tip_px, frame_width, frame_height)
        self._handle_click_and_drag(gesture_classifier.is_thumb_closed(states))

    def shutdown(self):
        """Libera qualquer botão do mouse que tenha ficado pressionado."""
        self._release_transient_state()

    def _move_cursor(self, index_tip_px, frame_width, frame_height):
        # O quadro já chega espelhado (visão selfie) de main.py, então a posição
        # do dedo aqui já está no referencial correto — sem espelhar de novo.
        normalized_x = index_tip_px[0] / frame_width
        normalized_y = index_tip_px[1] / frame_height

        smoothed_x, smoothed_y = self._cursor_smoother.update(normalized_x, normalized_y)

        cursor_x = max(0, min(smoothed_x * self._screen_width, self._screen_width - 1))
        cursor_y = max(0, min(smoothed_y * self._screen_height, self._screen_height - 1))
        pyautogui.moveTo(cursor_x, cursor_y)

    def _handle_click_and_drag(self, thumb_closed):
        if thumb_closed:
            if not self._pinch_active:
                self._pinch_active = True
                self._pinch_start_time = time.time()
                self.status = "POLEGAR RECOLHIDO"
            elif self._dragging:
                self.status = "ARRASTANDO"
            elif time.time() - self._pinch_start_time > config.DRAG_HOLD_SECONDS:
                pyautogui.mouseDown()
                self._dragging = True
                self.status = "ARRASTANDO"
            else:
                self.status = "POLEGAR RECOLHIDO"
            return

        if self._dragging:
            pyautogui.mouseUp()
            self._dragging = False
            self.status = "SOLTOU"
        elif self._pinch_active:
            pyautogui.click()
            self.status = "CLIQUE"
        else:
            self.status = "MOVENDO"
        self._pinch_active = False

    def _handle_hold_gesture(self, is_active, attr_prefix, hold_seconds, action):
        """Dispara `action` uma vez quando `is_active` fica True por `hold_seconds`.

        Só re-arma (permite disparar de novo) depois que `is_active` volta a False,
        evitando repetição contínua enquanto a pose é mantida.
        """
        start_attr = f"{attr_prefix}_start_time"
        armed_attr = f"{attr_prefix}_armed"

        if not is_active:
            setattr(self, start_attr, None)
            setattr(self, armed_attr, True)
            return False

        if getattr(self, start_attr) is None:
            setattr(self, start_attr, time.time())
            return True

        held_seconds = time.time() - getattr(self, start_attr)
        if getattr(self, armed_attr) and held_seconds > hold_seconds:
            action()
            setattr(self, armed_attr, False)
        return True

    def _release_transient_state(self):
        if self._dragging:
            pyautogui.mouseUp()
            self._dragging = False
        self._pinch_active = False
        self._pinch_start_time = None
