"""Converte leituras da mão em ações do sistema (ver README para os gestos)."""

import time

import pyautogui

from . import config, gesture_classifier
from .landmarks import INDEX_FINGER_TIP
from .smoothing import ExponentialSmoother

pyautogui.FAILSAFE = False
pyautogui.PAUSE = 0  # padrão de 0,1 s após cada chamada travava o loop em <10 FPS


class ActionController:
    """Mantém o estado entre quadros e traduz leituras da mão em ações de mouse/teclado."""

    def __init__(self):
        self._screen_width, self._screen_height = pyautogui.size()
        self._cursor_smoother = ExponentialSmoother(config.CURSOR_SMOOTHING_ALPHA)

        self._ready = False  # viu o polegar aberto com o indicador esticado: só então recolher vale como clique
        self._ready_start = None
        self._pinch_active = False
        self._pinch_start_time = None
        self._dragging = False
        self._drag_start = 0.0
        self._release_start = None

        self._fist_start_time = None
        self._fist_armed = True
        self._open_palm_start_time = None
        self._open_palm_armed = True

        self.status = "IDLE"

    def update(self, reading, frame_width, frame_height):
        """Processa a leitura de um quadro (ou None, se nenhuma mão foi detectada)."""
        if reading is None:
            if self._dragging and not self._release_after_grace(time.time()):
                return
            self._release_transient_state()
            self._disarm()
            self._fist_start_time = self._open_palm_start_time = None
            self._fist_armed = self._open_palm_armed = True
            self.status = "SEM MAO"
            return

        landmarks_xy = reading.landmarks[:, :2]
        fingers = gesture_classifier.finger_states(landmarks_xy)
        spread = gesture_classifier.thumb_spread(landmarks_xy)
        thumb_open = spread > config.THUMB_OPEN_RATIO
        index_tip_px = landmarks_xy[INDEX_FINGER_TIP]

        fist = not any(fingers) and not thumb_open
        if self._dragging and fist and time.time() - self._drag_start < config.FIST_CANCEL_SECONDS:
            self._release_transient_state()

        if self._dragging:
            # Arrastando, só o polegar solta; punho e palma não são avaliados.
            self._move_cursor(index_tip_px, frame_width, frame_height)
            if not thumb_open:
                self._release_start = None
            released = thumb_open and self._release_after_grace(time.time())
            self.status = "SOLTOU" if released else "ARRASTANDO"
            return

        palm = all(fingers) and thumb_open
        copied = self._handle_hold_gesture(
            fist,
            attr_prefix="_fist",
            hold_seconds=config.COPY_HOLD_SECONDS,
            action=lambda: pyautogui.hotkey("ctrl", "c"),
        )
        pasted = self._handle_hold_gesture(
            palm,
            attr_prefix="_open_palm",
            hold_seconds=config.PASTE_HOLD_SECONDS,
            action=lambda: pyautogui.hotkey("ctrl", "v"),
        )

        if fist or palm:
            self._release_transient_state()
            self._disarm()  # sair da pose não pode virar clique
            if palm:
                self._move_cursor(index_tip_px, frame_width, frame_height)
            if fist:
                self.status = "COPIAR" if copied else "PUNHO FECHADO"
            else:
                self.status = "COLAR" if pasted else "PALMA ABERTA"
            return

        index_up = fingers[0]
        if not self._ready:
            if index_up and thumb_open:
                now = time.time()
                if self._ready_start is None:
                    self._ready_start = now
                self._ready = now - self._ready_start >= config.THUMB_ARM_SECONDS
            else:
                self._ready_start = None

        # Histerese: entre os dois limiares o polegar continua no estado anterior.
        if self._pinch_active:
            thumb_closed = self._ready and not thumb_open
        else:
            thumb_closed = self._ready and index_up and spread < config.THUMB_CLOSED_RATIO

        # O cursor congela com o polegar recolhido, para clicar ou agarrar onde se mirou.
        if not thumb_closed and not self._pinch_active:
            self._move_cursor(index_tip_px, frame_width, frame_height)
        self._handle_click_and_drag(thumb_closed)

    def shutdown(self):
        """Libera qualquer botão do mouse que tenha ficado pressionado."""
        self._release_transient_state()

    def _move_cursor(self, index_tip_px, frame_width, frame_height):
        normalized_x = (index_tip_px[0] / frame_width - config.HAND_AREA_LEFT) / (
            config.HAND_AREA_RIGHT - config.HAND_AREA_LEFT
        )
        normalized_y = (index_tip_px[1] / frame_height - config.HAND_AREA_TOP) / (
            config.HAND_AREA_BOTTOM - config.HAND_AREA_TOP
        )

        smoothed_x, smoothed_y = self._cursor_smoother.update(normalized_x, normalized_y)

        cursor_x = max(0, min(smoothed_x * self._screen_width, self._screen_width - 1))
        cursor_y = max(0, min(smoothed_y * self._screen_height, self._screen_height - 1))
        pyautogui.moveTo(cursor_x, cursor_y)

    def _disarm(self):
        self._ready = False
        self._ready_start = None

    def _handle_click_and_drag(self, thumb_closed):
        if thumb_closed:
            if not self._pinch_active:
                self._pinch_active = True
                self._pinch_start_time = time.time()
                self.status = "POLEGAR RECOLHIDO"
            elif time.time() - self._pinch_start_time > config.DRAG_HOLD_SECONDS:
                pyautogui.mouseDown()
                self._dragging = True
                self._drag_start = time.time()
                self._release_start = None
                self.status = "ARRASTANDO"
            else:
                self.status = "POLEGAR RECOLHIDO"
            return

        if self._pinch_active and time.time() - self._pinch_start_time >= config.PINCH_MIN_SECONDS:
            pyautogui.click()
            self.status = "CLIQUE"
        else:
            self.status = "MOVENDO"
        self._pinch_active = False

    def _handle_hold_gesture(self, is_active, attr_prefix, hold_seconds, action):
        """Dispara `action` uma vez quando `is_active` fica True por `hold_seconds`; só re-arma após voltar a False.

        Retorna True só no quadro em que disparou.
        """
        start_attr = f"{attr_prefix}_start_time"
        armed_attr = f"{attr_prefix}_armed"

        if not is_active:
            setattr(self, start_attr, None)
            setattr(self, armed_attr, True)
            return False

        if getattr(self, start_attr) is None:
            setattr(self, start_attr, time.time())
            return False

        held_seconds = time.time() - getattr(self, start_attr)
        if getattr(self, armed_attr) and held_seconds >= hold_seconds:
            action()
            setattr(self, armed_attr, False)
            return True
        return False

    def _release_after_grace(self, now):
        """Solta o arraste se o gesto continuar solto por DRAG_RELEASE_SECONDS."""
        if self._release_start is None:
            self._release_start = now
        if now - self._release_start < config.DRAG_RELEASE_SECONDS:
            return False
        self._release_transient_state()
        return True

    def _release_transient_state(self):
        if self._dragging:
            pyautogui.mouseUp()
            self._dragging = False
        self._pinch_active = False
        self._pinch_start_time = None
