export type Point = [number, number]

export class ExponentialSmoother {
  private value: Point | null = null
  private alpha: number

  constructor(alpha: number) {
    this.alpha = alpha
  }

  update(x: number, y: number): Point {
    const a = this.alpha
    this.value = this.value ? [a * x + (1 - a) * this.value[0], a * y + (1 - a) * this.value[1]] : [x, y]
    return this.value
  }
}

/** Filtro One Euro: firme parado, responsivo em movimento rápido (Casiez et al., 2012). */
export class OneEuroFilter {
  private time: number | null = null
  private value: Point = [0, 0]
  private speed: Point = [0, 0]
  private minCutoff: number
  private beta: number

  constructor(minCutoff: number, beta: number) {
    this.minCutoff = minCutoff
    this.beta = beta
  }

  reset() {
    this.time = null
    this.speed = [0, 0]
  }

  update(x: number, y: number, now: number): Point {
    if (this.time === null || now <= this.time) {
      this.time = now
      this.value = [x, y]
      return this.value
    }
    const dt = now - this.time
    const alpha = (cutoff: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff) / dt)
    const ad = alpha(1)
    const [px, py] = this.value
    this.speed = [
      ad * ((x - px) / dt) + (1 - ad) * this.speed[0],
      ad * ((y - py) / dt) + (1 - ad) * this.speed[1],
    ]
    const a = alpha(this.minCutoff + this.beta * Math.hypot(...this.speed))
    this.time = now
    this.value = [a * x + (1 - a) * px, a * y + (1 - a) * py]
    return this.value
  }
}
