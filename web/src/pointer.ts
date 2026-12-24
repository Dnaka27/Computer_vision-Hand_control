/** Ações que os controladores emitem; no desktop isso é o pyautogui, aqui é a área de teste. */
export interface Pointer {
  /** Coordenadas normalizadas (0-1) dentro da área de teste. */
  move(x: number, y: number): void
  down(): void
  up(): void
  click(): void
  rightClick(): void
  copy(): void
  paste(): void
}

/** Gesto em andamento ou recém-disparado, para o retorno visual. */
export type Gesture = 'move' | 'click' | 'drag' | 'right' | 'copy' | 'paste'

export const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
