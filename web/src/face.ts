import { EyeCalibration, type Calibration, type Phase } from './calibration.ts'
import * as config from './config.ts'
import { clamp01, type Gesture, type Pointer } from './pointer.ts'
import { OneEuroFilter, type Point } from './smoothing.ts'

export interface FaceReading {
  nose: Point // ponta do nariz normalizada no quadro espelhado
  blinkLeft: number // olho esquerdo do usuário: 0 = aberto, 1 = fechado
  blinkRight: number
  browRaise: number
}

/** Dispara uma vez quando a expressão é mantida; só rearma depois de relaxar. */
class HoldGesture {
  private start: number | null = null
  private armed = true
  private holdSeconds: number

  constructor(holdSeconds: number) {
    this.holdSeconds = holdSeconds
  }

  progress(now: number) {
    return this.start === null ? 0 : clamp01((now - this.start) / this.holdSeconds)
  }

  update(active: boolean, now: number) {
    if (!active) {
      this.start = null
      this.armed = true
      return false
    }
    this.start ??= now
    if (this.armed && now - this.start >= this.holdSeconds) {
      this.armed = false
      return true
    }
    return false
  }
}

/** Estado de um olho com limiares relativos à pontuação do próprio usuário de olho aberto. */
class Eye {
  baseline: number | null = null
  closed = false
  shut = config.EYE_DEFAULT_SHUT // pontuação do olho fechado
  level = 0 // fechamento relativo à linha de base
  score = 0

  /** Pontuação a partir da qual o olho conta como fechado. */
  get threshold() {
    const baseline = this.baseline ?? 0
    return baseline + this.span(baseline) * config.EYE_CLOSED_RATIO
  }

  calibrate(opened: number, shut: number) {
    this.baseline = Math.min(opened, config.EYE_BASELINE_MAX)
    this.shut = shut
    this.closed = false
  }

  private span(baseline: number) {
    return Math.max(this.shut - baseline, config.EYE_MIN_SPAN)
  }

  update(score: number) {
    const baseline = this.baseline ?? Math.min(score, config.EYE_BASELINE_MAX)
    const span = this.span(baseline)
    this.score = score
    this.level = clamp01((score - baseline) / span)
    const ratio = this.closed ? config.EYE_OPEN_RATIO : config.EYE_CLOSED_RATIO
    this.closed = score > baseline + span * ratio
    this.baseline = this.closed
      ? baseline
      : Math.min(baseline + config.EYE_BASELINE_ADAPT * (score - baseline), config.EYE_BASELINE_MAX, this.shut - config.EYE_MIN_SPAN)
    return this.closed
  }
}

/** Nariz = cursor. Olho esq. = clique (segurar = arrastar). Olho dir. = clique direito. Sobrancelhas = copiar. */
export class FaceController {
  status = 'Aguardando'
  paused = false
  gesture: Gesture | null = null
  progress = 0
  private filter = new OneEuroFilter(config.FACE_FILTER_MIN_CUTOFF, config.FACE_FILTER_BETA)
  private center: Point = [0.5, 0.5]
  private lastNose: Point = [0.5, 0.5]
  private leftEye = new Eye()
  private rightEye = new Eye()
  private leftStart: number | null = null
  private rightStart: number | null = null
  private dragging = false
  private releaseStart: number | null = null
  private browActive = false
  private copyGesture = new HoldGesture(config.GESTURE_HOLD_SECONDS)
  private pointer: Pointer
  private calibration: EyeCalibration | null = null
  calibrationPhase: Phase | null = null
  calibrationResult: Calibration | null = null

  constructor(pointer: Pointer, saved: Calibration | null = null) {
    this.pointer = pointer
    this.applyCalibration(saved)
  }

  startCalibration() {
    this.releaseDrag()
    this.leftStart = this.rightStart = null
    this.calibration = new EyeCalibration()
    this.calibrationPhase = 'open'
  }

  private applyCalibration(eyes: Calibration | null) {
    eyes?.forEach((values, i) => (i ? this.rightEye : this.leftEye).calibrate(...values))
  }

  private calibrate(reading: FaceReading | null, now: number) {
    const scores: [number, number] | null = reading && [reading.blinkLeft, reading.blinkRight]
    const phase = this.calibration!.update(scores, now)
    this.calibrationPhase = phase
    // Mantém o gráfico do sinal ao vivo enquanto mede.
    if (reading) {
      this.leftEye.update(reading.blinkLeft)
      this.rightEye.update(reading.blinkRight)
    }
    if (phase !== 'done') {
      this.status = 'Calibrando'
      return
    }
    this.calibrationResult = this.calibration!.result()
    this.calibration = null
    this.applyCalibration(this.calibrationResult)
    this.status = this.calibrationResult ? 'Olhos calibrados' : 'Calibração falhou'
  }

  recenter() {
    this.center = this.lastNose
    this.filter.reset()
  }

  togglePause() {
    this.paused = !this.paused
    this.releaseDrag()
  }

  get eyes() {
    return [this.leftEye, this.rightEye].map(({ score, threshold, closed }) => ({ score, threshold, closed }))
  }

  update(reading: FaceReading | null, now: number) {
    this.gesture = null
    this.progress = 0
    this.calibrationPhase = null
    if (this.calibration) return this.calibrate(reading, now)
    if (!reading) {
      if (this.dragging && !this.releaseAfterGrace(now)) return
      this.leftStart = this.rightStart = null
      this.leftEye.closed = this.rightEye.closed = false
      this.browActive = false
      this.status = 'Sem rosto'
      return
    }

    this.lastNose = reading.nose
    const leftClosed = this.leftEye.update(reading.blinkLeft)
    const rightClosed = this.rightEye.update(reading.blinkRight)
    this.browActive =
      reading.browRaise > (this.browActive ? config.GESTURE_RELEASE_THRESHOLD : config.GESTURE_ACTIVE_THRESHOLD)

    const asymmetry = this.leftEye.level - this.rightEye.level
    const winkLeft = leftClosed && (!rightClosed || asymmetry > config.WINK_ASYMMETRY)
    const winkRight = rightClosed && (!leftClosed || -asymmetry > config.WINK_ASYMMETRY)
    const bothClosed = leftClosed && rightClosed && !(winkLeft || winkRight)
    const forming = winkLeft || winkRight || bothClosed

    if (this.paused) {
      this.status = 'Pausado'
      return
    }
    this.status = bothClosed ? 'Olhos fechados' : 'Movendo'
    if (!forming && !this.browActive) this.gesture = 'move'

    // O cursor congela enquanto uma piscada ou expressão se forma, para não deslocar o alvo.
    if (this.dragging || !(forming || this.browActive)) this.moveCursor(reading.nose, now)

    this.handleLeft(winkLeft, leftClosed, bothClosed, now)
    this.handleRight(winkRight, rightClosed, bothClosed, now)
    this.handleCopy(forming || this.dragging, now)
  }

  shutdown() {
    this.releaseDrag()
  }

  private moveCursor(nose: Point, now: number) {
    const x = clamp01((nose[0] - this.center[0]) / config.FACE_WINDOW_WIDTH + 0.5)
    const y = clamp01((nose[1] - this.center[1]) / config.FACE_WINDOW_HEIGHT + 0.5)
    const [fx, fy] = this.filter.update(x, y, now)
    this.pointer.move(clamp01(fx), clamp01(fy))
  }

  private handleLeft(winking: boolean, closed: boolean, bothClosed: boolean, now: number) {
    if (this.dragging) {
      // Arrastando, só a reabertura do olho esquerdo solta; o outro olho não interfere.
      if (closed) this.releaseStart = null
      this.status = !closed && this.releaseAfterGrace(now) ? 'Soltou' : 'Arrastando'
      this.gesture = 'drag'
      this.progress = 1
      return
    }
    if (bothClosed) this.leftStart = null // piscar natural, não é clique
    if (winking) {
      this.leftStart ??= now
      this.gesture = 'click'
      this.progress = clamp01((now - this.leftStart) / config.WINK_DRAG_SECONDS)
      if (now - this.leftStart > config.WINK_DRAG_SECONDS) {
        this.pointer.down()
        this.dragging = true
        this.releaseStart = null
        this.leftStart = null
      }
      this.status = this.dragging ? 'Arrastando' : 'Olho esquerdo'
      if (this.dragging) this.gesture = 'drag'
      return
    }
    if (this.leftStart !== null && !closed && now - this.leftStart >= config.WINK_MIN_SECONDS_LEFT) {
      this.pointer.click()
      this.status = 'Clique'
      this.gesture = 'click'
    }
    this.leftStart = null
  }

  private handleRight(winking: boolean, closed: boolean, bothClosed: boolean, now: number) {
    if (bothClosed) this.rightStart = null
    if (winking) {
      this.rightStart ??= now
      this.status = 'Olho direito'
      this.gesture = 'right'
      this.progress = clamp01((now - this.rightStart) / config.WINK_MIN_SECONDS_RIGHT)
      return
    }
    if (this.rightStart !== null && !closed && now - this.rightStart >= config.WINK_MIN_SECONDS_RIGHT) {
      this.pointer.rightClick()
      this.status = 'Clique direito'
      this.gesture = 'right'
    }
    this.rightStart = null
  }

  private handleCopy(blocked: boolean, now: number) {
    const active = this.browActive && !blocked
    if (this.copyGesture.update(active, now)) {
      this.pointer.copy()
      this.status = 'Copiar'
      this.gesture = 'copy'
    } else if (active) {
      this.status = 'Sobrancelhas'
      this.gesture = 'copy'
      this.progress = this.copyGesture.progress(now)
    }
  }

  /** Solta o arraste se o gesto continuar solto por DRAG_RELEASE_SECONDS. */
  private releaseAfterGrace(now: number) {
    this.releaseStart ??= now
    if (now - this.releaseStart < config.DRAG_RELEASE_SECONDS) return false
    this.releaseDrag()
    return true
  }

  private releaseDrag() {
    if (this.dragging) {
      this.pointer.up()
      this.dragging = false
    }
  }
}
