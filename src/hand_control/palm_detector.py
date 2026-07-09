"""Detector de palma (bounding box + 7 landmarks de referência) via cv2.dnn + ONNX.

Portado de MPPalmDet (OpenCV Zoo, Apache 2.0 License), que converte o modelo
BlazePalm da MediaPipe para ONNX e o executa via `cv2.dnn` — sem depender do
pacote `mediapipe`. Fonte:
https://github.com/opencv/opencv_zoo/blob/main/models/palm_detection_mediapipe/mp_palmdet.py

Os anchors SSD (2016 pontos, gerados originalmente por
https://github.com/VimalMollyn/GenMediaPipePalmDectionSSDAnchors) ficam em
`assets/palm_anchors.npy` em vez de um array literal no código-fonte.
"""

from pathlib import Path

import cv2 as cv
import numpy as np

ANCHORS_PATH = Path(__file__).resolve().parent / "assets" / "palm_anchors.npy"


class PalmDetector:
    """Detecta palmas em uma imagem e retorna caixas + 7 landmarks de referência."""

    def __init__(self, model_path, nms_threshold=0.3, score_threshold=0.6, top_k=5000):
        self.input_size = np.array([192, 192])  # wh
        self.nms_threshold = nms_threshold
        self.score_threshold = score_threshold
        self.top_k = top_k

        self.model = cv.dnn.readNet(str(model_path))
        self.anchors = np.load(ANCHORS_PATH)

    def infer(self, image):
        """Retorna um array (N, 19): [bbox(4), landmarks(14), score(1)] por palma detectada."""
        input_blob, pad_bias = self._preprocess(image)

        self.model.setInput(input_blob)
        output_blob = self.model.forward(self.model.getUnconnectedOutLayersNames())

        return self._postprocess(output_blob, np.array([image.shape[1], image.shape[0]]), pad_bias)

    def _preprocess(self, image):
        pad_bias = np.array([0.0, 0.0])  # left, top
        ratio = min(self.input_size / image.shape[:2])
        if image.shape[0] != self.input_size[0] or image.shape[1] != self.input_size[1]:
            ratio_size = (np.array(image.shape[:2]) * ratio).astype(np.int32)
            image = cv.resize(image, (ratio_size[1], ratio_size[0]))
            pad_h = self.input_size[0] - ratio_size[0]
            pad_w = self.input_size[1] - ratio_size[1]
            pad_bias[0] = left = pad_w // 2
            pad_bias[1] = top = pad_h // 2
            right = pad_w - left
            bottom = pad_h - top
            image = cv.copyMakeBorder(image, top, bottom, left, right, cv.BORDER_CONSTANT, None, (0, 0, 0))
        image = cv.cvtColor(image, cv.COLOR_BGR2RGB)
        image = image.astype(np.float32) / 255.0
        pad_bias = (pad_bias / ratio).astype(np.int32)
        return image[np.newaxis, :, :, :], pad_bias

    def _postprocess(self, output_blob, original_shape, pad_bias):
        score = output_blob[1][0, :, 0]
        box_delta = output_blob[0][0, :, 0:4]
        landmark_delta = output_blob[0][0, :, 4:]
        scale = max(original_shape)

        score = score.astype(np.float64)
        score = 1 / (1 + np.exp(-score))

        cxy_delta = box_delta[:, :2] / self.input_size
        wh_delta = box_delta[:, 2:] / self.input_size
        xy1 = (cxy_delta - wh_delta / 2 + self.anchors) * scale
        xy2 = (cxy_delta + wh_delta / 2 + self.anchors) * scale
        boxes = np.concatenate([xy1, xy2], axis=1)
        boxes -= [pad_bias[0], pad_bias[1], pad_bias[0], pad_bias[1]]

        keep_idx = cv.dnn.NMSBoxes(boxes, score, self.score_threshold, self.nms_threshold, top_k=self.top_k)
        if len(keep_idx) == 0:
            return np.empty(shape=(0, 19))

        selected_score = score[keep_idx]
        selected_box = boxes[keep_idx]

        selected_landmarks = landmark_delta[keep_idx].reshape(-1, 7, 2)
        selected_landmarks = selected_landmarks / self.input_size
        selected_anchors = self.anchors[keep_idx]
        for idx, landmark in enumerate(selected_landmarks):
            landmark += selected_anchors[idx]
        selected_landmarks *= scale
        selected_landmarks -= pad_bias

        return np.c_[selected_box.reshape(-1, 4), selected_landmarks.reshape(-1, 14), selected_score.reshape(-1, 1)]
