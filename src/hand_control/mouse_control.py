"""Mapeamento da posição do dedo indicador para o cursor da tela."""

import pyautogui


def move_cursor_to_finger(finger_tip_x, finger_tip_y, frame_width, frame_height, screen_width, screen_height):
    """Move o cursor do mouse com base na posição (em pixels) da ponta do indicador.

    Espelha o eixo horizontal, normaliza para [0, 1], escala para o tamanho da
    tela e garante que o cursor não saia da tela.
    """
    # Inverte a posição horizontal para o cursor do mouse
    cursor_tip_x = frame_width - finger_tip_x
    cursor_tip_y = finger_tip_y

    # Normaliza a posição do dedo para a tela
    normalized_x = cursor_tip_x / frame_width
    normalized_y = cursor_tip_y / frame_height

    # Calcula a posição do cursor com base na posição normalizada
    cursor_x = normalized_x * screen_width
    cursor_y = normalized_y * screen_height

    # Garante que o cursor não saia da tela
    cursor_x = max(0, min(cursor_x, screen_width - 1))
    cursor_y = max(0, min(cursor_y, screen_height - 1))

    pyautogui.moveTo(cursor_x, cursor_y)
