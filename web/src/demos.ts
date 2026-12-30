/**
 * Desenhos animados dos gestos. A pose do gesto é a base do desenho, então com movimento
 * reduzido ele continua mostrando o que fazer.
 */
export type Demo = 'move' | 'click' | 'right' | 'drag' | 'copy' | 'paste' | 'calibrate' | 'closed' | 'dwell' | 'point' | 'pinch' | 'hold' | 'fist' | 'palm' | 'done'

const svg = (content: string) => `<svg viewBox="0 0 80 80" focusable="false">${content}</svg>`

function face(kind: string, { left = '', right = '', brows = '', open = false, extra = '' } = {}) {
  const mouth = open ? '<ellipse class="jaw" cx="40" cy="61" rx="7" ry="6"/>' : '<path d="M32 59q8 5 16 0"/>'
  const eye = (x: number, className: string) => `<ellipse class="eye ${className}" cx="${x}" cy="36" rx="6" ry="4.5"/>`
  return svg(`<g class="${kind}"><ellipse class="head" cx="40" cy="42" rx="24" ry="31"/>
    <g class="${brows}"><path d="M25 27h12M43 27h12"/></g>${eye(31, left)}${eye(49, right)}
    <path d="M40 41v9h-3"/>${mouth}</g>${extra}`)
}

const FINGERS = {
  up: ['M32 46V14', 'M40 45V11', 'M48 46V15', 'M55 49V24'],
  down: ['M32 46v-7', 'M40 45v-7', 'M48 46v-7', 'M55 49v-6'],
}
const THUMB = { open: 'M27 58L9 45', closed: 'M27 58L43 52' }

/** Mão direita vista no espelho: o polegar fica à esquerda. */
function hand(fingers: string[], thumb: keyof typeof THUMB, { kind = '', from = '', extra = '' } = {}) {
  const shape = (paths: string[], t: string) => `<path class="hand" d="${paths.join('')}${t}"/>`
  return svg(`<g class="${kind}"><path class="head" d="M27 46h30v16q0 12-15 12t-15-12Z"/>
    ${from ? `<g class="from">${from}</g>` : ''}<g class="${from ? 'to' : ''}">${shape(fingers, THUMB[thumb])}</g></g>${extra}`)
}

const point = [FINGERS.up[0], ...FINGERS.down.slice(1)]
const ghost = (fingers: string[], thumb: keyof typeof THUMB) => `<path class="hand" d="${fingers.join('')}${THUMB[thumb]}"/>`
const arrows = '<path class="hint" d="M9 40H3m3-3-3 3 3 3M71 40h6m-3-3 3 3-3 3"/>'
const clock = '<circle class="hint ring" cx="66" cy="66" r="9"/>'

export const DEMOS: Record<Demo, string> = {
  move: face('sway', { extra: arrows }),
  click: face('', { left: 'shut' }),
  right: face('', { right: 'shut' }),
  drag: face('', { left: 'shut long', extra: clock }),
  copy: face('', { brows: 'raise' }),
  paste: face('', { right: 'shut', open: true }),
  calibrate: face(''),
  closed: face('', { left: 'shut', right: 'shut' }),
  dwell: face('', { extra: clock }),
  point: hand(point, 'open', { kind: 'sway', extra: arrows }),
  pinch: hand(point, 'closed', { from: ghost(point, 'open') }),
  hold: hand(point, 'closed', { from: ghost(point, 'open'), extra: clock }),
  fist: hand(FINGERS.down, 'closed', { from: ghost(FINGERS.up, 'open') }),
  palm: hand(FINGERS.up, 'open', { from: ghost(FINGERS.down, 'closed'), extra: clock }),
  done: svg('<circle class="head" cx="40" cy="40" r="30"/><path class="check" d="M26 41l10 10 19-21"/>'),
}
