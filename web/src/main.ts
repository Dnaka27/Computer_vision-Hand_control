import '@fontsource-variable/lexend'
import { FaceController } from './face.ts'
import { HandController, INDEX_FINGER_TIP } from './hand.ts'
import { createPlayground } from './playground.ts'
import type { Gesture } from './pointer.ts'
import { createRoom, type Landmark } from './room.ts'
import { createFaceReader, createHandReader } from './vision.ts'
import './style.css'

type Mode = 'face' | 'hand'
type State = 'off' | 'loading' | 'on'

/** O que a interface precisa saber sobre um quadro processado. */
interface Frame {
  status: string
  gesture: Gesture | null
  progress: number // quanto falta para o gesto disparar (0-1)
  mesh: Landmark[] | null
  eye: [number, number] | null // ponto rastreado, normalizado no quadro
  eyes?: { level: number; closed: boolean }[]
}

/** Um modo em execução: processa o quadro espelhado e desenha o ponto rastreado. */
interface Session {
  frame(context: CanvasRenderingContext2D, timestampMs: number): Frame
  recenter?(): void
  togglePause?(): void
  close(): void
}

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const GESTURE_LINGER_MS = 450 // um clique dura um quadro; a linha do guia fica acesa mais que isso

const playground = createPlayground()
const room = createRoom($<HTMLCanvasElement>('#room'))
const video = $<HTMLVideoElement>('#video')
const canvas = $<HTMLCanvasElement>('#preview')
const context = canvas.getContext('2d')!
const recenterButton = $<HTMLButtonElement>('#recenter')
const pauseButton = $<HTMLButtonElement>('#pause')
const status = $('#status')
const cursor = $('#cursor')
const meters = [$('#eye-left'), $('#eye-right')]

let mode: Mode = 'face'
let state: State = 'off'
let session: Session | null = null
let stream: MediaStream | null = null
let loop = 0
let lastFrame = -1
let generation = 0 // invalida um start() que ficou para trás
let litRow: HTMLElement | null = null
let litAt = 0

function setState(next: State, message: string) {
  state = document.body.dataset.state = next
  status.textContent = message
  recenterButton.disabled = pauseButton.disabled = next !== 'on' || mode !== 'face'
}

function dot(x: number, y: number) {
  context.fillStyle = '#ffd23f'
  context.beginPath()
  context.arc(x, y, 9, 0, 2 * Math.PI)
  context.fill()
}

async function createSession(selected: Mode): Promise<Session> {
  if (selected === 'face') {
    const reader = await createFaceReader()
    const controller = new FaceController(playground)
    return {
      frame(ctx, ms) {
        const reading = reader.read(ctx.canvas, ms)
        controller.update(reading, ms / 1000)
        if (reading) dot(reading.nose[0] * ctx.canvas.width, reading.nose[1] * ctx.canvas.height)
        const { status, gesture, progress, eyes } = controller
        return { status, gesture, progress, eyes, mesh: reader.mesh, eye: reading?.nose ?? null }
      },
      recenter: () => controller.recenter(),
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
  const reader = await createHandReader()
  const controller = new HandController(playground)
  return {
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

/** Retorno imediato: linha do guia acesa, anel de progresso no cursor e medidores dos olhos. */
function showFeedback({ status: text, gesture, progress, eyes }: Frame, now: number) {
  if (status.textContent !== text) status.textContent = text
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
  eyes?.forEach(({ level, closed }, i) => {
    meters[i].style.setProperty('--level', String(level))
    meters[i].classList.toggle('closed', closed)
  })
}

function tick() {
  loop = requestAnimationFrame(tick)
  if (!session || video.readyState < 2 || video.currentTime === lastFrame) return
  lastFrame = video.currentTime
  if (canvas.width !== video.videoWidth) {
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
  }
  context.save()
  context.scale(-1, 1)
  context.drawImage(video, -canvas.width, 0)
  context.restore()
  const now = performance.now()
  const frame = session.frame(context, now)
  room.track(frame.mesh, frame.eye, frame.gesture !== null && frame.gesture !== 'move')
  showFeedback(frame, now)
}

function stop(message = 'Câmera desligada') {
  generation++
  cancelAnimationFrame(loop)
  session?.close()
  session = null
  stream?.getTracks().forEach((track) => track.stop())
  stream = null
  context.clearRect(0, 0, canvas.width, canvas.height)
  room.track(null, null, false)
  litRow?.classList.remove('active')
  litRow = null
  cursor.style.setProperty('--progress', '0')
  meters.forEach((meter) => meter.style.setProperty('--level', '0'))
  pauseButton.setAttribute('aria-pressed', 'false')
  setState('off', message)
}

async function start() {
  const current = ++generation
  $('#error').textContent = ''
  try {
    setState('loading', 'Aguardando a permissão da câmera')
    const media = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' } })
    if (current !== generation) return media.getTracks().forEach((track) => track.stop())
    stream = media
    video.srcObject = media
    await video.play()
    setState('loading', 'Carregando o modelo')
    const created = await createSession(mode)
    if (current !== generation) return created.close()
    session = created
    setState('on', 'Câmera ligada')
    playground.reset()
    tick()
  } catch (error) {
    if (current !== generation) return
    console.error(error)
    const denied = error instanceof DOMException && error.name === 'NotAllowedError'
    stop(denied ? 'Câmera bloqueada' : 'Falha ao iniciar')
    $('#error').textContent = denied
      ? 'O navegador bloqueou a câmera. Libere o acesso no ícone ao lado do endereço e tente de novo.'
      : 'Não foi possível abrir a câmera ou baixar o modelo. Feche outros programas que usam a câmera, confira a conexão e tente de novo.'
  }
}

$('#start').addEventListener('click', start)
$('#stop').addEventListener('click', () => stop())
recenterButton.addEventListener('click', () => session?.recenter?.())
pauseButton.addEventListener('click', () => session?.togglePause?.())

document.querySelectorAll<HTMLInputElement>('input[name=mode]').forEach((input) =>
  input.addEventListener('change', () => {
    mode = document.body.dataset.mode = input.value as Mode
    const running = state !== 'off'
    stop()
    room.setFigure(mode)
    playground.reset()
    if (running) start()
  }),
)

document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  const key = event.key.toLowerCase()
  if (key === 'c') session?.recenter?.()
  if (key === 'p') session?.togglePause?.()
  if (key === 'escape' && state !== 'off') stop()
})
