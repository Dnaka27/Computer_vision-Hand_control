import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "src"))

import cv2

from hand_control import camera
from hand_control.actions import ActionController
from hand_control.hand_reader import HandReader
from hand_control.landmarks import INDEX_FINGER_TIP

TEXT_COLOR = (255, 255, 255)


def main():
    try:
        cap = camera.open_camera()
    except IOError as e:
        print(f"Erro: {e}")
        print("O programa será encerrado.")
        return

    print("Carregando modelos de detecção de mão...")
    reader = HandReader()
    controller = ActionController()
    print("Pronto. Janela da câmera aberta — pressione ESC para sair.")

    try:
        while True:
            success, frame = cap.read()
            if not success:
                print("Erro ao ler quadro da câmera. Saindo...")
                break

            frame = cv2.flip(frame, 1)
            frame_height, frame_width = frame.shape[:2]

            reading = reader.read(frame)
            controller.update(reading, frame_width, frame_height)

            if reading is not None:
                index_tip = reading.landmarks[INDEX_FINGER_TIP]
                cv2.circle(frame, (int(index_tip[0]), int(index_tip[1])), 10, (0, 255, 0), -1)
                cv2.putText(frame, f"Mao: {reading.handedness} ({reading.confidence:.2f})", (10, 30),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.7, TEXT_COLOR, 2)

            cv2.putText(frame, f"Estado: {controller.status}", (10, 60),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.7, TEXT_COLOR, 2)

            cv2.imshow("Hand Control", frame)

            if cv2.waitKey(1) == 27:  # ESC
                break
    finally:
        controller.shutdown()
        reader.close()
        cap.release()
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
