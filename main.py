import cv2
import mediapipe as mp
import pyautogui
import time

# Inicializar o MediaPipe para detecção de mãos
mp_hands = mp.solutions.hands
hands = mp_hands.Hands(max_num_hands=1, min_detection_confidence=0.7)
mp_drawing = mp.solutions.drawing_utils

# --- INÍCIO DO BLOCO TRY/EXCEPT ---
try:
    # Tenta capturar o vídeo da webcam
    cap = cv2.VideoCapture(1, cv2.CAP_DSHOW)

    # Verifica se a câmera foi aberta com sucesso
    if not cap.isOpened():
        raise IOError("Não foi possível abrir a webcam. Verifique se ela está conectada, se os drivers estão corretos e se outra aplicação não a está usando.")

    # Adiciona um pequeno atraso para a câmera inicializar
    time.sleep(3)

    # Tenta ler o primeiro quadro para garantir que a câmera está funcionando
    success, frame = cap.read()
    if not success:
        raise IOError("Não foi possível ler um quadro da webcam. O dispositivo pode não estar enviando dados.")

except IOError as e:
    print(f"Erro: {e}")
    print("O programa será encerrado.")
    exit()

# --- FIM DO BLOCO TRY/EXCEPT ---


# Obtém a largura e altura da tela
screen_width, screen_height = pyautogui.size()

# Variáveis para controle de clique e hold
clicked = False
holding = False
hold_start_time = None
# 💡 IMPORTANTE: Tente ajustar este valor com base na distância exibida na tela
click_threshold_distance = 50
hold_time_threshold = 1  # Tempo em segundos para considerar um hold

# Variável para exibir o estado na tela
current_state = "IDLE"

def is_thumb_closed(hand_landmarks, frame):
    # Pega os pontos da ponta do dedão (marco 4) e da base do dedão (marco 2)
    thumb_tip = hand_landmarks.landmark[mp_hands.HandLandmark.THUMB_TIP]
    thumb_base = hand_landmarks.landmark[mp_hands.HandLandmark.THUMB_MCP]

    # Converte as coordenadas normalizadas para coordenadas de pixel
    thumb_tip_x = thumb_tip.x * frame.shape[1]
    thumb_tip_y = thumb_tip.y * frame.shape[0]
    thumb_base_x = thumb_base.x * frame.shape[1]
    thumb_base_y = thumb_base.y * frame.shape[0]
    
    # Calcula a distância entre a ponta e a base do dedão
    distance = ((thumb_tip_x - thumb_base_x) ** 2 + (thumb_tip_y - thumb_base_y) ** 2) ** 0.5
    
    # Retorna a distância calculada junto com o resultado booleano
    return distance < click_threshold_distance, distance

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

            # Inverte a posição horizontal para o cursor do mouse
            cursor_tip_x = frame.shape[1] - finger_tip_x
            cursor_tip_y = finger_tip_y

            # Normaliza a posição do dedo para a tela
            normalized_x = cursor_tip_x / frame.shape[1]
            normalized_y = cursor_tip_y / frame.shape[0]

            # Calcula a posição do cursor com base na posição normalizada
            cursor_x = normalized_x * screen_width
            cursor_y = normalized_y * screen_height

            # Garante que o cursor não saia da tela
            cursor_x = max(0, min(cursor_x, screen_width - 1))
            cursor_y = max(0, min(cursor_y, screen_height - 1))

            # Mover o cursor do mouse para a posição detectada
            pyautogui.moveTo(cursor_x, cursor_y)

            # --- Lógica de Clique e Hold com calibração ---
            is_closed, distance = is_thumb_closed(hand_landmarks, frame)
            
            if is_closed:
                if not clicked:
                    hold_start_time = time.time()
                    clicked = True
                    current_state = "POTENTIAL CLICK"
                elif time.time() - hold_start_time > hold_time_threshold and not holding:
                    pyautogui.mouseDown()
                    holding = True
                    current_state = "HOLDING"
            else:
                if holding:
                    pyautogui.mouseUp()
                    holding = False
                    current_state = "RELEASE"
                elif clicked:
                    if time.time() - hold_start_time <= hold_time_threshold:
                        pyautogui.click()
                        current_state = "CLICK"
                    clicked = False
                else:
                    current_state = "IDLE"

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