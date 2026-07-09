"""Regressor de 21 landmarks da mão via cv2.dnn + ONNX, a partir de uma palma detectada.

Portado de MPHandPose (OpenCV Zoo, Apache 2.0 License), que converte o modelo de
handpose da MediaPipe para ONNX e o executa via `cv2.dnn` — sem depender do
pacote `mediapipe`. Faz o recorte, alinhamento por rotação (para que a mão fique
sempre "em pé" antes da inferência) e a transformação inversa de volta para as
coordenadas de pixel da imagem original. Fonte:
https://github.com/opencv/opencv_zoo/blob/main/models/handpose_estimation_mediapipe/mp_handpose.py
"""

import cv2 as cv
import numpy as np


class HandLandmarker:
    """Estima os 21 landmarks de uma mão a partir da imagem e da palma detectada."""

    PALM_LANDMARKS_INDEX_OF_PALM_BASE = 0
    PALM_LANDMARKS_INDEX_OF_MIDDLE_FINGER_BASE = 2
    PALM_BOX_PRE_SHIFT_VECTOR = [0, 0]
    PALM_BOX_PRE_ENLARGE_FACTOR = 4
    PALM_BOX_SHIFT_VECTOR = [0, -0.4]
    PALM_BOX_ENLARGE_FACTOR = 3
    HAND_BOX_SHIFT_VECTOR = [0, -0.1]
    HAND_BOX_ENLARGE_FACTOR = 1.65

    def __init__(self, model_path, conf_threshold=0.8):
        self.input_size = np.array([224, 224])  # wh
        self.conf_threshold = conf_threshold

        self.model = cv.dnn.readNet(str(model_path))

    def infer(self, image, palm):
        """Retorna um array (132,) [bbox(4), landmarks(63), landmarks_world(63), handedness(1), conf(1)] ou None."""
        input_blob, rotated_palm_bbox, angle, rotation_matrix, pad_bias = self._preprocess(image, palm)

        self.model.setInput(input_blob)
        output_blob = self.model.forward(self.model.getUnconnectedOutLayersNames())

        return self._postprocess(output_blob, rotated_palm_bbox, angle, rotation_matrix, pad_bias)

    def _crop_and_pad_from_palm(self, image, palm_bbox, for_rotation=False):
        wh_palm_bbox = palm_bbox[1] - palm_bbox[0]
        shift_vector = self.PALM_BOX_PRE_SHIFT_VECTOR if for_rotation else self.PALM_BOX_SHIFT_VECTOR
        shift_vector = shift_vector * wh_palm_bbox
        palm_bbox = palm_bbox + shift_vector

        center_palm_bbox = np.sum(palm_bbox, axis=0) / 2
        wh_palm_bbox = palm_bbox[1] - palm_bbox[0]
        enlarge_scale = self.PALM_BOX_PRE_ENLARGE_FACTOR if for_rotation else self.PALM_BOX_ENLARGE_FACTOR
        new_half_size = wh_palm_bbox * enlarge_scale / 2
        palm_bbox = np.array([center_palm_bbox - new_half_size, center_palm_bbox + new_half_size])
        palm_bbox = palm_bbox.astype(np.int32)
        palm_bbox[:, 0] = np.clip(palm_bbox[:, 0], 0, image.shape[1])
        palm_bbox[:, 1] = np.clip(palm_bbox[:, 1], 0, image.shape[0])

        image = image[palm_bbox[0][1]:palm_bbox[1][1], palm_bbox[0][0]:palm_bbox[1][0], :]

        side_len = np.linalg.norm(image.shape[:2]) if for_rotation else max(image.shape[:2])
        side_len = int(side_len)
        pad_h = side_len - image.shape[0]
        pad_w = side_len - image.shape[1]
        left = pad_w // 2
        top = pad_h // 2
        right = pad_w - left
        bottom = pad_h - top
        image = cv.copyMakeBorder(image, top, bottom, left, right, cv.BORDER_CONSTANT, None, (0, 0, 0))
        bias = palm_bbox[0] - [left, top]
        return image, palm_bbox, bias

    def _preprocess(self, image, palm):
        pad_bias = np.array([0, 0], dtype=np.int32)  # left, top
        palm_bbox = palm[0:4].reshape(2, 2)
        image, palm_bbox, bias = self._crop_and_pad_from_palm(image, palm_bbox, for_rotation=True)
        image = cv.cvtColor(image, cv.COLOR_BGR2RGB)
        pad_bias += bias

        palm_bbox -= pad_bias
        palm_landmarks = palm[4:18].reshape(7, 2) - pad_bias
        p1 = palm_landmarks[self.PALM_LANDMARKS_INDEX_OF_PALM_BASE]
        p2 = palm_landmarks[self.PALM_LANDMARKS_INDEX_OF_MIDDLE_FINGER_BASE]
        radians = np.pi / 2 - np.arctan2(-(p2[1] - p1[1]), p2[0] - p1[0])
        radians = radians - 2 * np.pi * np.floor((radians + np.pi) / (2 * np.pi))
        angle = np.rad2deg(radians)

        center_palm_bbox = np.sum(palm_bbox, axis=0) / 2
        rotation_matrix = cv.getRotationMatrix2D(center_palm_bbox, angle, 1.0)
        rotated_image = cv.warpAffine(image, rotation_matrix, (image.shape[1], image.shape[0]))

        homogeneous_coord = np.c_[palm_landmarks, np.ones(palm_landmarks.shape[0])]
        rotated_palm_landmarks = np.array([
            np.dot(homogeneous_coord, rotation_matrix[0]),
            np.dot(homogeneous_coord, rotation_matrix[1]),
        ])
        rotated_palm_bbox = np.array([
            np.amin(rotated_palm_landmarks, axis=1),
            np.amax(rotated_palm_landmarks, axis=1),
        ])

        crop, rotated_palm_bbox, _ = self._crop_and_pad_from_palm(rotated_image, rotated_palm_bbox)
        blob = cv.resize(crop, dsize=self.input_size, interpolation=cv.INTER_AREA).astype(np.float32)
        blob = blob / 255.0

        return blob[np.newaxis, :, :, :], rotated_palm_bbox, angle, rotation_matrix, pad_bias

    def _postprocess(self, blob, rotated_palm_bbox, angle, rotation_matrix, pad_bias):
        landmarks, conf, handedness, landmarks_word = blob

        conf = conf[0][0]
        if conf < self.conf_threshold:
            return None

        landmarks = landmarks[0].reshape(-1, 3)
        landmarks_word = landmarks_word[0].reshape(-1, 3)

        wh_rotated_palm_bbox = rotated_palm_bbox[1] - rotated_palm_bbox[0]
        scale_factor = wh_rotated_palm_bbox / self.input_size
        landmarks[:, :2] = (landmarks[:, :2] - self.input_size / 2) * max(scale_factor)
        landmarks[:, 2] = landmarks[:, 2] * max(scale_factor)
        coords_rotation_matrix = cv.getRotationMatrix2D((0, 0), angle, 1.0)
        rotated_landmarks = np.dot(landmarks[:, :2], coords_rotation_matrix[:, :2])
        rotated_landmarks = np.c_[rotated_landmarks, landmarks[:, 2]]
        rotated_landmarks_world = np.dot(landmarks_word[:, :2], coords_rotation_matrix[:, :2])
        rotated_landmarks_world = np.c_[rotated_landmarks_world, landmarks_word[:, 2]]

        rotation_component = np.array([
            [rotation_matrix[0][0], rotation_matrix[1][0]],
            [rotation_matrix[0][1], rotation_matrix[1][1]],
        ])
        translation_component = np.array([rotation_matrix[0][2], rotation_matrix[1][2]])
        inverted_translation = np.array([
            -np.dot(rotation_component[0], translation_component),
            -np.dot(rotation_component[1], translation_component),
        ])
        inverse_rotation_matrix = np.c_[rotation_component, inverted_translation]
        center = np.append(np.sum(rotated_palm_bbox, axis=0) / 2, 1)
        original_center = np.array([
            np.dot(center, inverse_rotation_matrix[0]),
            np.dot(center, inverse_rotation_matrix[1]),
        ])
        landmarks[:, :2] = rotated_landmarks[:, :2] + original_center + pad_bias

        bbox = np.array([np.amin(landmarks[:, :2], axis=0), np.amax(landmarks[:, :2], axis=0)])
        wh_bbox = bbox[1] - bbox[0]
        shift_vector = self.HAND_BOX_SHIFT_VECTOR * wh_bbox
        bbox = bbox + shift_vector
        center_bbox = np.sum(bbox, axis=0) / 2
        wh_bbox = bbox[1] - bbox[0]
        new_half_size = wh_bbox * self.HAND_BOX_ENLARGE_FACTOR / 2
        bbox = np.array([center_bbox - new_half_size, center_bbox + new_half_size])

        # [0:4] bbox da mão [x1,y1,x2,y2] | [4:67] 21 landmarks [x,y,z] (z relativo ao pulso)
        # [67:130] 21 landmarks 3D em metros | [130] handedness (0=esquerda,1=direita) | [131] confiança
        return np.r_[bbox.reshape(-1), landmarks.reshape(-1), rotated_landmarks_world.reshape(-1), handedness[0][0], conf]
