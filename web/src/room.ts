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

const FRAME_ASPECT = 4 / 3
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
  let idle = idleHead()
  let faceEdges: Edge[] | null = null
  let handEdges: Edge[] | null = null
  let lookX = 0
  let lookY = 0
  let targetX = 0
  let targetY = 0
  let width = 0
  let height = 0

  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio, 2)
    width = canvas.clientWidth
    height = canvas.clientHeight
    canvas.width = width * ratio
    canvas.height = height * ratio
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
  }).observe(canvas)

  // Sem câmera, o mouse ou o toque faz o papel da cabeça.
  canvas.parentElement!.addEventListener('pointermove', (event) => {
    if (mesh) return
    const box = canvas.getBoundingClientRect()
    targetX = (event.clientX - box.left) / box.width - 0.5
    targetY = (event.clientY - box.top) / box.height - 0.5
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
    const columns = 8
    const rows = 6
    context.lineWidth = 1
    context.strokeStyle = 'rgba(150, 172, 255, 0.22)'
    context.beginPath()
    for (let i = 0; i <= columns; i++) {
      const x = (i / columns) * width
      line([x, 0, 0], [x, 0, depth])
      line([x, height, 0], [x, height, depth])
    }
    for (let i = 1; i < rows; i++) {
      const y = (i / rows) * height
      line([0, y, 0], [0, y, depth])
      line([width, y, 0], [width, y, depth])
    }
    for (let i = 1; i <= 6; i++) {
      const z = (i / 6) ** 1.3 * depth
      line([0, 0, z], [width, 0, z])
      line([width, 0, z], [width, height, z])
      line([width, height, z], [0, height, z])
      line([0, height, z], [0, 0, z])
    }
    context.stroke()
  }

  function figurePoints(time: number): { points: Vec[]; edges: Edge[] } {
    const middle = Math.max(width, height) * 0.3
    if (mesh) {
      // Mantém a posição do quadro da câmera; a altura da sala equivale à altura do quadro.
      const frame = height * 0.95
      const points = mesh.map((p): Vec => [
        width / 2 + (p.x - 0.5) * frame * FRAME_ASPECT,
        height / 2 + (p.y - 0.5) * frame,
        middle + p.z * frame * FRAME_ASPECT,
      ])
      if (figure === 'face') faceEdges ??= toEdges(FaceLandmarker.FACE_LANDMARKS_TESSELATION)
      else handEdges ??= toEdges(HandLandmarker.HAND_CONNECTIONS)
      return { points, edges: (figure === 'face' ? faceEdges : handEdges)! }
    }
    const angle = still.matches ? 0.4 : Math.sin(time / 2600) * 0.7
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
    const color = highlight ? '255, 210, 63' : '150, 226, 255'
    context.strokeStyle = `rgba(${color}, ${dense ? 0.2 : 0.55})`
    context.lineWidth = dense ? 0.7 : 2
    context.beginPath()
    for (const [a, b] of edges) {
      context.moveTo(projected[a][0], projected[a][1])
      context.lineTo(projected[b][0], projected[b][1])
    }
    context.stroke()
    context.fillStyle = `rgba(${color}, ${dense ? 0.5 : 0.9})`
    const radius = dense ? 0.9 : Math.min(4, height / 130)
    for (const [x, y, scale] of projected) {
      context.fillRect(x - radius * scale, y - radius * scale, 2 * radius * scale, 2 * radius * scale)
    }
  }

  function render(time: number) {
    requestAnimationFrame(render)
    if (!width) return
    const goalX = still.matches ? 0 : targetX
    const goalY = still.matches ? 0 : targetY
    lookX += (goalX - lookX) * 0.08
    lookY += (goalY - lookY) * 0.08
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
    },
    /** `eye` é o ponto (0-1) do quadro que define de onde se olha a sala. */
    track(next: Landmark[] | null, eye: [number, number] | null, active: boolean) {
      mesh = next
      highlight = active
      targetX = eye ? Math.max(-0.5, Math.min(0.5, (eye[0] - 0.5) * 1.6)) : 0
      targetY = eye ? Math.max(-0.5, Math.min(0.5, (eye[1] - 0.5) * 1.6)) : 0
    },
  }
}
