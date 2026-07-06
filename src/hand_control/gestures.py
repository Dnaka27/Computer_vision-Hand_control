"""Detecção de pinça do polegar e máquina de estados de clique/hold."""

import time

import mediapipe as mp
import pyautogui

from . import config

mp_hands = mp.solutions.hands


def is_thumb_closed(hand_landmarks, frame):
    """Calcula a distância entre a ponta e a base do polegar.

    Retorna uma tupla (fechado, distancia_em_pixels).
    """
    thumb_tip = hand_landmarks.landmark[mp_hands.HandLandmark.THUMB_TIP]
    thumb_base = hand_landmarks.landmark[mp_hands.HandLandmark.THUMB_MCP]

    thumb_tip_x = thumb_tip.x * frame.shape[1]
    thumb_tip_y = thumb_tip.y * frame.shape[0]
    thumb_base_x = thumb_base.x * frame.shape[1]
    thumb_base_y = thumb_base.y * frame.shape[0]

    distance = ((thumb_tip_x - thumb_base_x) ** 2 + (thumb_tip_y - thumb_base_y) ** 2) ** 0.5

    return distance < config.CLICK_THRESHOLD_DISTANCE, distance


class ClickStateMachine:
    """Máquina de estados de clique/hold acionada pela pinça do polegar.

    Estados: IDLE -> POTENTIAL CLICK -> HOLDING -> RELEASE / CLICK
    """

    def __init__(self):
        self.clicked = False
        self.holding = False
        self.hold_start_time = None
        self.current_state = "IDLE"

    def update(self, is_closed):
        """Avança a máquina de estados em um quadro e retorna o estado atual."""
        if is_closed:
            if not self.clicked:
                self.hold_start_time = time.time()
                self.clicked = True
                self.current_state = "POTENTIAL CLICK"
            elif time.time() - self.hold_start_time > config.HOLD_TIME_THRESHOLD and not self.holding:
                pyautogui.mouseDown()
                self.holding = True
                self.current_state = "HOLDING"
        else:
            if self.holding:
                pyautogui.mouseUp()
                self.holding = False
                self.current_state = "RELEASE"
            elif self.clicked:
                if time.time() - self.hold_start_time <= config.HOLD_TIME_THRESHOLD:
                    pyautogui.click()
                    self.current_state = "CLICK"
                self.clicked = False
            else:
                self.current_state = "IDLE"

        return self.current_state
