/** Tutorial no palco: um gesto por vez, avançando só quando a pessoa acerta. */
import { DEMOS, type Demo } from './demos.ts'
import type { PlayEvent, Playground, Scene } from './playground.ts'
import { read, write } from './storage.ts'

type Mode = 'face' | 'hand'

interface Step {
  scene: Scene
  demo: Demo
  title: string
  text: string
  done?: PlayEvent
  calibrate?: boolean
}

const MOVE_HOLD_MS = 450
const CELEBRATE_MS = 900

function steps(mode: Mode, dwell: boolean): Step[] {
  if (mode === 'hand') {
    return [
      { scene: 'move', demo: 'point', title: 'Mova o indicador', text: 'Mostre a mão e leve o cursor até o alvo apontando.' },
      { scene: 'click', demo: 'pinch', title: 'Clique com o polegar', text: 'Aponte com o polegar aberto, em L. Recolha o polegar e abra de novo.', done: 'hit' },
      { scene: 'drag', demo: 'hold', title: 'Arraste o objeto', text: 'Sobre o objeto, mantenha o polegar recolhido, leve até o destino e abra o polegar.', done: 'dragged' },
      { scene: 'copy', demo: 'fist', title: 'Selecione e copie', text: 'Clique no texto. Depois feche a mão por um instante.', done: 'copied' },
      { scene: 'paste', demo: 'palm', title: 'Cole o texto', text: 'Abra a mão, com todos os dedos, e segure por um segundo.', done: 'pasted' },
    ]
  }
  const move: Step = { scene: 'move', demo: 'move', title: 'Mova a cabeça', text: 'O nariz é o cursor. Leve até o alvo com movimentos curtos.' }
  const copy: Step = { scene: 'copy', demo: 'copy', title: 'Selecione e copie', text: 'Clique no texto. Depois levante as sobrancelhas e segure.', done: 'copied' }
  if (dwell) {
    return [move, { scene: 'click', demo: 'dwell', title: 'Clique parando', text: 'Deixe o cursor parado sobre o alvo até o anel completar.', done: 'hit' }, copy]
  }
  const paste: Step = { scene: 'paste', demo: 'paste', title: 'Cole o texto', text: 'Feche o olho direito, abra a boca e segure por um instante.', done: 'pasted' }
  return [
    move,
    { scene: 'none', demo: 'calibrate', title: 'Calibre os olhos', text: 'São 6 segundos: primeiro olhos abertos, depois fechados. A tela avisa cada troca.', calibrate: true },
    { scene: 'click', demo: 'click', title: 'Clique com o olho esquerdo', text: 'Sobre o alvo, feche o olho esquerdo por meio segundo e abra. Piscada rápida não conta.', done: 'hit' },
    { scene: 'right', demo: 'right', title: 'Clique direito', text: 'Sobre o alvo âmbar, feche o olho direito por meio segundo e abra.', done: 'right-hit' },
    { scene: 'drag', demo: 'drag', title: 'Arraste o objeto', text: 'Sobre o objeto, mantenha o olho esquerdo fechado, leve até o destino e abra.', done: 'dragged' },
    copy,
    paste,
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
    $('#tutorial-count').textContent = step ? `Gesto ${index + 1} de ${list.length}` : 'Tutorial concluído'
    $('#tutorial-title').textContent = step?.title ?? 'Pronto, é com você'
    $('#tutorial-text').textContent = step?.text ?? 'Teste a velocidade no desafio ou explore a área livre.'
    feedback.textContent = ''
    primary.hidden = !!step && !step.calibrate
    primary.textContent = step ? 'Começar calibração' : 'Desafio de 30 s'
    const offerDwell = mode === 'face' && !dwell() && !!step && (!!step.calibrate || step.done === 'hit')
    alternative.hidden = !!step && !offerDwell
    alternative.textContent = step ? 'Não consigo piscar um olho só' : 'Explorar livre'
    skipStep.hidden = !step
    skipAll.hidden = !step
  }

  function next() {
    index++
    render()
  }

  function succeed(message = 'Isso!') {
    if (advance) return
    card.classList.add('success')
    feedback.textContent = message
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
      else if (event === 'select') feedback.textContent = mode === 'face' ? 'Selecionado. Agora as sobrancelhas.' : 'Selecionado. Agora feche a mão.'
      else if (event === 'miss') feedback.textContent = 'Quase. Leve o cursor para cima do alvo.'
    },
    /** A cada quadro: o passo de movimento termina quando o cursor para sobre o alvo. */
    frame(now: number) {
      if (!active || list[index]?.scene !== 'move') return
      hoverSince = playground.hovering() ? (hoverSince ?? now) : null
      if (hoverSince !== null && now - hoverSince >= MOVE_HOLD_MS) succeed()
    },
    calibrated(ok: boolean) {
      if (!active || !list[index]?.calibrate) return
      if (ok) return succeed('Olhos calibrados.')
      feedback.textContent = 'Não deu para distinguir aberto de fechado. Ilumine o rosto e tente de novo.'
      primary.textContent = 'Calibrar de novo'
    },
  }
}
