import * as config from './config.ts'
import { clamp01, type Pointer } from './pointer.ts'
import { ExponentialSmoother, type Point } from './smoothing.ts'

const WRIST = 0
export const INDEX_FINGER_TIP = 8
// [junta, ponta] de polegar, indicador, médio, anelar e mindinho
const FINGER_JOINTS = [[5, 4], [6, 8], [10, 12], [14, 16], [18, 20]] as const

/** 5 booleanos (polegar a mindinho): true = esticado. */
export function fingerStates(landmarks: Point[]) {
  const [wx, wy] = landmarks[WRIST]
  const distance = (i: number) => Math.hypot(landmarks[i][0] - wx, landmarks[i][1] - wy)
  return FINGER_JOINTS.map(([joint, tip]) => distance(tip) > distance(joint))
}

/** Punho ou palma: dispara uma vez depois de sustentado; só rearma ao sair da pose. */
class Pose {
  private start: number | null = null
  private armed = true
  private action: () => void

  constructor(action: () => void) {
    this.action = action
  }

  update(active: boolean, now: number) {
    if (!active) {
      this.start = null
      this.armed = true
    } else if (this.start === null) {
      this.start = now
    } else if (this.armed && now - this.start > config.COPY_PASTE_HOLD_SECONDS) {
      this.action()
      this.armed = false
    }
    return active
  }
}

export class HandController {
  status = 'Aguardando'
  private smoother = new ExponentialSmoother(config.CURSOR_SMOOTHING_ALPHA)
  private pinchStart: number | null = null
  private dragging = false
  private fist: Pose
  private palm: Pose
  private pointer: Pointer

  constructor(pointer: Pointer) {
    this.pointer = pointer
    this.fist = new Pose(() => pointer.copy())
    this.palm = new Pose(() => pointer.paste())
  }

  /** Landmarks em pixels do quadro espelhado, ou null se nenhuma mão foi detectada. */
  update(landmarks: Point[] | null, width: number, height: number, now: number) {
    if (!landmarks) {
      this.release()
      this.status = 'Sem mão'
      return
    }
    const states = fingerStates(landmarks)
    const copying = this.fist.update(!states.some(Boolean), now)
    const pasting = this.palm.update(states.every(Boolean), now)
    if (copying || pasting) {
      this.release()
      this.status = copying ? 'Copiar' : 'Colar'
      return
    }

    const [x, y] = landmarks[INDEX_FINGER_TIP]
    const [sx, sy] = this.smoother.update(x / width, y / height)
    this.pointer.move(clamp01(sx), clamp01(sy))
    this.handleThumb(!states[0], now)
  }

  shutdown() {
    this.release()
  }

  private handleThumb(closed: boolean, now: number) {
    if (closed) {
      this.pinchStart ??= now
      if (!this.dragging && now - this.pinchStart > config.DRAG_HOLD_SECONDS) {
        this.pointer.down()
        this.dragging = true
      }
      this.status = this.dragging ? 'Arrastando' : 'Polegar recolhido'
      return
    }
    if (this.dragging) {
      this.release()
      this.status = 'Soltou'
      return
    }
    if (this.pinchStart !== null) {
      this.pointer.click()
      this.status = 'Clique'
    } else {
      this.status = 'Movendo'
    }
    this.pinchStart = null
  }

  private release() {
    if (this.dragging) this.pointer.up()
    this.dragging = false
    this.pinchStart = null
  }
}
