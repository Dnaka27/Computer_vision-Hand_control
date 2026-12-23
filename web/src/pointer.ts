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

export const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
