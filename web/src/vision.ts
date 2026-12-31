import { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision'
import * as config from './config.ts'
import { createDetector } from './delegate.ts'
import type { FaceReading } from './face.ts'
import type { Landmark } from './room.ts'
import { fileset } from './load.ts'
import type { Point } from './smoothing.ts'

const NOSE_TIP = 1

export interface Reader<T> {
  /** Recebe o quadro já espelhado (como na tela). */
  read(frame: HTMLCanvasElement, timestampMs: number): T | null
  close(): void
  /** Pontos 3D normalizados da última leitura, para o cenário. */
  mesh: Landmark[] | null
}

export async function createFaceReader(model: Uint8Array): Promise<Reader<FaceReading>> {
  const detector = await createDetector((delegate) =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: model, delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
      minFaceDetectionConfidence: config.MIN_FACE_DETECTION_CONFIDENCE,
      outputFaceBlendshapes: true,
    }),
  )
  const reader: Reader<FaceReading> = {
    mesh: null,
    read(frame, timestampMs) {
      const result = detector.detect(frame, timestampMs)
      reader.mesh = result?.faceLandmarks[0] ?? null
      const nose = result?.faceLandmarks[0]?.[NOSE_TIP]
      if (!result || !nose) return null
      const scores = Object.fromEntries(result.faceBlendshapes[0].categories.map((c) => [c.categoryName, c.score]))
      return {
        nose: [nose.x, nose.y],
        // No quadro espelhado o "Right" do modelo é o olho esquerdo do usuário.
        blinkLeft: scores.eyeBlinkRight,
        blinkRight: scores.eyeBlinkLeft,
        browRaise: (scores.browInnerUp + scores.browOuterUpLeft + scores.browOuterUpRight) / 3,
        jawOpen: scores.jawOpen,
      }
    },
    close: () => detector.close(),
  }
  return reader
}

/** Landmarks da mão em pixels do quadro. */
export async function createHandReader(model: Uint8Array): Promise<Reader<Point[]>> {
  const detector = await createDetector((delegate) =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: model, delegate },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: config.MIN_HAND_DETECTION_CONFIDENCE,
    }),
  )
  const reader: Reader<Point[]> = {
    mesh: null,
    read(frame, timestampMs) {
      const hand = detector.detect(frame, timestampMs)?.landmarks[0]
      reader.mesh = hand ?? null
      return hand ? hand.map((p): Point => [p.x * frame.width, p.y * frame.height]) : null
    },
    close: () => detector.close(),
  }
  return reader
}
