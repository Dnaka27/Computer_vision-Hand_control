// Sem nenhum quadro nesse tempo, o navegador não está avisando (vídeo oculto em algum motor).
const SILENT_MS = 2000

/**
 * Chama `callback` uma vez por quadro novo do vídeo e devolve como parar. Na câmera ao vivo o
 * `currentTime` anda sozinho, então ele não diz se chegou um quadro: a detecção rodaria à taxa da tela.
 */
export function onVideoFrames(video: HTMLVideoElement, callback: () => void) {
  if (!('requestVideoFrameCallback' in video)) return followClock(video, callback)
  const element = video as HTMLVideoElement
  let stopClock: (() => void) | undefined
  let handle = 0
  const next = () => {
    clearTimeout(silent)
    handle = element.requestVideoFrameCallback(next) // antes do callback, que pode mandar parar
    callback()
  }
  const stop = () => {
    clearTimeout(silent)
    element.cancelVideoFrameCallback(handle)
    stopClock?.()
  }
  handle = element.requestVideoFrameCallback(next)
  const silent = setTimeout(() => {
    element.cancelVideoFrameCallback(handle)
    stopClock = followClock(element, callback)
  }, SILENT_MS)
  return stop
}

/** Reserva para quando não há aviso de quadro: o relógio do vídeo é a melhor pista que resta. */
function followClock(video: HTMLVideoElement, callback: () => void) {
  let seen = -1
  let handle = requestAnimationFrame(function next() {
    handle = requestAnimationFrame(next)
    if (video.currentTime === seen) return
    seen = video.currentTime
    callback()
  })
  return () => cancelAnimationFrame(handle)
}
