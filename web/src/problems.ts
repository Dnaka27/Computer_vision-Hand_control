/** O que pode dar errado ao ligar a câmera, e o que a pessoa faz em cada caso. */
export type Problem = 'denied' | 'nocamera' | 'inuse' | 'model' | 'unsupported' | 'init' | 'interrupted' | 'camera'

export function cameraProblem(error: unknown): Problem {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'nocamera'
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'inuse'
  return 'camera'
}

/** Nome do aplicativo quando a página está no navegador embutido dele. */
export function inAppBrowser(userAgent = navigator.userAgent) {
  if (/LinkedInApp/i.test(userAgent)) return 'do LinkedIn'
  if (/Instagram|FBAN|FBAV/i.test(userAgent)) return 'deste aplicativo'
  return null
}

const OPEN_OUTSIDE = 'Abra no navegador do aparelho: toque no menu (três pontos) e em "Abrir no navegador", ou copie o link e cole no Chrome ou Safari.'

export function describe(problem: Problem, touch: boolean, app: string | null): { status: string; message: string } {
  switch (problem) {
    case 'denied':
      return {
        status: 'Câmera bloqueada',
        message: app
          ? `O navegador ${app} bloqueou a câmera. ${OPEN_OUTSIDE}`
          : touch
            ? 'A permissão da câmera foi negada. Libere a câmera para este site nas configurações do navegador e tente de novo.'
            : 'A permissão da câmera foi negada. Clique no ícone de câmera ao lado do endereço, escolha permitir e tente de novo.',
      }
    case 'nocamera':
      return { status: 'Sem câmera', message: 'Não encontrei nenhuma câmera. Conecte uma ou abra esta página no celular.' }
    case 'inuse':
      return { status: 'Câmera ocupada', message: 'A câmera está em uso. Feche chamadas de vídeo e outros programas ou abas que a usam e tente de novo.' }
    case 'model':
      return { status: 'Download falhou', message: 'Não consegui baixar o modelo de reconhecimento. Confira a conexão e tente de novo.' }
    case 'unsupported':
      return {
        status: 'Sem acesso à câmera',
        message: app ? `O navegador ${app} não dá acesso à câmera. ${OPEN_OUTSIDE}` : 'Este navegador não dá acesso à câmera. Use uma versão recente do Chrome, Edge, Firefox ou Safari.',
      }
    case 'init':
      return { status: 'Falha no reconhecimento', message: 'O reconhecimento parou ou não iniciou neste navegador. Tente de novo ou use uma versão recente do Chrome ou Safari.' }
    case 'interrupted':
      return { status: 'Câmera interrompida', message: 'A câmera foi desligada pelo sistema ou por outro aplicativo. Tente de novo.' }
    case 'camera':
      return { status: 'Falha na câmera', message: 'Não consegui abrir a câmera. Recarregue a página e tente de novo.' }
  }
}
