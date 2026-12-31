import * as config from './config.ts'
import type { TextKey } from './i18n.ts'
import { clamp01, type Gesture, type Pointer } from './pointer.ts'
import { ExponentialSmoother, type Point } from './smoothing.ts'

const WRIST = 0
const INDEX_BASE = 5
const MIDDLE_BASE = 9
const THUMB_TIP = 4
export const INDEX_FINGER_TIP = 8
// [junta, ponta] de indicador, médio, anelar e mindinho
const FINGER_JOINTS = [[6, 8], [10, 12], [14, 16], [18, 20]] as const

const distance = (landmarks: Point[], a: number, b: number) =>
  Math.hypot(landmarks[a][0] - landmarks[b][0], landmarks[a][1] - landmarks[b][1])

/** 4 booleanos (indicador a mindinho): true = esticado. */
export function fingerStates(landmarks: Point[]) {
  return FINGER_JOINTS.map(([joint, tip]) => distance(landmarks, WRIST, tip) > distance(landmarks, WRIST, joint))
}

/** Abertura do polegar em relação ao tamanho da palma. */
export function thumbSpread(landmarks: Point[]) {
  return distance(landmarks, THUMB_TIP, INDEX_BASE) / (distance(landmarks, WRIST, MIDDLE_BASE) || 1)
}

/** Punho ou palma: dispara uma vez depois de sustentado; só rearma ao sair da pose. */
class Pose {
  private start: number | null = null
  private armed = true
  private action: () => void
  private holdSeconds: number

  constructor(holdSeconds: number, action: () => void) {
    this.holdSeconds = holdSeconds
    this.action = action
  }

  progress(now: number) {
    return this.start === null ? 0 : clamp01((now - this.start) / this.holdSeconds)
  }

  update(active: boolean, now: number) {
    if (!active) {
      this.start = null
      this.armed = true
    } else if (this.start === null) {
      this.start = now
    } else if (this.armed && now - this.start >= this.holdSeconds) {
      this.action()
      this.armed = false
      return true
    }
    return false
  }
}

export class HandController {
  status: TextKey = 'status.waiting'
  gesture: Gesture | null = null
  progress = 0
  /** true depois de ver o polegar aberto com o indicador esticado: só então recolher vale como clique. */
  ready = false
  sensitivity = 1
  private smoother = new ExponentialSmoother(config.CURSOR_SMOOTHING_ALPHA)
  private readyStart: number | null = null
  private pinchStart: number | null = null
  private dragging = false
  private releaseStart: number | null = null
  private dragStart = 0
  private fist: Pose
  private palm: Pose
  private pointer: Pointer

  constructor(pointer: Pointer) {
    this.pointer = pointer
    this.fist = new Pose(config.COPY_HOLD_SECONDS, () => pointer.copy())
    this.palm = new Pose(config.PASTE_HOLD_SECONDS, () => pointer.paste())
  }

  /** Landmarks em pixels do quadro espelhado, ou null se nenhuma mão foi detectada. */
  update(landmarks: Point[] | null, width: number, height: number, now: number) {
    this.gesture = null
    this.progress = 0
    if (!landmarks) {
      if (this.dragging && !this.releaseAfterGrace(now)) return
      this.release()
      this.disarm()
      this.fist.update(false, now)
      this.palm.update(false, now)
      this.status = 'status.noHand'
      return
    }
    const fingers = fingerStates(landmarks)
    const spread = thumbSpread(landmarks)
    const thumbOpen = spread > config.THUMB_OPEN_RATIO
    const fist = !fingers.some(Boolean) && !thumbOpen
    if (this.dragging && fist && now - this.dragStart < config.FIST_CANCEL_SECONDS) this.release()
    if (this.dragging) {
      // Arrastando, só o polegar solta; punho e palma não são avaliados.
      this.move(landmarks, width, height)
      if (!thumbOpen) this.releaseStart = null
      this.status = thumbOpen && this.releaseAfterGrace(now) ? 'status.released' : 'status.dragging'
      this.gesture = 'drag'
      this.progress = 1
      return
    }

    const palm = fingers.every(Boolean) && thumbOpen
    const copied = this.fist.update(fist, now)
    const pasted = this.palm.update(palm, now)
    if (fist || palm) {
      this.release()
      this.disarm() // sair da pose não pode virar clique
      if (palm) this.move(landmarks, width, height)
      this.status = fist ? (copied ? 'status.copy' : 'status.fist') : pasted ? 'status.paste' : 'status.palm'
      this.gesture = fist ? 'copy' : 'paste'
      this.progress = (fist ? this.fist : this.palm).progress(now)
      return
    }

    const indexUp = fingers[0]
    if (!this.ready) {
      if (indexUp && thumbOpen) {
        this.readyStart ??= now
        this.ready = now - this.readyStart >= config.THUMB_ARM_SECONDS
      } else {
        this.readyStart = null
      }
    }

    // Histerese: entre os dois limiares o polegar continua no estado anterior.
    const pinching = this.pinchStart !== null
    const closed = this.ready && (pinching ? !thumbOpen : indexUp && spread < config.THUMB_CLOSED_RATIO)
    // O cursor congela com o polegar recolhido, para clicar ou agarrar onde se mirou.
    if (!closed && !pinching) this.move(landmarks, width, height)
    this.handleThumb(closed, now)
  }

  shutdown() {
    this.release()
  }

  private disarm() {
    this.ready = false
    this.readyStart = null
  }

  private handleThumb(closed: boolean, now: number) {
    if (closed) {
      this.pinchStart ??= now
      if (now - this.pinchStart > config.DRAG_HOLD_SECONDS) {
        this.pointer.down()
        this.dragging = true
        this.dragStart = now
        this.releaseStart = null
      }
      this.status = this.dragging ? 'status.dragging' : 'status.thumb'
      this.gesture = this.dragging ? 'drag' : 'click'
      this.progress = clamp01((now - this.pinchStart) / config.DRAG_HOLD_SECONDS)
      return
    }
    if (this.pinchStart !== null && now - this.pinchStart >= config.PINCH_MIN_SECONDS) {
      this.pointer.click()
      this.status = 'status.click'
      this.gesture = 'click'
    } else {
      this.status = 'status.moving'
      this.gesture = 'move'
    }
    this.pinchStart = null
  }

  private move(landmarks: Point[], width: number, height: number) {
    const [x, y] = landmarks[INDEX_FINGER_TIP]
    // mais sensibilidade = área útil menor, em volta do mesmo centro
    const along = (value: number, start: number, end: number) => ((value - (start + end) / 2) * this.sensitivity) / (end - start) + 0.5
    const [sx, sy] = this.smoother.update(
      along(x / width, config.HAND_AREA_LEFT, config.HAND_AREA_RIGHT),
      along(y / height, config.HAND_AREA_TOP, config.HAND_AREA_BOTTOM),
    )
    this.pointer.move(clamp01(sx), clamp01(sy))
  }

  /** Solta o arraste se o gesto continuar solto por DRAG_RELEASE_SECONDS. */
  private releaseAfterGrace(now: number) {
    this.releaseStart ??= now
    if (now - this.releaseStart < config.DRAG_RELEASE_SECONDS) return false
    this.release()
    return true
  }

  private release() {
    if (this.dragging) this.pointer.up()
    this.dragging = false
    this.pinchStart = null
  }
}
