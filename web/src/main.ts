import '@fontsource-variable/ibm-plex-sans'
import type { Calibration, Phase } from './calibration.ts'
import { createChallenge } from './challenge.ts'
import * as config from './config.ts'
import { DEMOS } from './demos.ts'
import { FaceController } from './face.ts'
import { onVideoFrames } from './frames.ts'
import { HandController, INDEX_FINGER_TIP } from './hand.ts'
import { initLanguage, localized, t, toggleLanguage, type TextKey } from './i18n.ts'
import { loadAssets } from './load.ts'
import { drawLandmarks } from './overlay.ts'
import { createPlayground } from './playground.ts'
import type { Gesture } from './pointer.ts'
import { cameraProblem, describe, inAppBrowser, type Problem } from './problems.ts'
import { createRoom, type Landmark } from './room.ts'
import { createSignal } from './signal.ts'
import { read, write } from './storage.ts'
import { createTutorial } from './tutorial.ts'
import { createFaceReader, createHandReader } from './vision.ts'
import './style.css'

type Mode = 'face' | 'hand'
type State = 'off' | 'loading' | 'on'

/** O que a interface precisa saber sobre um quadro processado. */
interface Frame {
  status: TextKey
  gesture: Gesture | null
  progress: number // quanto falta para o gesto disparar (0-1)
  mesh: Landmark[] | null
  eye: [number, number] | null // ponto rastreado, normalizado no quadro
  eyes?: { score: number; threshold: number; closed: boolean }[]
  calibration?: { phase: Phase | null; result: Calibration | null }
}

/** Um modo em execução: processa o quadro espelhado e desenha o ponto rastreado. */
interface Session {
  frame(context: CanvasRenderingContext2D, timestampMs: number): Frame
  recenter?(): void
  setDwell?(enabled: boolean): void
  setSensitivity(value: number): void
  togglePause?(): void
  calibrate?(): void
  cancelCalibration?(): void
  close(): void
}

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const GESTURE_LINGER_MS = 450 // um clique dura um quadro; a linha do guia fica acesa mais que isso

const playground = createPlayground()
// Guia e roteiro começam recolhidos no celular, para a área de teste ficar maior; ajustes, sempre.
const compact = matchMedia('(max-width: 800px), (max-height: 500px)')
const fold = () => document.querySelectorAll<HTMLDetailsElement>('.guide, .tasks').forEach((section) => (section.open = !compact.matches))
compact.addEventListener('change', fold)
fold()
const room = createRoom($<HTMLCanvasElement>('#room'))
const video = $<HTMLVideoElement>('#video')
const canvas = $<HTMLCanvasElement>('#preview')
const context = canvas.getContext('2d')!
const recenterButton = $<HTMLButtonElement>('#recenter')
const pauseButton = $<HTMLButtonElement>('#pause')
const status = $('#status')
const cursor = $('#cursor')
const signals = ['left', 'right'].map((side) => createSignal($<HTMLCanvasElement>(`#eye-${side}`), $(`#eye-${side}-value`)))
const calibrateButton = $<HTMLButtonElement>('#calibrate')
const stats = $('#stats')
const CALIBRATION_KEY = 'hand-control.eyes.v2' // v2: descarta as calibrações feitas com os limiares antigos
const DWELL_KEY = 'hand-control.dwell'

let mode: Mode = 'face'
let state: State = 'off'
let session: Session | null = null
let stream: MediaStream | null = null
let stopFrames: (() => void) | null = null
let generation = 0 // invalida um start() que ficou para trás
let litRow: HTMLElement | null = null
let litAt = 0
let audio: AudioContext | null = null
let phase: Phase | null = null
let frames = 0
let busyMs = 0
let statsAt = 0
let loading: AbortController | null = null
let missingSince: number | null = null
let phaseStartedAt = 0

const AWAY_AFTER_MS = 700
const INIT_TIMEOUT_MS = 30_000
const app = inAppBrowser()
const touch = matchMedia('(pointer: coarse)')

const tutorial = createTutorial({
  playground,
  dwell: () => dwellEnabled(),
  setDwell: (enabled) => applyDwell(enabled),
  calibrate: () => calibrate(),
  finished: (wantsChallenge) => wantsChallenge && startChallenge(),
})
const challenge = createChallenge({ playground, mode: () => mode, closed: () => {} })
playground.on((event) => {
  tutorial.event(event)
  challenge.event(event)
})
let presenting = false
let drawing = false

function startChallenge() {
  if (state !== 'on') return
  draw(false)
  tutorial.close()
  cancelCalibration()
  challenge.start()
}

function cancelCalibration() {
  session?.cancelCalibration?.()
  phase = null
  $('#calibration').hidden = true
  $('#stage').classList.remove('calibrating')
}

/** Tela limpa com a câmera e os pontos rastreados, para gravar. */
function present(next: boolean) {
  if (next === presenting || (next && state !== 'on')) return
  presenting = next
  document.body.dataset.view = next ? 'present' : ''
  tutorial.close()
  challenge.stop()
  cancelCalibration()
  if (!drawing) playground.show(next ? 'none' : 'free') // o desenho continua na apresentação
  if (next) $<HTMLButtonElement>('#exit-present').focus()
}

/** Área de teste vira uma folha em branco; o tutorial e o desafio saem da frente. */
function draw(next: boolean) {
  if (next === drawing || (next && state !== 'on')) return
  drawing = next
  document.body.toggleAttribute('data-drawing', next)
  if (next) {
    tutorial.close()
    challenge.stop()
    cancelCalibration()
  }
  playground.show(next ? 'draw' : presenting ? 'none' : 'free')
}

function recenter() {
  playground.lift() // o cursor salta para o centro
  session?.recenter?.()
}

function toggleMore(open: boolean) {
  $('#more').setAttribute('aria-expanded', String(open))
  $('#more-actions').classList.toggle('open', open)
}

function savedCalibration(): Calibration | null {
  try {
    return JSON.parse(read(CALIBRATION_KEY) ?? 'null')
  } catch {
    return null
  }
}

function beep(times: number) {
  if (!audio) return
  for (let i = 0; i < times; i++) {
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    volume.gain.value = 0.4
    tone.frequency.value = 900
    tone.connect(volume).connect(audio.destination)
    tone.start(audio.currentTime + i * 0.25)
    tone.stop(audio.currentTime + i * 0.25 + 0.15)
  }
}

function calibrate() {
  if (state !== 'on' || !session?.calibrate || presenting) return
  if (challenge.active) challenge.close()
  audio ??= new AudioContext() // criado a partir de um clique ou tecla, como o navegador exige
  audio.resume()
  phase = 'open'
  announce('open')
  session.calibrate()
}

/** Instrução grande da calibração, com desenho e contagem regressiva. */
function announce(next: 'open' | 'closed') {
  phaseStartedAt = performance.now()
  $('#calibration-demo').innerHTML = DEMOS[next === 'open' ? 'calibrate' : 'closed']
  localized($('#calibration h2'), () => t(`calibration.${next}.title`))
  localized($('#calibration p'), () => t(`calibration.${next}.text`))
}

function showCountdown(now: number) {
  const left = Math.max(0, config.CALIBRATION_SECONDS - (now - phaseStartedAt) / 1000)
  $<HTMLProgressElement>('#calibration-time').value = left / config.CALIBRATION_SECONDS
  $('#calibration-count').textContent = `${Math.ceil(left)} s`
}

function applyDwell(enabled: boolean) {
  $<HTMLInputElement>('#dwell').checked = enabled
  write(DWELL_KEY, enabled ? '1' : '')
  session?.setDwell?.(enabled)
  playground.setRightTargets(mode === 'face' && !enabled)
}
const dwellEnabled = () => !!read(DWELL_KEY)

const sensitivityKey = (which: Mode) => `hand-control.sensitivity.${which}`

/** Valor guardado, dentro da faixa do modo; qualquer outra coisa vale o padrão. */
function sensitivity(which: Mode) {
  const saved = Number(read(sensitivityKey(which)) || 1)
  const { min, max } = config.SENSITIVITY[which]
  return Number.isFinite(saved) ? Math.max(min, Math.min(max, saved)) : 1
}

function showSensitivity() {
  const slider = $<HTMLInputElement>('#sensitivity')
  const { min, max } = config.SENSITIVITY[mode]
  slider.min = String(min * 100)
  slider.max = String(max * 100)
  const value = sensitivity(mode)
  slider.value = String(Math.round(value * 100))
  $('#sensitivity-value').textContent = `${slider.value}%`
  $<HTMLButtonElement>('#sensitivity-reset').disabled = value === 1
  updateSettingsSummary()
}

function applySensitivity(value: number) {
  write(sensitivityKey(mode), String(value))
  session?.setSensitivity(value)
  showSensitivity()
}

function updateSettingsSummary() {
  const calibrated = !!savedCalibration()
  const face = mode === 'face'
  const percent = Math.round(sensitivity(mode) * 100)
  localized($('#settings-summary'), () =>
    [face && t(calibrated ? 'settings.calibrated' : 'settings.uncalibrated'), percent !== 100 && t('settings.sensitivity', percent)]
      .filter(Boolean)
      .join(', '),
  )
  localized($('#calibrate span'), () => t(calibrated ? 'actions.recalibrate' : 'actions.calibrate'))
}

function showCalibration({ phase: next, result }: NonNullable<Frame['calibration']>) {
  if (next === phase || next === null) return
  phase = next
  beep(next === 'closed' ? 1 : 2)
  if (next !== 'done') return announce(next)
  // De olhos fechados a pessoa não lê a tela: o fim também vibra e clareia tudo.
  navigator.vibrate?.([200, 100, 200])
  $('#flash').classList.remove('go')
  void $('#flash').offsetWidth
  $('#flash').classList.add('go')
  tutorial.calibrated(!!result)
  if (result) write(CALIBRATION_KEY, JSON.stringify(result))
  updateSettingsSummary()
  localized($('#log'), () => t(result ? 'calibration.done' : 'calibration.failed'))
}

function setState(next: State, message: TextKey) {
  state = document.body.dataset.state = next
  localized(status, () => t(message))
  recenterButton.disabled = pauseButton.disabled = calibrateButton.disabled = next !== 'on' || mode !== 'face'
  for (const id of ['#redo-tutorial', '#challenge', '#draw', '#present']) $<HTMLButtonElement>(id).disabled = next !== 'on'
}

function dot(x: number, y: number) {
  context.fillStyle = '#86b6ff'
  context.beginPath()
  context.arc(x, y, 6, 0, 2 * Math.PI)
  context.fill()
}

async function createSession(selected: Mode, model: Uint8Array): Promise<Session> {
  if (selected === 'face') {
    const reader = await createFaceReader(model)
    const controller = new FaceController(playground, savedCalibration())
    controller.dwell = dwellEnabled()
    controller.sensitivity = sensitivity(selected)
    return {
      frame(ctx, ms) {
        const reading = reader.read(ctx.canvas, ms)
        controller.update(reading, ms / 1000)
        if (reading) dot(reading.nose[0] * ctx.canvas.width, reading.nose[1] * ctx.canvas.height)
        const { status, gesture, progress, eyes } = controller
        const calibration = { phase: controller.calibrationPhase, result: controller.calibrationResult }
        return { status, gesture, progress, eyes, calibration, mesh: reader.mesh, eye: reading?.nose ?? null }
      },
      recenter: () => controller.recenter(),
      setDwell: (enabled) => (controller.dwell = enabled),
      setSensitivity: (value) => (controller.sensitivity = value),
      calibrate: () => controller.startCalibration(),
      cancelCalibration: () => controller.cancelCalibration(),
      togglePause() {
        controller.togglePause()
        pauseButton.setAttribute('aria-pressed', String(controller.paused))
      },
      close() {
        controller.shutdown()
        reader.close()
      },
    }
  }
  const reader = await createHandReader(model)
  const controller = new HandController(playground)
  controller.sensitivity = sensitivity(selected)
  return {
    setSensitivity: (value) => (controller.sensitivity = value),
    frame(ctx, ms) {
      const hand = reader.read(ctx.canvas, ms)
      const { width, height } = ctx.canvas
      controller.update(hand, width, height, ms / 1000)
      if (hand) dot(...hand[INDEX_FINGER_TIP])
      const { status, gesture, progress } = controller
      const tip = hand?.[INDEX_FINGER_TIP]
      return { status, gesture, progress, mesh: reader.mesh, eye: tip ? [tip[0] / width, tip[1] / height] : null }
    },
    close() {
      controller.shutdown()
      reader.close()
    },
  }
}

/** Retorno imediato: linha do guia acesa, anel de progresso no cursor, sinal dos olhos e calibração. */
function showFeedback({ status: text, gesture, progress, eyes, calibration }: Frame, now: number) {
  localized(status, () => t(text))
  cursor.style.setProperty('--progress', String(progress < 1 ? progress : 0))
  const row = gesture && document.querySelector<HTMLElement>(`.${mode}-only [data-gesture="${gesture}"]`)
  if (row) {
    if (row !== litRow) litRow?.classList.remove('active')
    litRow = row
    litAt = now
    row.classList.add('active')
    row.style.setProperty('--progress', String(progress))
  } else if (litRow && now - litAt > GESTURE_LINGER_MS) {
    litRow.classList.remove('active')
    litRow = null
  }
  eyes?.forEach(({ score, threshold, closed }, i) => signals[i].push(score, threshold, closed))
  if (calibration) showCalibration(calibration)
  const calibrating = !!calibration?.phase && calibration.phase !== 'done'
  $('#calibration').hidden = !calibrating
  $('#stage').classList.toggle('calibrating', calibrating)
  if (calibrating) showCountdown(now)
}

function tick() {
  if (!session || video.readyState < 2) return
  // No celular a câmera entrega o quadro em pé, e girar o aparelho troca a proporção.
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.parentElement!.style.setProperty('--video-ratio', `${video.videoWidth} / ${video.videoHeight}`)
  }
  context.save()
  context.scale(-1, 1)
  context.drawImage(video, -canvas.width, 0)
  context.restore()
  const now = performance.now()
  let frame: Frame
  try {
    frame = session.frame(context, now)
  } catch (error) {
    console.error(error)
    return fail('init')
  }
  frames++
  busyMs += performance.now() - now
  if (now - statsAt >= 1000) {
    if (statsAt) {
      const [fps, ms] = [Math.round((frames * 1000) / (now - statsAt)), Math.round(busyMs / frames)]
      localized(stats, () => t('stats.value', fps, ms))
    }
    frames = busyMs = 0
    statsAt = now
  }
  room.track(frame.mesh, frame.eye, frame.gesture !== null && frame.gesture !== 'move', canvas.width / canvas.height)
  showFeedback(frame, now)
  if (presenting) {
    if (frame.mesh) drawLandmarks(context, frame.mesh, mode, frame.gesture !== null && frame.gesture !== 'move')
    localized($('#caption'), () => t(frame.status))
  }
  if (frame.eye === null) playground.lift()
  tutorial.frame(now)
  showAway(frame.eye === null, now)
}

/** Aviso no palco quando o rosto ou a mão sai do quadro. */
function showAway(missing: boolean, now: number) {
  missingSince = missing ? (missingSince ?? now) : null
  const warning = $('#away')
  warning.hidden = missingSince === null || now - missingSince < AWAY_AFTER_MS
  const where = mode
  localized(warning, () => t(`away.${where}`))
}

function stop(message: TextKey = 'state.off') {
  generation++
  draw(false)
  present(false)
  tutorial.close()
  challenge.stop()
  toggleMore(false)
  $('#stage').classList.remove('calibrating')
  loading?.abort()
  loading = null
  stopFrames?.()
  stopFrames = null
  session?.close()
  session = null
  stream?.getTracks().forEach((track) => track.stop())
  stream = null
  context.clearRect(0, 0, canvas.width, canvas.height)
  room.track(null, null, false)
  canvas.parentElement!.style.removeProperty('--video-ratio')
  litRow?.classList.remove('active')
  litRow = null
  cursor.style.setProperty('--progress', '0')
  signals.forEach((signal) => signal.clear())
  $('#calibration').hidden = true
  localized(stats, () => t('stats.none'))
  missingSince = null
  $('#away').hidden = true
  $('#loading').hidden = true
  statsAt = frames = busyMs = 0
  phase = null
  pauseButton.setAttribute('aria-pressed', 'false')
  setState('off', message)
}

function clearProblem() {
  localized($('#error'), () => '')
  localized($('#copy-link'), () => t('intro.copyLink'))
  localized($('#start'), () => t('intro.start'))
  $('#copy-link').hidden = true
  $('.intro').classList.remove('problem')
  $('#inapp').hidden = !app
  $('#copy-link').hidden = !app
}

/** Desliga tudo e explica o que houve. */
function fail(problem: Problem) {
  const { status: label, message } = describe(problem, touch.matches, app)
  stop(label)
  localized($('#error'), message)
  $('#copy-link').hidden = !(app && (problem === 'denied' || problem === 'unsupported'))
  $('#inapp').hidden = true // o erro já explica o que fazer
  $('.intro').classList.add('problem') // abre espaço: sai a apresentação, fica o que fazer
  localized($('#start'), () => t('intro.retry'))
}

function showProgress(label: () => string, fraction: number | null) {
  $('#loading').hidden = false
  const bar = $<HTMLProgressElement>('#progress')
  if (fraction === null) bar.removeAttribute('value')
  else bar.value = fraction
  localized($('#progress-label'), label)
}

/** Cria a sessão com limite de tempo; uma que chegue atrasada é fechada. */
function createSessionInTime(selected: Mode, model: Uint8Array) {
  const creating = createSession(selected, model)
  return new Promise<Session>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Tempo esgotado ao iniciar o reconhecimento'))
      creating.then((late) => late.close(), () => {})
    }, INIT_TIMEOUT_MS)
    creating.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

async function start() {
  if (state !== 'off') return // um segundo clique ou Enter não pode abrir outra câmera
  const current = ++generation
  const abort = (loading = new AbortController())
  let step: 'camera' | 'download' | 'init' = 'camera'
  clearProblem()
  setState('loading', 'state.permission')
  showProgress(() => t('loading.permission'), null)
  try {
    if (!navigator.mediaDevices?.getUserMedia) return fail('unsupported')
    const media = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' } })
    // Desligado enquanto esperava: a câmera que chegou agora não pode ficar ligada.
    if (current !== generation) return media.getTracks().forEach((track) => track.stop())
    stream = media
    media.getVideoTracks()[0].addEventListener('ended', () => stream === media && fail('interrupted'))
    video.srcObject = media
    await video.play()
    if (current !== generation) return
    step = 'download'
    setState('loading', 'state.model')
    showProgress(() => t('loading.download', 0), 0)
    const model = await loadAssets(
      mode,
      (fraction) => current === generation && showProgress(() => t('loading.download', Math.floor(fraction * 100)), fraction),
      abort.signal,
    )
    if (current !== generation) return
    step = 'init'
    showProgress(() => t('loading.preparing'), null)
    const created = await createSessionInTime(mode, model)
    if (current !== generation) return created.close()
    session = created
    loading = null
    $('#loading').hidden = true
    setState('on', 'state.on')
    playground.reset()
    playground.setRightTargets(mode === 'face' && !dwellEnabled())
    if (!tutorial.seen(mode)) tutorial.start(mode)
    stopFrames = onVideoFrames(video, tick)
  } catch (error) {
    if (current !== generation) return
    console.error(error)
    fail(step === 'camera' ? cameraProblem(error) : step === 'download' ? 'model' : 'init')
  }
}

async function copyLink() {
  const button = $('#copy-link')
  try {
    await navigator.clipboard.writeText(location.href)
    localized(button, () => t('intro.linkCopied'))
  } catch {
    localized(button, () => location.href) // sem permissão de cópia: mostra para copiar à mão
  }
}

$('#copy-link').addEventListener('click', copyLink)
initLanguage()
if (app) localized($('#inapp p'), () => t('intro.inapp', app))
$('#lang').addEventListener('click', toggleLanguage)
clearProblem()
showSensitivity()
$<HTMLInputElement>('#sensitivity').addEventListener('input', (event) => applySensitivity(Number((event.target as HTMLInputElement).value) / 100))
$('#sensitivity-reset').addEventListener('click', () => {
  applySensitivity(1)
  $('#sensitivity').focus() // o botão fica desabilitado e perderia o foco
})
$('#start').addEventListener('click', start)
$('#redo-tutorial').addEventListener('click', () => {
  draw(false)
  challenge.stop()
  cancelCalibration()
  tutorial.start(mode)
})
$('#challenge').addEventListener('click', startChallenge)
$('#draw').addEventListener('click', () => draw(true))
$('#draw-close').addEventListener('click', () => draw(false))
$('#present').addEventListener('click', () => present(true))
$('#exit-present').addEventListener('click', () => present(false))
$('#more').addEventListener('click', () => toggleMore($('#more').getAttribute('aria-expanded') !== 'true'))
$('#more-actions').addEventListener('click', () => toggleMore(false))
$<HTMLInputElement>('#dwell').addEventListener('change', (event) => {
  applyDwell((event.target as HTMLInputElement).checked)
  if (tutorial.active) tutorial.start(mode)
  else if (challenge.active) challenge.start()
})
$<HTMLInputElement>('#dwell').checked = dwellEnabled()
$('#stop').addEventListener('click', () => stop())
recenterButton.addEventListener('click', recenter)
pauseButton.addEventListener('click', () => session?.togglePause?.())
calibrateButton.addEventListener('click', calibrate)

document.querySelectorAll<HTMLInputElement>('input[name=mode]').forEach((input) =>
  input.addEventListener('change', () => {
    mode = document.body.dataset.mode = input.value as Mode
    const running = state !== 'off'
    stop()
    clearProblem()
    showSensitivity()
    room.setFigure(mode)
    playground.reset()
    if (running) start()
  }),
)

document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  const key = event.key.toLowerCase()
  if (key === 'c') recenter()
  if (key === 'p') session?.togglePause?.()
  if (key === 'k') calibrate()
  if (key === 'escape' && state !== 'off') {
    if (presenting) present(false)
    else if (drawing) draw(false)
    else if (challenge.active) challenge.close() // Esc fecha o resultado antes de desligar a câmera
    else stop()
  }
})
