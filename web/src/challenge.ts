/** Desafio de 30 segundos: alvos em sequência, precisão e um cartão de resultado gerado no navegador. */
import { localized, onLanguage, t } from './i18n.ts'
import type { PlayEvent, Playground } from './playground.ts'

export interface Result {
  hits: number
  misses: number
  mode: 'face' | 'hand'
}

const SECONDS = 30
export const SITE = 'hand-control-mu.vercel.app'
export const FONT = "'IBM Plex Sans Variable', system-ui, sans-serif"

export const accuracy = ({ hits, misses }: Result) => (hits + misses ? Math.round((100 * hits) / (hits + misses)) : 0)
export const perTarget = ({ hits }: Result) => (hits ? t('card.seconds', SECONDS / hits) : t('card.noHits'))

/** Cartão quadrado para publicar. Só desenho e números: nada da câmera. */
export function drawCard(canvas: HTMLCanvasElement, result: Result) {
  const size = 1080
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  context.fillStyle = '#111821'
  context.fillRect(0, 0, size, size)

  context.strokeStyle = 'rgba(125, 156, 196, 0.22)'
  context.lineWidth = 2
  context.beginPath()
  for (const depth of [0, 0.2, 0.36, 0.48]) {
    const inset = (depth * size) / 2
    context.rect(inset, inset, size - 2 * inset, size - 2 * inset)
  }
  for (let i = 0; i <= 8; i++) {
    const at = (i * size) / 8
    for (const [x, y] of [[at, 0], [at, size], [0, at], [size, at]]) {
      context.moveTo(x, y)
      context.lineTo(x + (size / 2 - x) * 0.48, y + (size / 2 - y) * 0.48)
    }
  }
  context.stroke()

  context.fillStyle = 'rgba(24, 33, 45, 0.94)'
  context.strokeStyle = '#2e3b4d'
  context.beginPath()
  context.roundRect(90, 90, size - 180, size - 180, 24)
  context.fill()
  context.stroke()

  const text = (value: string, y: number, pixels: number, color = '#e6ebf2', weight = 500, x = size / 2) => {
    context.fillStyle = color
    context.font = `${weight} ${pixels}px ${FONT}`
    context.textAlign = 'center'
    context.fillText(value, x, y)
  }
  text('Hand Control', 190, 46, '#e6ebf2', 600)
  text(t('card.title', SECONDS, result.mode), 248, 34, '#9aa8bb')
  text(String(result.hits), 570, 300, '#86b6ff', 600)
  text(t('card.hits', result.hits), 640, 40)
  text(`${accuracy(result)}%`, 780, 64, '#e6ebf2', 600, 340)
  text(t('card.accuracy'), 825, 30, '#9aa8bb', 500, 340)
  text(perTarget(result), 780, 64, '#e6ebf2', 600, 740)
  text(t('card.perTarget'), 825, 30, '#9aa8bb', 500, 740)
  text(t('card.beat', SITE), 920, 34, '#e8b86d')
  text(t('card.author'), 965, 26, '#9aa8bb')
}

interface Options {
  playground: Playground
  mode(): 'face' | 'hand'
  closed(): void
}

export function createChallenge({ playground, mode, closed }: Options) {
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
  const hud = $('#challenge-hud')
  const count = $('#countdown')
  const panel = $('#result')
  // Desenhado fora da tela e mostrado como imagem, que dá para salvar segurando o dedo.
  const card = document.createElement('canvas')
  const preview = $<HTMLImageElement>('#result-card')
  const share = $<HTMLButtonElement>('#share')

  let result: Result = { hits: 0, misses: 0, mode: 'face' }
  let running = false
  let active = false
  let frame = 0
  let began = 0

  const file = () =>
    new Promise<File>((resolve, reject) =>
      card.toBlob((blob) => (blob ? resolve(new File([blob], t('result.file'), { type: 'image/png' })) : reject(new Error('Sem imagem'))), 'image/png'),
    )

  function update() {
    $('#challenge-hits').textContent = String(result.hits)
    $('#challenge-accuracy').textContent = `${accuracy(result)}%`
  }

  function stop() {
    cancelAnimationFrame(frame)
    running = active = false
    hud.hidden = count.hidden = panel.hidden = true
  }

  function renderCard() {
    drawCard(card, result)
    preview.src = card.toDataURL('image/png')
  }
  onLanguage(() => {
    if (!panel.hidden) renderCard()
  })

  async function finish() {
    stop()
    active = true
    playground.show('none')
    await document.fonts.load(`600 40px ${FONT}`).catch(() => [])
    if (!active) return // fechado enquanto a fonte carregava
    renderCard()
    localized(preview, () => t('result.alt', result.hits, accuracy(result), perTarget(result)), 'alt')
    localized(share, () => t('result.share'))
    $('#save-hint').hidden = !matchMedia('(pointer: coarse)').matches
    share.hidden = !navigator.canShare?.({ files: [new File([], 'a.png', { type: 'image/png' })] })
    panel.hidden = false
    $<HTMLButtonElement>('#again').focus({ preventScroll: true })
  }

  function tick() {
    const elapsed = (performance.now() - began) / 1000
    if (!running) {
      const left = Math.ceil(3 - elapsed)
      if (left > 0) count.textContent = String(left)
      else {
        running = true
        began = performance.now()
        count.hidden = true
        hud.hidden = false
        playground.show('challenge')
      }
    } else {
      if (elapsed >= SECONDS) return void finish()
      $('#challenge-time').textContent = `${Math.ceil(SECONDS - elapsed)} s`
    }
    frame = requestAnimationFrame(tick)
  }

  function start() {
    stop()
    active = true
    result = { hits: 0, misses: 0, mode: mode() }
    update()
    $('#challenge-time').textContent = `${SECONDS} s`
    playground.show('none')
    count.textContent = '3'
    count.hidden = false
    began = performance.now()
    frame = requestAnimationFrame(tick)
  }

  function close() {
    stop()
    playground.show('free')
    closed()
  }

  $('#again').addEventListener('click', start)
  $('#result-close').addEventListener('click', close)
  $('#challenge-quit').addEventListener('click', close)
  $('#download').addEventListener('click', async () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(await file())
    link.download = t('result.file')
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  })
  share.addEventListener('click', async () => {
    try {
      await navigator.share({ files: [await file()], text: t('result.shareText', result.hits, SECONDS, `https://${SITE}`) })
    } catch (error) {
      // fechar a folha de compartilhamento não é erro
      if (!(error instanceof Error && error.name === 'AbortError')) localized(share, () => t('result.shareFailed'))
    }
  })

  return {
    get active() {
      return active
    },
    start,
    stop,
    close,
    event(event: PlayEvent) {
      if (!running) return
      if (event === 'hit') result.hits++
      else if (event === 'miss') result.misses++
      else return
      update()
    },
  }
}
