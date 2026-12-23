import { FaceController } from './face.ts'
import { HandController, INDEX_FINGER_TIP } from './hand.ts'
import { createPlayground } from './playground.ts'
import { createFaceReader, createHandReader } from './vision.ts'
import './style.css'

type Mode = 'face' | 'hand'

/** Um modo em execução: processa o quadro espelhado, desenha o ponto rastreado e devolve o estado. */
interface Session {
  frame(context: CanvasRenderingContext2D, timestampMs: number): string
  recenter?(): void
  togglePause?(): void
  close(): void
}

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!

const pointer = createPlayground()
const video = $<HTMLVideoElement>('#video')
const canvas = $<HTMLCanvasElement>('#preview')
const context = canvas.getContext('2d')!
const startButton = $<HTMLButtonElement>('#start')
const recenterButton = $<HTMLButtonElement>('#recenter')
const pauseButton = $<HTMLButtonElement>('#pause')
const status = $('#status')

let mode: Mode = 'face'
let session: Session | null = null
let stream: MediaStream | null = null
let loop = 0
let lastFrame = -1
let generation = 0 // invalida um start() que ficou para trás

function dot(x: number, y: number) {
  context.fillStyle = '#4ade80'
  context.beginPath()
  context.arc(x, y, 8, 0, 2 * Math.PI)
  context.fill()
}

async function createSession(selected: Mode): Promise<Session> {
  if (selected === 'face') {
    const reader = await createFaceReader()
    const controller = new FaceController(pointer)
    return {
      frame(ctx, ms) {
        const reading = reader.read(ctx.canvas, ms)
        controller.update(reading, ms / 1000)
        if (reading) dot(reading.nose[0] * ctx.canvas.width, reading.nose[1] * ctx.canvas.height)
        return controller.status
      },
      recenter: () => controller.recenter(),
      togglePause: () => controller.togglePause(),
      close() {
        controller.shutdown()
        reader.close()
      },
    }
  }
  const reader = await createHandReader()
  const controller = new HandController(pointer)
  return {
    frame(ctx, ms) {
      const hand = reader.read(ctx.canvas, ms)
      controller.update(hand, ctx.canvas.width, ctx.canvas.height, ms / 1000)
      if (hand) dot(...hand[INDEX_FINGER_TIP])
      return controller.status
    },
    close() {
      controller.shutdown()
      reader.close()
    },
  }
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
  const text = session.frame(context, performance.now())
  if (status.textContent !== text) status.textContent = text
}

function stop(message = 'Câmera desligada') {
  generation++
  cancelAnimationFrame(loop)
  session?.close()
  session = null
  stream?.getTracks().forEach((track) => track.stop())
  stream = null
  context.clearRect(0, 0, canvas.width, canvas.height)
  status.textContent = message
  $('#log').textContent = 'Ligue a câmera para começar.'
  startButton.textContent = 'Ligar câmera'
  recenterButton.disabled = pauseButton.disabled = true
}

async function start() {
  const current = ++generation
  startButton.textContent = 'Desligar câmera'
  try {
    status.textContent = 'Pedindo acesso à câmera'
    const media = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' } })
    if (current !== generation) return media.getTracks().forEach((track) => track.stop())
    stream = media
    video.srcObject = media
    await video.play()
    status.textContent = 'Carregando modelo'
    const created = await createSession(mode)
    if (current !== generation) return created.close()
    session = created
    $('#log').textContent = 'Câmera ligada. Tente acertar o alvo.'
    recenterButton.disabled = pauseButton.disabled = mode !== 'face'
    tick()
  } catch (error) {
    if (current !== generation) return
    console.error(error)
    const denied = error instanceof DOMException && error.name === 'NotAllowedError'
    stop(denied ? 'Acesso à câmera negado' : 'Não foi possível iniciar a câmera ou o modelo')
  }
}

startButton.addEventListener('click', () => (startButton.textContent === 'Ligar câmera' ? start() : stop()))
recenterButton.addEventListener('click', () => session?.recenter?.())
pauseButton.addEventListener('click', () => session?.togglePause?.())

document.querySelectorAll<HTMLInputElement>('input[name=mode]').forEach((input) =>
  input.addEventListener('change', () => {
    mode = input.value as Mode
    document.body.dataset.mode = mode
    const running = startButton.textContent !== 'Ligar câmera'
    stop()
    if (running) start()
  }),
)

document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  const key = event.key.toLowerCase()
  if (key === 'c') session?.recenter?.()
  if (key === 'p') session?.togglePause?.()
})
