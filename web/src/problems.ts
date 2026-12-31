/** O que pode dar errado ao ligar a câmera, e o que a pessoa faz em cada caso. */
import { t, type AppKind, type TextKey } from './i18n.ts'

export type Problem = 'denied' | 'nocamera' | 'inuse' | 'model' | 'unsupported' | 'init' | 'interrupted' | 'camera'

export function cameraProblem(error: unknown): Problem {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'nocamera'
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'inuse'
  return 'camera'
}

/** Qual aplicativo, quando a página está no navegador embutido dele. */
export function inAppBrowser(userAgent = navigator.userAgent): AppKind | null {
  if (/LinkedInApp/i.test(userAgent)) return 'linkedin'
  if (/Instagram|FBAN|FBAV/i.test(userAgent)) return 'other'
  return null
}

/** O texto é uma função para acompanhar a troca de idioma com o erro na tela. */
export function describe(problem: Problem, touch: boolean, app: AppKind | null): { status: TextKey; message: () => string } {
  const status = `problem.${problem}.status` as const
  if (app && (problem === 'denied' || problem === 'unsupported')) return { status, message: () => t(`problem.${problem}.app`, app) }
  if (touch && problem === 'denied') return { status, message: () => t('problem.denied.touch') }
  return { status, message: () => t(`problem.${problem}.message`) }
}
