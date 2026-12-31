/** Tutorial no palco: um gesto por vez, avançando só quando a pessoa acerta. */
import { DEMOS, type Demo } from './demos.ts'
import { localized, t, type TextKey } from './i18n.ts'
import type { PlayEvent, Playground, Scene } from './playground.ts'
import { read, write } from './storage.ts'

type Mode = 'face' | 'hand'

interface Step {
  scene: Scene
  demo: Demo
  title: TextKey
  text: TextKey
  done?: PlayEvent
  calibrate?: boolean
}

const MOVE_HOLD_MS = 450
const CELEBRATE_MS = 900

/** Título e texto de cada passo saem das chaves step.<nome>. */
type Name = 'point' | 'pinch' | 'hold' | 'fist' | 'palm' | 'move' | 'copy' | 'dwell' | 'paste' | 'calibrate' | 'click' | 'right' | 'drag'

const step = (name: Name, scene: Scene, demo: Demo, done?: PlayEvent): Step => ({
  scene,
  demo,
  title: `step.${name}.title`,
  text: `step.${name}.text`,
  done,
})

function steps(mode: Mode, dwell: boolean): Step[] {
  if (mode === 'hand') {
    return [
      step('point', 'move', 'point'),
      step('pinch', 'click', 'pinch', 'hit'),
      step('hold', 'drag', 'hold', 'dragged'),
      step('fist', 'copy', 'fist', 'copied'),
      step('palm', 'paste', 'palm', 'pasted'),
    ]
  }
  const move = step('move', 'move', 'move')
  const copy = step('copy', 'copy', 'copy', 'copied')
  if (dwell) return [move, step('dwell', 'click', 'dwell', 'hit'), copy]
  return [
    move,
    { ...step('calibrate', 'none', 'calibrate'), calibrate: true },
    step('click', 'click', 'click', 'hit'),
    step('right', 'right', 'right', 'right-hit'),
    step('drag', 'drag', 'drag', 'dragged'),
    copy,
    step('paste', 'paste', 'paste', 'pasted'),
  ]
}

interface Options {
  playground: Playground
  dwell(): boolean
  setDwell(enabled: boolean): void
  calibrate(): void
  /** `challenge` é true quando a pessoa pede o desafio no fim. */
  finished(challenge: boolean): void
}

export function createTutorial({ playground, dwell, setDwell, calibrate, finished }: Options) {
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
  const card = $('#tutorial')
  const feedback = $('#tutorial-feedback')
  const primary = $<HTMLButtonElement>('#tutorial-primary')
  const alternative = $<HTMLButtonElement>('#tutorial-alt')
  const skipStep = $<HTMLButtonElement>('#tutorial-next')
  const skipAll = $<HTMLButtonElement>('#tutorial-skip')

  let mode: Mode = 'face'
  let list: Step[] = []
  let index = 0
  let active = false
  let hoverSince: number | null = null
  let advance = 0

  const key = (which: Mode) => `hand-control.tutorial.${which}`

  const say = (message: TextKey | null) => localized(feedback, () => (message ? t(message) : ''))

  function render() {
    clearTimeout(advance)
    advance = 0
    hoverSince = null
    const step = list[index]
    if (!step) write(key(mode), 'done') // chegou ao fim: não volta sozinho, por qualquer saída
    playground.show(step?.scene ?? 'none')
    card.classList.remove('success')
    card.dataset.step = step?.calibrate ? 'calibrate' : ''
    $('#tutorial-demo').innerHTML = DEMOS[step?.demo ?? 'done'] // desenhos fixos, sem dados de fora
    const [number, total] = [index + 1, list.length]
    localized($('#tutorial-count'), () => (step ? t('tutorial.count', number, total) : t('tutorial.finished')))
    localized($('#tutorial-title'), () => t(step?.title ?? 'tutorial.done.title'))
    localized($('#tutorial-text'), () => t(step?.text ?? 'tutorial.done.text'))
    say(null)
    primary.hidden = !!step && !step.calibrate
    localized(primary, () => t(step ? 'tutorial.startCalibration' : 'tutorial.challenge'))
    const offerDwell = mode === 'face' && !dwell() && !!step && (!!step.calibrate || step.done === 'hit')
    alternative.hidden = !!step && !offerDwell
    localized(alternative, () => t(step ? 'tutorial.noWink' : 'tutorial.explore'))
    skipStep.hidden = !step
    skipAll.hidden = !step
  }

  function next() {
    index++
    render()
  }

  function succeed(message: TextKey = 'tutorial.success') {
    if (advance) return
    card.classList.add('success')
    say(message)
    advance = window.setTimeout(next, CELEBRATE_MS)
  }

  function close() {
    clearTimeout(advance)
    active = false
    card.hidden = true
  }

  function finish(challenge: boolean) {
    write(key(mode), 'done')
    close()
    playground.show('free')
    finished(challenge)
  }

  primary.addEventListener('click', () => (index < list.length ? calibrate() : finish(true)))
  alternative.addEventListener('click', () => {
    if (index >= list.length) return finish(false)
    setDwell(true)
    list = steps(mode, true)
    index = 1 // o movimento já foi feito
    render()
  })
  skipStep.addEventListener('click', next)
  skipAll.addEventListener('click', () => finish(false))

  return {
    get active() {
      return active
    },
    seen: (which: Mode) => read(key(which)) === 'done',
    start(which: Mode) {
      mode = which
      list = steps(which, dwell())
      index = 0
      active = true
      card.hidden = false
      render()
    },
    /** Fecha sem marcar como concluído (câmera desligada no meio). */
    close,
    event(event: PlayEvent) {
      if (!active) return
      const step = list[index]
      if (event === step?.done) succeed()
      else if (event === 'select') say(`tutorial.selected.${mode}`)
      else if (event === 'miss') say('tutorial.miss')
    },
    /** A cada quadro: o passo de movimento termina quando o cursor para sobre o alvo. */
    frame(now: number) {
      if (!active || list[index]?.scene !== 'move') return
      hoverSince = playground.hovering() ? (hoverSince ?? now) : null
      if (hoverSince !== null && now - hoverSince >= MOVE_HOLD_MS) succeed()
    },
    calibrated(ok: boolean) {
      if (!active || !list[index]?.calibrate) return
      if (ok) return succeed('calibration.done')
      say('tutorial.calibrationFailed')
      localized(primary, () => t('tutorial.again'))
    },
  }
}
