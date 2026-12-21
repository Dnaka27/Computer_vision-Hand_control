import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "src"))

import cv2

from hand_control import camera
from hand_control.landmarks import INDEX_FINGER_TIP

TEXT_COLOR = (255, 255, 255)


def build_mode(mode):
    """Retorna (reader, controller, update, annotate) do modo escolhido."""
    if mode == "face":
        from hand_control.face_actions import FaceController
        from hand_control.face_reader import FaceReader

        reader, controller = FaceReader(), FaceController()

        def update(reading, width, height):
            controller.update(reading)

        def annotate(frame, reading):
            if reading is None:
                return
            height, width = frame.shape[:2]
            cv2.circle(frame, (int(reading.nose[0] * width), int(reading.nose[1] * height)), 8, (0, 255, 0), -1)
            cv2.putText(frame, f"Olho esq: {reading.blink_left:.2f}  dir: {reading.blink_right:.2f}", (10, 30),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.7, TEXT_COLOR, 2)
            cv2.putText(frame, f"Sobrancelha: {reading.brow_raise:.2f}  Boca: {reading.jaw_open:.2f}", (10, 90),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.7, TEXT_COLOR, 2)

        return reader, controller, update, annotate

    from hand_control.actions import ActionController
    from hand_control.hand_reader import HandReader

    reader, controller = HandReader(), ActionController()

    def annotate(frame, reading):
        if reading is None:
            return
        index_tip = reading.landmarks[INDEX_FINGER_TIP]
        cv2.circle(frame, (int(index_tip[0]), int(index_tip[1])), 10, (0, 255, 0), -1)
        cv2.putText(frame, f"Mao: {reading.handedness} ({reading.confidence:.2f})", (10, 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, TEXT_COLOR, 2)

    return reader, controller, controller.update, annotate


def main():
    parser = argparse.ArgumentParser(description="Controle o mouse por visão computacional.")
    parser.add_argument("--mode", choices=("hand", "face"), default="face",
                        help="hand: gestos da mão; face: nariz move o cursor, piscar clica (padrão)")
    mode = parser.parse_args().mode

    try:
        cap = camera.open_camera()
    except IOError as e:
        print(f"Erro: {e}")
        print("O programa será encerrado.")
        return

    print("Carregando modelos de detecção...")
    reader, controller, update, annotate = build_mode(mode)
    keys = "ESC sai" + (", C recentraliza, P pausa" if mode == "face" else "")
    print(f"Pronto. Janela da câmera aberta — {keys}.")

    try:
        while True:
            success, frame = cap.read()
            if not success:
                print("Erro ao ler quadro da câmera. Saindo...")
                break

            frame = cv2.flip(frame, 1)
            frame_height, frame_width = frame.shape[:2]

            reading = reader.read(frame)
            update(reading, frame_width, frame_height)
            annotate(frame, reading)

            cv2.putText(frame, f"Estado: {controller.status}", (10, 60),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.7, TEXT_COLOR, 2)

            cv2.imshow("Hand Control", frame)

            key = cv2.waitKey(1) & 0xFF
            if key == 27:  # ESC
                break
            if mode == "face" and key in (ord("c"), ord("C")):
                controller.recenter()
            elif mode == "face" and key in (ord("p"), ord("P")):
                controller.toggle_pause()
    finally:
        controller.shutdown()
        reader.close()
        cap.release()
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
