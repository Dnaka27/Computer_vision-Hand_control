/**
 * Desenho no ar: o gesto de arrastar traça, com o cursor como ponta. Só na web.
 * Os pontos ficam relativos ao centro do palco; se ele encolher, o desenho inteiro é reduzido
 * por igual (sem distorcer nem cortar) e volta ao tamanho quando o palco volta.
 */
import { FONT, SITE } from './challenge.ts'
import { t } from './i18n.ts'

type Point = [number, number]
interface Stroke {
  color: string
  points: Point[]
}

const COLORS = ['#86b6ff', '#e8b86d', '#6fc7a0', '#f19a8e']
const LINE = 6
const MIN_STEP = 2 // pontos mais juntos que isso não mudam o traço
// Depois de o rosto ou a mão sumir, um salto maior que isso (fração do menor lado) não é ligado.
const MAX_JUMP = 0.05

const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

/** Curva suave pelos pontos médios, com cada ponto como controle. */
function trace(context: CanvasRenderingContext2D, { color, points }: Stroke, from = 0, finished = true) {
  context.strokeStyle = context.fillStyle = color
  context.lineWidth = LINE
  context.lineCap = context.lineJoin = 'round'
  context.beginPath()
  if (points.length === 1) {
    context.arc(...points[0], LINE / 2, 0, 2 * Math.PI)
    return context.fill()
  }
  context.moveTo(...(from > 0 ? middle(points[from - 1], points[from]) : points[0]))
  for (let i = Math.max(1, from); i < points.length - 1; i++) context.quadraticCurveTo(...points[i], ...middle(points[i], points[i + 1]))
  if (finished) context.lineTo(...points[points.length - 1])
  else if (points.length === 2) context.lineTo(...middle(points[0], points[1]))
  context.stroke()
}

export function createDrawing(canvas: HTMLCanvasElement) {
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
  const context = canvas.getContext('2d')!
  const hint = $('#draw-hint')
  const save = $<HTMLButtonElement>('#draw-save')
  const swatches = [...document.querySelectorAll<HTMLButtonElement>('[data-color]')]

  let strokes: Stroke[] = []
  let cleared: Stroke[] = [] // o que o último "limpar" tirou, para o "desfazer" trazer de volta
  let current: Stroke | null = null
  let lost = false
  let color = COLORS[0]
  let width = 0
  let height = 0
  let scale = 1

  const local = (x: number, y: number): Point => [(x - width / 2) / scale, (y - height / 2) / scale]

  function place(target: CanvasRenderingContext2D, ratio: number) {
    target.setTransform(ratio * scale, 0, 0, ratio * scale, (ratio * width) / 2, (ratio * height) / 2)
  }

  function changed() {
    hint.hidden = strokes.length > 0
    save.disabled = !strokes.length
  }

  function redraw() {
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, canvas.width, canvas.height)
    place(context, canvas.width / width)
    for (const stroke of strokes) trace(context, stroke)
    changed()
  }

  function end() {
    if (current && current.points.length > 1) {
      // o traço ao vivo parava no meio do último trecho
      const [a, b] = current.points.slice(-2)
      trace(context, { color: current.color, points: [middle(a, b), b] })
    }
    current = null
    lost = false
  }

  /** Ajusta o canvas ao palco. Escondido (tamanho zero), não há o que fazer. */
  function fit() {
    if (!canvas.clientWidth) return
    end() // o mesmo cursor passa a apontar outro lugar: não ligar os dois
    width = canvas.clientWidth
    height = canvas.clientHeight
    const ratio = Math.min(devicePixelRatio, 2)
    canvas.width = width * ratio
    canvas.height = height * ratio
    let across = 0
    let down = 0
    for (const { points } of strokes) {
      for (const [x, y] of points) {
        across = Math.max(across, Math.abs(x))
        down = Math.max(down, Math.abs(y))
      }
    }
    scale = Math.min(1, width / 2 / across, height / 2 / down)
    redraw()
  }
  new ResizeObserver(fit).observe(canvas)

  swatches.forEach((button, i) =>
    button.addEventListener('click', () => {
      color = COLORS[i]
      canvas.parentElement!.style.setProperty('--ink', color)
      swatches.forEach((other) => other.setAttribute('aria-pressed', String(other === button)))
    }),
  )
  $('#draw-undo').addEventListener('click', () => {
    end()
    if (strokes.length) strokes.pop()
    else {
      strokes = cleared
      cleared = []
      return fit() // o palco pode ter mudado de tamanho desde o "limpar"
    }
    redraw()
  })
  $('#draw-clear').addEventListener('click', () => {
    end()
    if (!strokes.length) return
    cleared = strokes
    strokes = []
    scale = 1
    redraw()
  })

  /** Só o desenho e a assinatura do projeto, sobre o fundo da página: nada da câmera. */
  function picture() {
    const [ratio, margin, footer] = [2, 12, 48]
    const output = document.createElement('canvas')
    output.width = ratio * (width + 2 * margin)
    output.height = ratio * (height + 2 * margin + footer)
    const target = output.getContext('2d')!
    target.fillStyle = '#111821'
    target.fillRect(0, 0, output.width, output.height)
    place(target, ratio)
    target.translate(margin / scale, margin / scale)
    for (const stroke of strokes) trace(target, stroke)
    target.setTransform(ratio, 0, 0, ratio, 0, 0)
    target.fillStyle = '#9aa8bb'
    target.font = `500 12px ${FONT}`
    target.textAlign = 'right'
    target.fillText(`Hand Control, ${t('card.author')}`, width + margin, height + 2 * margin + 18)
    target.fillText(SITE, width + margin, height + 2 * margin + 36)
    return output
  }

  save.addEventListener('click', () => {
    end()
    picture().toBlob((blob) => {
      if (!blob) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = t('draw.file')
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    }, 'image/png')
  })

  changed()

  return {
    fit,
    /** Gesto de arrastar começou em (x, y), em px do palco. */
    start(x: number, y: number) {
      end()
      current = { color, points: [local(x, y)] }
      strokes.push(current)
      place(context, canvas.width / width)
      trace(context, current)
      changed()
    },
    move(x: number, y: number) {
      if (!current) return
      const next = local(x, y)
      const last = current.points[current.points.length - 1]
      const distance = Math.hypot(next[0] - last[0], next[1] - last[1])
      if (lost) {
        lost = false
        // Longe de onde sumiu: a caneta fica levantada até o gesto ser refeito.
        if (distance * scale > MAX_JUMP * Math.min(width, height)) return end()
      }
      if (distance * scale < MIN_STEP) return
      current.points.push(next)
      place(context, canvas.width / width)
      trace(context, current, Math.max(0, current.points.length - 2), false)
    },
    end,
    /** O rastreio se perdeu (ou o cursor vai saltar, ao recentralizar). */
    lose() {
      lost = current !== null
    },
  }
}
