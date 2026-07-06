import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "src"))

import cv2
import mediapipe as mp
import pyautogui

from hand_control import camera, config
from hand_control.gestures import ClickStateMachine, is_thumb_closed
from hand_control.mouse_control import move_cursor_to_finger

mp_hands = mp.solutions.hands
mp_drawing = mp.solutions.drawing_utils
hands = mp_hands.Hands(
    max_num_hands=config.MAX_NUM_HANDS,
    min_detection_confidence=config.MIN_DETECTION_CONFIDENCE,
)

# --- INÍCIO DO BLOCO TRY/EXCEPT ---
try:
    cap = camera.open_camera()
except IOError as e:
    print(f"Erro: {e}")
    print("O programa será encerrado.")
    exit()
# --- FIM DO BLOCO TRY/EXCEPT ---

# Obtém a largura e altura da tela
screen_width, screen_height = pyautogui.size()

state_machine = ClickStateMachine()

while True:
    success, frame = cap.read()
    if not success:
        print("Erro ao ler quadro da câmera. Saindo...")
        break

    # Converte o quadro para RGB (requerido pelo MediaPipe)
    frame_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

    # Processa a imagem para detectar mãos
    result = hands.process(frame_rgb)

    if result.multi_hand_landmarks:
        for hand_landmarks in result.multi_hand_landmarks:
            # Obtenha a posição da ponta do dedo indicador (ponto 8 no MediaPipe)
            finger_tip_x = hand_landmarks.landmark[mp_hands.HandLandmark.INDEX_FINGER_TIP].x * frame.shape[1]
            finger_tip_y = hand_landmarks.landmark[mp_hands.HandLandmark.INDEX_FINGER_TIP].y * frame.shape[0]

            # Desenha o marcador verde diretamente na posição do dedo indicador
            cv2.circle(frame, (int(finger_tip_x), int(finger_tip_y)), 10, (0, 255, 0), -1)

            # Move o cursor do mouse para a posição detectada
            move_cursor_to_finger(
                finger_tip_x, finger_tip_y,
                frame.shape[1], frame.shape[0],
                screen_width, screen_height,
            )

            # --- Lógica de Clique e Hold com calibração ---
            is_closed, distance = is_thumb_closed(hand_landmarks, frame)
            current_state = state_machine.update(is_closed)

            # Desenhe as conexões da mão
            mp_drawing.draw_landmarks(frame, hand_landmarks, mp_hands.HAND_CONNECTIONS)

            # CALIBRAÇÃO VISUAL: Mostra a distância na tela
            cv2.putText(frame, f"Distancia: {int(distance)}", (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
            cv2.putText(frame, f"Estado: {current_state}", (10, 60), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)

    # Exibir o vídeo com a mão detectada
    cv2.imshow('Hand Detection', frame)

    if cv2.waitKey(1) == 27:  # Pressione 'ESC' para sair
        break

cap.release()
cv2.destroyAllWindows()
