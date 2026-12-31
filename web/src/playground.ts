import { createDrawing } from './draw.ts'
import { localized, t, type TextKey } from './i18n.ts'
import type { Pointer } from './pointer.ts'

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!

/** Quais elementos aparecem: tudo, só o de um passo do tutorial, o desafio ou nada. */
export type Scene = 'free' | 'move' | 'click' | 'right' | 'drag' | 'copy' | 'paste' | 'challenge' | 'draw' | 'none'
export type PlayEvent = 'hit' | 'right-hit' | 'miss' | 'select' | 'dragged' | 'copied' | 'pasted'

/** Área de teste: cursor virtual, alvos, peça arrastável e copiar/colar internos (não toca no sistema). */
export function createPlayground() {
  const stage = $('#stage')
  const game = $('.game')
  const cursor = $('#cursor')
  const target = $('#target')
  const piece = $('#piece')
  const dropZone = $('#drop')
  const source = $('#source')
  const paste = $('#paste')
  const log = $('#log')
  const score = $('#score')
  const tools = $('#draw-tools')
  const toolButtons = [...tools.querySelectorAll('button')]
  const drawing = createDrawing($<HTMLCanvasElement>('#ink'))
  let pressed: HTMLButtonElement | undefined // botão do desenho sob o cursor quando o arraste começou

  let x = 0
  let y = 0
  let hits = 0
  let copied = false
  let grabbed: { dx: number; dy: number } | null = null
  let scene: Scene = 'free'
  let rightTargets = true // falso no modo mão e no clique por permanência
  let listener: (event: PlayEvent) => void = () => {}

  const say = (message: TextKey) => localized(log, () => t(message))
  const emit = (event: PlayEvent) => listener(event)
  // Conta só as tarefas do modo atual, para o título do roteiro recolhido.
  const countTasks = () => {
    const other = document.body.dataset.mode === 'face' ? 'hand-only' : 'face-only'
    const tasks = [...document.querySelectorAll(`[data-task]:not(.${other})`)]
    $('#task-count').textContent = `${tasks.filter((task) => task.classList.contains('done')).length}/${tasks.length}`
  }
  const complete = (task: string) => {
    $(`[data-task="${task}"]`).classList.add('done')
    countTasks()
  }

  const isOver = (element: HTMLElement, margin = 0) => {
    const box = element.getBoundingClientRect()
    if (!box.width) return false // escondido nesta cena
    const area = stage.getBoundingClientRect()
    const px = area.left + x
    const py = area.top + y
    return px >= box.left - margin && px <= box.right + margin && py >= box.top - margin && py <= box.bottom + margin
  }

  // Margem pequena: o cursor por gestos é menos preciso que o mouse.
  const toolAt = () => toolButtons.find((button) => !button.disabled && isOver(button)) ?? toolButtons.find((button) => !button.disabled && isOver(button, 4))

  const between = (min: number, max: number) => min + Math.random() * (max - min)
  const placeTarget = () => {
    const right = scene === 'right' || (scene === 'free' && rightTargets && hits % 3 === 2)
    target.dataset.button = right ? 'right' : 'left'
    const label: TextKey = scene === 'move' ? 'target.here' : right ? 'target.right' : 'target.click'
    localized(target, () => t(label))
    // No tutorial o cartão ocupa o alto do palco; o alvo fica embaixo, longe do centro onde o cursor nasce.
    const left = scene === 'free' || scene === 'challenge' ? between(8, 70) : Math.random() < 0.5 ? between(8, 18) : between(60, 70)
    const top = scene === 'free' ? between(16, 32) : scene === 'challenge' ? between(18, 70) : between(58, 66)
    target.style.left = `${left}%`
    target.style.top = `${top}%`
  }

  const press = (button: 'left' | 'right') => {
    cursor.classList.remove('pulse')
    void cursor.offsetWidth // reinicia a animação
    cursor.classList.add('pulse')
    if (scene === 'draw') return void (button === 'left' && toolAt()?.click())
    if (scene === 'move' || scene === 'none') return
    if (isOver(target) && target.dataset.button === button) {
      score.textContent = String(++hits)
      complete(button === 'left' ? 'click' : 'right')
      say('log.hit')
      placeTarget()
      emit(button === 'left' ? 'hit' : 'right-hit')
    } else if (button === 'left' && isOver(source)) {
      source.classList.add('selected')
      say('log.selected')
      emit('select')
    } else {
      say(button === 'left' ? 'log.miss' : 'log.missRight')
      emit('miss')
    }
  }

  countTasks()

  const pointer = {
    move(nx: number, ny: number) {
      x = nx * stage.clientWidth
      y = ny * stage.clientHeight
      cursor.style.left = `${nx * 100}%`
      cursor.style.top = `${ny * 100}%`
      if (scene === 'draw') {
        const over = toolAt()
        for (const button of toolButtons) button.classList.toggle('hover', button === over)
        return drawing.move(x, y)
      }
      for (const element of [target, piece, source]) element.classList.toggle('hover', isOver(element))
      if (grabbed) {
        const within = (value: number, max: number) => Math.max(0, Math.min(value, max))
        piece.style.left = `${(within(x - grabbed.dx, stage.clientWidth - piece.offsetWidth) / stage.clientWidth) * 100}%`
        piece.style.top = `${(within(y - grabbed.dy, stage.clientHeight - piece.offsetHeight) / stage.clientHeight) * 100}%`
        dropZone.classList.toggle('hover', isOver(dropZone))
      }
    },
    down() {
      cursor.classList.add('held')
      if (scene === 'draw') {
        pressed = toolAt()
        return void (pressed || drawing.start(x, y))
      }
      if (!isOver(piece, 20)) return // margem: o cursor por gestos é menos preciso que o mouse
      const box = piece.getBoundingClientRect()
      const area = stage.getBoundingClientRect()
      grabbed = { dx: x - (box.left - area.left), dy: y - (box.top - area.top) }
      piece.classList.add('grabbed')
      say('log.grabbed')
    },
    up() {
      cursor.classList.remove('held')
      if (scene === 'draw') {
        drawing.end()
        // Um clique demorado vira arraste: soltando sobre o mesmo botão, vale como clique.
        if (pressed && pressed === toolAt()) pressed.click()
        pressed = undefined
        return
      }
      if (!grabbed) return
      grabbed = null
      piece.classList.remove('grabbed')
      dropZone.classList.remove('hover')
      const done = isOver(dropZone)
      dropZone.classList.toggle('done', done)
      say(done ? 'log.dropped' : 'log.droppedOut')
      if (done) {
        complete('drag')
        emit('dragged')
      }
    },
    click: () => press('left'),
    rightClick: () => press('right'),
    copy() {
      if (scene === 'draw') return
      if (!source.classList.contains('selected')) return void say('log.selectFirst')
      copied = true
      complete('copy')
      say('log.copied')
      emit('copied')
    },
    paste() {
      if (scene === 'draw') return
      if (!copied) return void say('log.nothing')
      localized(paste, () => t('game.source'))
      complete('paste')
      say('log.pasted')
      emit('pasted')
    },
  } satisfies Pointer

  return {
    ...pointer,
    on(next: (event: PlayEvent) => void) {
      listener = next
    },
    hovering: () => isOver(target),
    /** O rastreio se perdeu: o desenho não liga o ponto de antes a um distante. */
    lift: () => drawing.lose(),
    setRightTargets(enabled: boolean) {
      rightTargets = enabled
      if (scene === 'free') placeTarget()
    },
    /** Mostra só o que o momento pede, com peça, destino e textos no estado inicial. */
    show(next: Scene) {
      drawing.end()
      pressed = undefined
      scene = game.dataset.scene = next
      tools.hidden = next !== 'draw'
      stage.toggleAttribute('data-draw', next === 'draw')
      if (next === 'draw') drawing.fit()
      grabbed = null
      piece.removeAttribute('style')
      for (const element of [cursor, piece, dropZone, source]) element.classList.remove('held', 'grabbed', 'done', 'selected', 'hover')
      // no passo de colar o texto já foi copiado no passo anterior
      copied = next === 'paste'
      localized(paste, () => t('game.paste'))
      placeTarget()
    },
    reset() {
      hits = 0
      score.textContent = '0'
      document.querySelectorAll('[data-task]').forEach((task) => task.classList.remove('done'))
      countTasks()
      say('log.start')
      this.show('free')
      pointer.move(0.5, 0.5)
    },
  }
}

export type Playground = ReturnType<typeof createPlayground>
