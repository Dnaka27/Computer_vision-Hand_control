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

    if not cap.isOpened():
        raise IOError(
            "Não foi possível abrir a webcam. Verifique se ela está conectada, "
            "se os drivers estão corretos e se outra aplicação não a está usando."
        )

    # Adiciona um pequeno atraso para a câmera inicializar
    time.sleep(config.CAMERA_WARMUP_SECONDS)

    # Tenta ler o primeiro quadro para garantir que a câmera está funcionando
    success, _frame = cap.read()
    if not success:
        raise IOError("Não foi possível ler um quadro da webcam. O dispositivo pode não estar enviando dados.")

    return cap
