/** Gráfico do sinal de piscada de um olho nos últimos segundos, com o limiar de fechamento. */
import { localized, t } from './i18n.ts'

const SAMPLES = 150

export function createSignal(canvas: HTMLCanvasElement, readout: HTMLElement) {
  const context = canvas.getContext('2d')!
  const history: number[] = []

  function draw(threshold: number | null, closed: boolean) {
    const { width, height } = canvas
    const y = (value: number) => height - 2 - value * (height - 4)
    context.clearRect(0, 0, width, height)
    if (threshold !== null) {
      context.strokeStyle = '#e8b86d'
      context.lineWidth = 1
      context.setLineDash([6, 5])
      context.beginPath()
      context.moveTo(0, y(threshold))
      context.lineTo(width, y(threshold))
      context.stroke()
      context.setLineDash([])
    }
    context.strokeStyle = closed ? '#e8b86d' : '#86b6ff'
    context.lineWidth = 2
    context.beginPath()
    history.forEach((value, i) => context.lineTo(width - (history.length - 1 - i) * (width / SAMPLES), y(value)))
    context.stroke()
  }

  return {
    push(score: number, threshold: number, closed: boolean) {
      history.push(score)
      if (history.length > SAMPLES) history.shift()
      const value = `${Math.round(score * 100)}% / ${Math.round(threshold * 100)}%`
      localized(readout, () => value)
      draw(threshold, closed)
    },
    clear() {
      history.length = 0
      localized(readout, () => t('signal.none'))
      draw(null, false)
    },
  }
}
