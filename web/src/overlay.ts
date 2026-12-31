/** Malha do rosto ou esqueleto da mão por cima da imagem, para o modo apresentação. */
import { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision'
import type { Landmark } from './room.ts'

export function drawLandmarks(context: CanvasRenderingContext2D, mesh: Landmark[], mode: 'face' | 'hand', active: boolean) {
  const { width, height } = context.canvas
  const hand = mode === 'hand'
  const color = active ? '232, 184, 109' : '134, 182, 255'
  context.strokeStyle = `rgba(${color}, ${hand ? 0.95 : 0.45})`
  context.lineWidth = hand ? 4 : 0.8
  context.beginPath()
  for (const { start, end } of hand ? HandLandmarker.HAND_CONNECTIONS : FaceLandmarker.FACE_LANDMARKS_TESSELATION) {
    const a = mesh[start]
    const b = mesh[end]
    if (!a || !b) continue
    context.moveTo(a.x * width, a.y * height)
    context.lineTo(b.x * width, b.y * height)
  }
  context.stroke()
  context.fillStyle = hand ? '#e2eeff' : `rgb(${color})`
  for (const { x, y } of mesh) {
    context.beginPath()
    context.arc(x * width, y * height, hand ? 6 : 1.1, 0, 2 * Math.PI)
    context.fill()
  }
}
