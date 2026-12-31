/**
 * Cenário 3D da área de teste, em canvas 2D: uma sala em perspectiva cujo ponto de fuga segue a
 * cabeça ou a mão (como olhar por uma janela), com a malha rastreada flutuando dentro dela.
 * O plano da frente (z = 0) não se move, então os alvos em HTML continuam onde estão.
 */
import { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision'

export interface Landmark {
  x: number
  y: number
  z: number
}

export type Figure = 'face' | 'hand'

type Vec = [number, number, number]
type Edge = [number, number]

const FRAME_60_MS = 1000 / 60

const toEdges = (list: { start: number; end: number }[]): Edge[] => list.map((c) => [c.start, c.end])

/** Figuras de repouso, em unidades da altura da sala e centradas na origem. */
function idleHand(): { points: Vec[]; edges: Edge[] } {
  const points: Vec[] = [[0, 0.26, 0]]
  // [ângulo, comprimento] de polegar a mindinho
  for (const [angle, length] of [[-1, 0.34], [-0.34, 0.5], [-0.05, 0.54], [0.22, 0.5], [0.5, 0.42]]) {
    for (const step of [0.4, 0.62, 0.82, 1]) {
      const radius = length * step
      points.push([Math.sin(angle) * radius, 0.26 - Math.cos(angle) * radius, -0.08 * step * step])
    }
  }
  return { points, edges: toEdges(HandLandmarker.HAND_CONNECTIONS) }
}

function idleHead(): { points: Vec[]; edges: Edge[] } {
  const rows = 9
  const columns = 16
  const points: Vec[] = []
  const edges: Edge[] = []
  for (let r = 0; r < rows; r++) {
    const latitude = ((r + 0.5) / rows - 0.5) * Math.PI
    for (let c = 0; c < columns; c++) {
      const longitude = (c / columns) * 2 * Math.PI
      const ring = Math.cos(latitude) * 0.2 * (1 - 0.3 * Math.max(0, Math.sin(latitude))) // queixo afinado
      points.push([Math.sin(longitude) * ring, Math.sin(latitude) * 0.29, -Math.cos(longitude) * ring])
      const i = r * columns + c
      edges.push([i, r * columns + ((c + 1) % columns)])
      if (r < rows - 1) edges.push([i, i + columns])
    }
  }
  return { points, edges }
}

export function createRoom(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')!
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let figure: Figure = 'face'
  let mesh: Landmark[] | null = null
  let highlight = false
  let aspect = 4 / 3 // proporção do quadro da câmera; em pé no celular
  let idle = idleHead()
  let faceEdges: Edge[] | null = null
  let handEdges: Edge[] | null = null
  let lookX = 0
  let lookY = 0
  let targetX = 0
  let targetY = 0
  let width = 0
  let height = 0
  let changed = true
  let drawnAt = 0
  let idleDue = 0 // prazo do próximo desenho sem quadro da câmera

  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio, 2)
    width = canvas.clientWidth
    height = canvas.clientHeight
    canvas.width = width * ratio
    canvas.height = height * ratio
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    changed = true // redimensionar apaga o canvas
  }).observe(canvas)

  // Sem câmera, o mouse ou o toque faz o papel da cabeça; arrastar gira a figura.
  const host = canvas.parentElement!
  let turn = 0
  let dragX: number | null = null
  host.addEventListener('pointerdown', (event) => (dragX = event.clientX))
  addEventListener('pointerup', () => (dragX = null))
  host.addEventListener('pointermove', (event) => {
    if (mesh) return
    const box = canvas.getBoundingClientRect()
    targetX = (event.clientX - box.left) / box.width - 0.5
    targetY = (event.clientY - box.top) / box.height - 0.5
    if (dragX === null) return
    turn += (event.clientX - dragX) * 0.012
    dragX = event.clientX
  })

  /** Projeta um ponto da sala (x, y na tela; z para dentro) com o observador deslocado. */
  function project([x, y, z]: Vec): [number, number, number] {
    const focal = Math.max(width, height)
    const scale = focal / (focal + z)
    const vx = width / 2 + lookX * width * 0.7
    const vy = height / 2 + lookY * height * 0.7
    return [vx + (x - vx) * scale, vy + (y - vy) * scale, scale]
  }

  function line(a: Vec, b: Vec) {
    const [ax, ay] = project(a)
    const [bx, by] = project(b)
    context.moveTo(ax, ay)
    context.lineTo(bx, by)
  }

  function drawRoom() {
    const depth = Math.max(width, height) * 0.9
    const [columns, rows] = width < height ? [10, 14] : [14, 10]
    const layers = 8
    context.lineWidth = 1
    // Desenhada em fatias, cada uma mais apagada que a anterior (névoa de profundidade).
    for (let layer = 0; layer < layers; layer++) {
      const near = (layer / layers) * depth
      const far = ((layer + 1) / layers) * depth
      const alpha = 0.26 * (1 - layer / layers) + 0.04
      context.strokeStyle = `rgba(125, 156, 196, ${alpha})`
      context.beginPath()
      for (let i = 0; i <= columns; i++) {
        const x = (i / columns) * width
        line([x, 0, near], [x, 0, far])
        line([x, height, near], [x, height, far])
      }
      for (let i = 1; i < rows; i++) {
        const y = (i / rows) * height
        line([0, y, near], [0, y, far])
        line([width, y, near], [width, y, far])
      }
      line([0, 0, far], [width, 0, far])
      line([width, 0, far], [width, height, far])
      line([width, height, far], [0, height, far])
      line([0, height, far], [0, 0, far])
      context.stroke()
    }
  }

  function figurePoints(time: number): { points: Vec[]; edges: Edge[] } {
    const middle = Math.max(width, height) * 0.3
    if (mesh) {
      // Mantém a posição do quadro da câmera, encaixado inteiro na sala.
      const frame = Math.min(height, width / aspect) * 0.95
      const points = mesh.map((p): Vec => [
        width / 2 + (p.x - 0.5) * frame * aspect,
        height / 2 + (p.y - 0.5) * frame,
        middle + p.z * frame * aspect,
      ])
      if (figure === 'face') faceEdges ??= toEdges(FaceLandmarker.FACE_LANDMARKS_TESSELATION)
      else handEdges ??= toEdges(HandLandmarker.HAND_CONNECTIONS)
      return { points, edges: (figure === 'face' ? faceEdges : handEdges)! }
    }
    const angle = turn + (still.matches ? 0.4 : Math.sin(time / 2600) * 0.7)
    // Acima do centro, para não ficar atrás do texto de abertura.
    const size = Math.min(width, height) * 0.6
    const points = idle.points.map(([x, y, z]): Vec => [
      width / 2 + (x * Math.cos(angle) - z * Math.sin(angle)) * size,
      height * 0.33 + y * size,
      middle + (x * Math.sin(angle) + z * Math.cos(angle)) * size,
    ])
    return { points, edges: idle.edges }
  }

  function drawFigure(time: number) {
    const { points, edges } = figurePoints(time)
    const projected = points.map(project)
    const dense = points.length > 200
    const color = highlight ? '232, 184, 109' : '134, 182, 255'
    let near = Infinity
    let far = -Infinity
    for (const [, , z] of points) {
      near = Math.min(near, z)
      far = Math.max(far, z)
    }
    // 0 = ponto mais próximo, 1 = mais distante
    const depthOf = (z: number) => (z - near) / (far - near || 1)
    const bands = 4
    const floor = height * 0.96

    context.lineWidth = dense ? 0.7 : 1.4
    for (let band = bands - 1; band >= 0; band--) {
      const inBand = edges.filter(([a, b]) => Math.min(bands - 1, Math.floor(depthOf((points[a][2] + points[b][2]) / 2) * bands)) === band)
      const alpha = (dense ? 0.42 : 0.85) * (1 - (band / bands) * 0.75)
      context.strokeStyle = `rgba(${color}, ${alpha})`
      context.beginPath()
      for (const [a, b] of inBand) {
        context.moveTo(projected[a][0], projected[a][1])
        context.lineTo(projected[b][0], projected[b][1])
      }
      context.stroke()
      // reflexo no piso
      context.strokeStyle = `rgba(${color}, ${alpha * 0.14})`
      context.beginPath()
      for (const [a, b] of inBand) {
        line([points[a][0], 2 * floor - points[a][1], points[a][2]], [points[b][0], 2 * floor - points[b][1], points[b][2]])
      }
      context.stroke()
    }

    const radius = dense ? 0.8 : Math.min(3, height / 160)
    projected.forEach(([x, y, scale], i) => {
      context.fillStyle = `rgba(${dense ? color : '226, 238, 255'}, ${1 - depthOf(points[i][2]) * 0.7})`
      context.beginPath()
      context.arc(x, y, radius * scale, 0, 2 * Math.PI)
      context.fill()
    })
  }

  function render(time: number) {
    requestAnimationFrame(render)
    if (!width) return
    // Rastreando, a cena só muda com um quadro novo da câmera. Parada, o balanço não passa de ~60 por
    // segundo, mesmo em telas de 120 Hz ou mais (a folga de 2 ms absorve a oscilação de uma tela de 60).
    if (!changed && (mesh || time < idleDue - 2)) return
    // prazo acumulado: em 75 ou 144 Hz a média continua 60, sem cair para o divisor da tela
    idleDue = Math.max(idleDue + FRAME_60_MS, time)
    // mesma velocidade de aproximação qualquer que seja o intervalo entre desenhos
    const ease = 1 - 0.92 ** ((time - drawnAt) / FRAME_60_MS)
    drawnAt = time
    changed = false
    const goalX = still.matches ? 0 : targetX
    const goalY = still.matches ? 0 : targetY
    lookX += (goalX - lookX) * ease
    lookY += (goalY - lookY) * ease
    context.clearRect(0, 0, width, height)
    drawRoom()
    drawFigure(time)
  }
  requestAnimationFrame(render)

  return {
    setFigure(next: Figure) {
      figure = next
      idle = next === 'face' ? idleHead() : idleHand()
      mesh = null
      changed = true
    },
    /** `eye` é o ponto (0-1) do quadro que define de onde se olha a sala. */
    track(next: Landmark[] | null, eye: [number, number] | null, active: boolean, ratio = aspect) {
      changed = true
      mesh = next
      aspect = ratio
      highlight = active
      targetX = eye ? Math.max(-0.5, Math.min(0.5, (eye[0] - 0.5) * 1.6)) : 0
      targetY = eye ? Math.max(-0.5, Math.min(0.5, (eye[1] - 0.5) * 1.6)) : 0
    },
  }
}
