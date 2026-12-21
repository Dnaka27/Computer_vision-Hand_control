"""Abertura e verificação da webcam."""

import time

import cv2

from . import config


def open_camera():
    """Abre a webcam e garante que ela está enviando quadros.

    Raises:
        IOError: se a câmera não puder ser aberta ou não enviar um quadro.
    """
    cap = cv2.VideoCapture(config.CAMERA_INDEX, cv2.CAP_DSHOW)
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)  # só o quadro mais recente, sem fila de atraso

    if not cap.isOpened():
        raise IOError(
            "Não foi possível abrir a webcam. Verifique se ela está conectada, "
            "se os drivers estão corretos, se outra aplicação não a está usando "
            f"e se o índice configurado (CAMERA_INDEX={config.CAMERA_INDEX}) está correto."
        )

    time.sleep(config.CAMERA_WARMUP_SECONDS)

    success, _frame = cap.read()
    if not success:
        cap.release()
        raise IOError("Não foi possível ler um quadro da webcam. O dispositivo pode não estar enviando dados.")

    return cap
