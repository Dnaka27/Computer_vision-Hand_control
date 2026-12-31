import { EyeCalibration, type Calibration, type Phase } from './calibration.ts'
import * as config from './config.ts'
import type { TextKey } from './i18n.ts'
import { clamp01, type Gesture, type Pointer } from './pointer.ts'
import { OneEuroFilter, type Point } from './smoothing.ts'

export interface FaceReading {
  nose: Point // ponta do nariz normalizada no quadro espelhado
  blinkLeft: number // olho esquerdo do usuário: 0 = aberto, 1 = fechado
  blinkRight: number
  browRaise: number
  jawOpen: number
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

  /** `released` falso interrompe a contagem sem rearmar: o gesto ainda não foi desfeito. */
  update(active: boolean, now: number, released = !active) {
    if (!active) {
      this.start = null
      this.armed ||= released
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
  private previous: number | null = null // referência anterior a um reaprendizado

  /** Pontuação a partir da qual o olho conta como fechado. */
  get threshold() {
    const baseline = this.baseline ?? 0
    return baseline + this.span(baseline) * config.EYE_CLOSED_RATIO
  }

  /** Guarda a referência atual e devolve como voltar a ela, para uma calibração que não terminar. */
  snapshot() {
    const { baseline, previous } = this
    return () => {
      Object.assign(this, { baseline, previous, closed: false })
    }
  }

  /** A leitura atual passa a ser a de olho aberto, até o olho voltar à faixa de antes. */
  relearn() {
    this.previous ??= this.baseline
    this.baseline = Math.min(this.score, config.EYE_BASELINE_MAX, this.shut - config.EYE_MIN_SPAN)
    this.closed = false
  }

  calibrate(opened: number, shut: number) {
    this.previous = null
    this.baseline = Math.min(opened, config.EYE_BASELINE_MAX)
    this.shut = shut
    this.closed = false
  }

  private span(baseline: number) {
    return Math.max(this.shut - baseline, config.EYE_MIN_SPAN)
  }

  update(score: number) {
    if (this.previous !== null && score <= this.previous + config.EYE_MIN_SPAN) {
      this.baseline = this.previous
      this.previous = null
    }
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

/** Clique por permanência: cursor parado por DWELL_SECONDS; só rearma depois de sair do lugar. */
class Dwell {
  private anchor: Point | null = null
  private since = 0
  private armed = true

  reset() {
    this.anchor = null
  }

  /** Impede novo clique até o cursor sair daqui. */
  disarm() {
    this.armed = false
  }

  update(position: Point, now: number): { fired: boolean; progress: number } {
    if (!this.anchor || Math.hypot(position[0] - this.anchor[0], position[1] - this.anchor[1]) > config.DWELL_RADIUS) {
      this.armed = this.anchor !== null || this.armed
      this.anchor = position
      this.since = now
    }
    if (!this.armed) return { fired: false, progress: 0 }
    const progress = clamp01((now - this.since) / config.DWELL_SECONDS)
    if (progress < 1) return { fired: false, progress }
    this.armed = false
    return { fired: true, progress }
  }
}

/** Nariz = cursor. Olho esq. = clique (segurar = arrastar). Olho dir. = clique direito. Sobrancelhas = copiar. Olho dir. + boca aberta = colar. */
export class FaceController {
  status: TextKey = 'status.waiting'
  paused = false
  gesture: Gesture | null = null
  progress = 0
  private filter = new OneEuroFilter(config.FACE_FILTER_MIN_CUTOFF, config.FACE_FILTER_BETA)
  sensitivity = 1
  /** Clique por permanência ligado. */
  dwell = false
  private center: Point = [0.5, 0.5]
  private centered = false
  private samples: { nose: Point; time: number }[] = []
  private waitingSince: number | null = null
  private lostSince: number | null = null
  private shutSince: number | null = null
  private cursor: Point = [0.5, 0.5]
  private dwellClick = new Dwell()
  private lastNose: Point = [0.5, 0.5]
  private leftEye = new Eye()
  private rightEye = new Eye()
  private leftStart: number | null = null
  private rightStart: number | null = null
  private dragging = false
  private releaseStart: number | null = null
  private browActive = false
  private copyGesture = new HoldGesture(config.GESTURE_HOLD_SECONDS)
  private jawOpen = false
  private pasteGesture = new HoldGesture(config.FACE_PASTE_HOLD_SECONDS)
  private rightCancelled = false // a boca abriu: esta piscada direita não clica
  private restoreEyes: (() => void)[] = []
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
    this.pasteGesture.update(false, 0, false)
    if (!this.calibration) this.restoreEyes = [this.leftEye.snapshot(), this.rightEye.snapshot()]
    this.calibration = new EyeCalibration()
    this.calibrationPhase = 'open'
  }

  cancelCalibration() {
    if (this.calibration) this.restoreEyes.forEach((restore) => restore())
    this.calibration = null
    this.calibrationPhase = null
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
      this.status = 'status.calibrating'
      return
    }
    this.calibrationResult = this.calibration!.result()
    this.calibration = null
    if (this.calibrationResult) this.applyCalibration(this.calibrationResult)
    else this.restoreEyes.forEach((restore) => restore())
    // Recentraliza no próximo trecho estável, já com a pessoa de frente para a tela.
    this.centered = false
    this.samples = []
    this.waitingSince = null
    this.status = this.calibrationResult ? 'status.calibrated' : 'status.calibrationFailed'
  }

  recenter() {
    this.center = this.lastNose
    this.centered = true
    this.samples = []
    this.filter.reset()
  }

  togglePause() {
    this.paused = !this.paused
    this.leftStart = this.rightStart = null // uma piscada interrompida não clica ao voltar
    this.pasteGesture.update(false, 0, false)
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
      this.browActive = this.jawOpen = false
      this.pasteGesture.update(false, now, false)
      this.dwellClick.reset()
      this.samples = []
      this.waitingSince = null
      this.lostSince ??= now
      this.shutSince = null
      if (now - this.lostSince >= config.FACE_CENTER_LOST_SECONDS) this.centered = false
      this.status = 'status.noFace'
      return
    }

    this.lostSince = null
    this.lastNose = reading.nose
    const leftClosed = this.leftEye.update(reading.blinkLeft)
    const rightClosed = this.rightEye.update(reading.blinkRight)
    this.browActive =
      reading.browRaise > (this.browActive ? config.GESTURE_RELEASE_THRESHOLD : config.GESTURE_ACTIVE_THRESHOLD)
    this.jawOpen = reading.jawOpen > (this.jawOpen ? config.JAW_CLOSED_THRESHOLD : config.JAW_OPEN_THRESHOLD)

    const asymmetry = this.leftEye.level - this.rightEye.level
    const winkLeft = leftClosed && (!rightClosed || asymmetry > config.WINK_ASYMMETRY)
    const winkRight = rightClosed && (!leftClosed || -asymmetry > config.WINK_ASYMMETRY)
    const bothClosed = leftClosed && rightClosed && !(winkLeft || winkRight)
    const forming = winkLeft || winkRight || bothClosed

    this.shutSince = bothClosed && !this.dragging ? (this.shutSince ?? now) : null
    if (this.shutSince !== null && now - this.shutSince >= config.EYE_STUCK_SECONDS) {
      this.leftEye.relearn()
      this.rightEye.relearn()
      this.shutSince = null
    }

    if (this.paused) {
      this.status = 'status.paused'
      return
    }
    this.status = bothClosed ? 'status.eyesClosed' : 'status.moving'
    if (!forming && !this.browActive) this.gesture = 'move'

    // O cursor congela enquanto uma piscada ou expressão se forma, para não deslocar o alvo.
    const still = !(forming || this.browActive)
    if (!this.centered) {
      this.waitingSince ??= now
      // Passada a espera máxima, centraliza mesmo com os olhos lidos como fechados.
      if (still || now - this.waitingSince >= config.FACE_CENTER_MAX_WAIT_SECONDS) this.findCenter(reading.nose, now)
    }
    if (!this.centered) this.status = 'status.centering'
    else if (this.dragging || still) this.moveCursor(reading.nose, now)

    this.handleLeft(winkLeft, leftClosed, bothClosed, now)
    this.handleRight(winkRight, rightClosed, bothClosed, now)
    this.handleCopy(forming || this.dragging, now)
    this.handlePaste(winkRight, rightClosed, now)
    this.handleDwell(still && this.centered && !this.dragging, now)
  }

  shutdown() {
    this.releaseDrag()
  }

  /** Centraliza no primeiro trecho estável; se a pessoa não parar, usa a média depois de um tempo. */
  private findCenter(nose: Point, now: number) {
    this.samples.push({ nose, time: now })
    const stable = (point: Point) => Math.hypot(point[0] - nose[0], point[1] - nose[1]) <= config.FACE_CENTER_SPREAD
    let first = this.samples.length - 1
    while (first > 0 && stable(this.samples[first - 1].nose)) first--
    const recent = this.samples.slice(first)
    const settled = now - recent[0].time >= config.FACE_CENTER_SETTLE_SECONDS
    if (!settled && now - this.waitingSince! < config.FACE_CENTER_MAX_WAIT_SECONDS) return
    const mean = (axis: 0 | 1) => recent.reduce((sum, sample) => sum + sample.nose[axis], 0) / recent.length
    this.center = [mean(0), mean(1)]
    this.centered = true
    this.samples = []
    this.waitingSince = null
    this.filter.reset()
    this.dwellClick.disarm() // não clica sozinho no centro
  }

  private handleDwell(active: boolean, now: number) {
    if (!this.dwell || !active) return this.dwellClick.reset()
    const { fired, progress } = this.dwellClick.update(this.cursor, now)
    if (fired) {
      this.pointer.click()
      this.status = 'status.click'
      this.gesture = 'click'
    } else if (progress > 0.15) {
      this.status = 'status.still'
      this.gesture = 'click'
      this.progress = progress
    }
  }

  private moveCursor(nose: Point, now: number) {
    // mais sensibilidade = janela menor em volta do ponto neutro
    const x = clamp01(((nose[0] - this.center[0]) * this.sensitivity) / config.FACE_WINDOW_WIDTH + 0.5)
    const y = clamp01(((nose[1] - this.center[1]) * this.sensitivity) / config.FACE_WINDOW_HEIGHT + 0.5)
    const [fx, fy] = this.filter.update(x, y, now)
    this.cursor = [clamp01(fx), clamp01(fy)]
    this.pointer.move(...this.cursor)
  }

  private handleLeft(winking: boolean, closed: boolean, bothClosed: boolean, now: number) {
    if (this.dragging) {
      // Arrastando, só a reabertura do olho esquerdo solta; o outro olho não interfere.
      if (closed) this.releaseStart = null
      this.status = !closed && this.releaseAfterGrace(now) ? 'status.released' : 'status.dragging'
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
      this.status = this.dragging ? 'status.dragging' : 'status.leftEye'
      if (this.dragging) this.gesture = 'drag'
      return
    }
    if (this.leftStart !== null && !closed && now - this.leftStart >= config.WINK_MIN_SECONDS_LEFT) {
      this.pointer.click()
      this.dwellClick.disarm()
      this.status = 'status.click'
      this.gesture = 'click'
    }
    this.leftStart = null
  }

  private handleRight(winking: boolean, closed: boolean, bothClosed: boolean, now: number) {
    if (bothClosed) this.rightStart = null
    // Boca aberta com o olho direito é o gesto de colar, em qualquer ordem: nunca vira clique direito.
    if (this.jawOpen && (closed || this.rightStart !== null)) this.rightCancelled = true
    if (this.rightCancelled) {
      this.rightStart = null
      this.rightCancelled = closed
      return
    }
    if (winking) {
      this.rightStart ??= now
      this.status = 'status.rightEye'
      this.gesture = 'right'
      this.progress = clamp01((now - this.rightStart) / config.WINK_MIN_SECONDS_RIGHT)
      return
    }
    if (this.rightStart !== null && !closed && now - this.rightStart >= config.WINK_MIN_SECONDS_RIGHT) {
      this.pointer.rightClick()
      this.status = 'status.rightClick'
      this.gesture = 'right'
    }
    this.rightStart = null
  }

  private handleCopy(blocked: boolean, now: number) {
    const active = this.browActive && !blocked
    if (this.copyGesture.update(active, now)) {
      this.pointer.copy()
      this.status = 'status.copy'
      this.gesture = 'copy'
    } else if (active) {
      this.status = 'status.brows'
      this.gesture = 'copy'
      this.progress = this.copyGesture.progress(now)
    }
  }

  private handlePaste(winking: boolean, closed: boolean, now: number) {
    const active = winking && this.jawOpen && !this.dragging
    // Só rearma quando o olho abre ou a boca fecha; o outro olho apertar junto não conta.
    if (this.pasteGesture.update(active, now, !closed || !this.jawOpen)) {
      this.pointer.paste()
      this.dwellClick.disarm()
      this.status = 'status.paste'
      this.gesture = 'paste'
      this.progress = 1
    } else if (active) {
      this.status = 'status.eyeAndMouth'
      this.gesture = 'paste'
      this.progress = this.pasteGesture.progress(now)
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
