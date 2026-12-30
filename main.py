import argparse
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "src"))

import cv2

from hand_control import camera
from hand_control.landmarks import INDEX_FINGER_TIP

TEXT_COLOR = (255, 255, 255)


def ascii_only(text):
    """cv2.putText não desenha acentos; remove-os para o HUD."""
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()


def start_voice():
    """Retorna (dictation, listener) ou (None, None) se o microfone/modelo não estiver disponível."""
    from hand_control.voice import DictationController, VoiceListener

    print("Carregando reconhecimento de voz...")
    dictation = DictationController()
    try:
        return dictation, VoiceListener(dictation)
    except Exception as e:  # microfone ausente, download falhou etc.
        print(f"Voz desativada: {e}")
        return None, None


def build_mode(mode, on_voice_toggle=None):
    """Retorna (reader, controller, update, annotate) do modo escolhido."""
    if mode == "face":
        from hand_control.face_actions import FaceController
        from hand_control.face_reader import FaceReader

        reader, controller = FaceReader(), FaceController(on_voice_toggle)

        def update(reading, width, height):
            controller.update(reading)

        def annotate(frame, reading):
            if reading is None:
                return
            height, width = frame.shape[:2]
            cv2.circle(frame, (int(reading.nose[0] * width), int(reading.nose[1] * height)), 8, (0, 255, 0), -1)
            base_l, base_r = controller.left_eye.baseline or 0, controller.right_eye.baseline or 0
            cv2.putText(frame, f"Olho esq: {reading.blink_left:.2f} (base {base_l:.2f})  dir: {reading.blink_right:.2f} (base {base_r:.2f})", (10, 30),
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
    parser.add_argument("--no-voice", action="store_true", help="desliga a voz para texto")
    args = parser.parse_args()
    mode = args.mode

    try:
        cap = camera.open_camera()
    except IOError as e:
        print(f"Erro: {e}")
        print("O programa será encerrado.")
        return

    print("Carregando modelos de detecção...")
    dictation, listener = (None, None) if args.no_voice else start_voice()
    try:
        reader, controller, update, annotate = build_mode(mode, dictation.toggle if dictation else None)
    except RuntimeError as e:  # download do modelo falhou
        print(f"Erro: {e}")
        if listener:
            listener.close()
        cap.release()
        return
    keys = "ESC sai" + (", C recentraliza, P pausa, K calibra os olhos" if mode == "face" else "") + (", V liga/desliga ditado" if dictation else "")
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
            if dictation:
                voice_text = f"Voz: {dictation.status}" + (f" | {dictation.partial}" if dictation.partial else "")
                cv2.putText(frame, ascii_only(voice_text)[:70], (10, frame_height - 15),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.6, TEXT_COLOR, 2)

            cv2.imshow("Hand Control", frame)

            key = cv2.waitKey(1) & 0xFF
            if key == 27:  # ESC
                break
            if mode == "face" and key in (ord("c"), ord("C")):
                controller.recenter()
            elif mode == "face" and key in (ord("p"), ord("P")):
                controller.toggle_pause()
            elif mode == "face" and key in (ord("k"), ord("K")):
                controller.start_calibration()
            elif dictation and key in (ord("v"), ord("V")):
                dictation.toggle()
    finally:
        if listener:
            listener.close()
        controller.shutdown()
        reader.close()
        cap.release()
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
