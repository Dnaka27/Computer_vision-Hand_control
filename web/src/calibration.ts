// Espelha src/hand_control/calibration.py.
import * as config from './config.ts'

export type Phase = 'open' | 'closed' | 'done'
/** [aberto, fechado] do olho esquerdo e do direito. */
export type Calibration = [[number, number], [number, number]]

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/** Primeiro olhos abertos, depois fechados. Cada amostra é [olho esquerdo, olho direito]. */
export class EyeCalibration {
  private start: number | null = null
  private samples = { open: [] as [number, number][], closed: [] as [number, number][] }

  update(scores: [number, number] | null, now: number): Phase {
    this.start ??= now
    const elapsed = now - this.start
    if (elapsed >= 2 * config.CALIBRATION_SECONDS) return 'done'
    const phase = elapsed < config.CALIBRATION_SECONDS ? 'open' : 'closed'
    if (scores && elapsed % config.CALIBRATION_SECONDS >= config.CALIBRATION_SETTLE_SECONDS) this.samples[phase].push(scores)
    return phase
  }

  /** null se não deu para distinguir olho aberto de fechado. */
  result(): Calibration | null {
    const { open, closed } = this.samples
    if (Math.min(open.length, closed.length) < config.CALIBRATION_MIN_SAMPLES) return null
    const eyes = [0, 1].map((eye) => [open, closed].map((list) => median(list.map((s) => s[eye])))) as Calibration
    return eyes.some(([opened, shut]) => shut - opened < config.EYE_MIN_SPAN) ? null : eyes
  }
}
