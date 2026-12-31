/** Roda o modelo na GPU quando há aceleração de verdade e volta sozinho para a CPU se ela falhar. */
export type Delegate = 'GPU' | 'CPU'

interface Task<R> {
  detectForVideo(frame: HTMLCanvasElement, timestampMs: number): R
  close(): void
}

let gpuFailed = false
let accelerated: boolean | undefined

// WebGL por software (aceleração desligada) seria mais lento que a CPU.
// A resposta é guardada porque o navegador limita quantos contextos WebGL podem existir.
const hasGpu = () =>
  (accelerated ??= !!document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }))

export async function createDetector<R>(create: (delegate: Delegate) => Promise<Task<R>>) {
  let task: Task<R> | null = null
  if (!gpuFailed && hasGpu()) {
    task = await create('GPU').catch((error) => {
      console.warn('Sem GPU para o reconhecimento, usando a CPU', error)
      gpuFailed = true
      return null
    })
  }
  let onGpu = task !== null
  task ??= await create('CPU')
  let closed = false
  let failure: unknown

  return {
    /** null enquanto a troca para a CPU não termina. */
    detect(frame: HTMLCanvasElement, timestampMs: number): R | null {
      if (failure) throw failure
      if (!task) return null
      try {
        return task.detectForVideo(frame, timestampMs)
      } catch (error) {
        if (!onGpu) throw error
        console.warn('A GPU falhou, passando para a CPU', error)
        gpuFailed = true
        onGpu = false
        const broken = task
        task = null
        try {
          broken.close()
        } catch {
          // já estava quebrada
        }
        create('CPU').then(
          (next) => (closed ? next.close() : (task = next)),
          (reason) => (failure = reason),
        )
        return null
      }
    },
    close() {
      closed = true
      task?.close()
    },
  }
}
