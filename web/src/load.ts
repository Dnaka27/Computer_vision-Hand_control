/** Baixa o motor de visão e o modelo com progresso real e limite de tempo sem resposta. */
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import * as config from './config.ts'

export const fileset = { wasmLoaderPath, wasmBinaryPath }

const STALL_MS = 20_000
// Tamanhos descompactados, só para a barra de progresso (o cabeçalho traz o tamanho comprimido).
const ENGINE_BYTES = 11_153_617 + 322_044
const MODELS = {
  face: { url: config.FACE_MODEL_URL, bytes: 3_758_596 },
  hand: { url: config.HAND_MODEL_URL, bytes: 7_819_105 },
}
const cache = new Map<string, Uint8Array>()

async function download(url: string, onBytes: (bytes: number) => void, signal: AbortSignal) {
  const abort = new AbortController()
  const cancel = () => abort.abort()
  signal.addEventListener('abort', cancel)
  let timer = setTimeout(cancel, STALL_MS)
  try {
    const response = await fetch(url, { signal: abort.signal })
    if (!response.ok || !response.body) throw new Error(`Falha ${response.status} ao baixar ${url}`)
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      clearTimeout(timer)
      timer = setTimeout(cancel, STALL_MS)
      chunks.push(value)
      total += value.length
      onBytes(total)
    }
    const data = new Uint8Array(total)
    chunks.reduce((offset, chunk) => (data.set(chunk, offset), offset + chunk.length), 0)
    return data
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}

/** Devolve o modelo do modo; o motor fica no cache HTTP para o MediaPipe reaproveitar. */
export async function loadAssets(mode: 'face' | 'hand', onProgress: (fraction: number) => void, signal: AbortSignal) {
  const model = MODELS[mode]
  const loaded = [0, 0, 0]
  const total = ENGINE_BYTES + model.bytes
  const track = (index: number) => (bytes: number) => {
    loaded[index] = bytes
    onProgress(Math.min(1, (loaded[0] + loaded[1] + loaded[2]) / total))
  }
  const [, , data] = await Promise.all([
    download(wasmBinaryPath, track(0), signal),
    download(wasmLoaderPath, track(1), signal),
    cache.get(mode) ?? download(model.url, track(2), signal),
  ])
  cache.set(mode, data)
  return data
}
