/**
 * Todos os textos da tela, em português e inglês. `en` tem o tipo de `pt`: chave que falta ou
 * sobra quebra o build. As chaves do HTML (data-i18n) são conferidas em vite.config.ts.
 */
import { read, write } from './storage.ts'

export type Lang = 'pt' | 'en'
export type AppKind = 'linkedin' | 'other'
type Mode = 'face' | 'hand'

const APP_PT = { linkedin: 'do LinkedIn', other: 'deste aplicativo' }
const APP_EN = { linkedin: "LinkedIn's in-app browser", other: "This app's browser" }
const OUTSIDE_PT = 'Abra no navegador do aparelho: toque no menu (três pontos) e em "Abrir no navegador", ou copie o link e cole no Chrome ou Safari.'
const OUTSIDE_EN = 'Open it in your device\'s browser: tap the menu (three dots) and "Open in browser", or copy the link and paste it into Chrome or Safari.'

const pt = {
  'page.title': 'Hand Control: cursor por visão computacional | Diogo Oike',
  'lang.switch': 'PT / EN: mudar para inglês',
  'mode.legend': 'Modo de controle',
  'mode.face': 'Rosto',
  'mode.hand': 'Mão',
  'state.label': 'Estado: ',
  'state.off': 'Câmera desligada',
  'state.permission': 'Aguardando a permissão da câmera',
  'state.model': 'Carregando o modelo',
  'state.on': 'Câmera ligada',
  'actions.challenge': 'Desafio 30 s',
  'actions.stop': 'Desligar',
  'actions.calibrate': 'Calibrar olhos',
  'actions.recalibrate': 'Recalibrar',
  'actions.more': 'Mais',
  'actions.present': 'Apresentar',
  'actions.tutorial': 'Tutorial',
  'actions.recenter': 'Recentralizar',
  'actions.pause': 'Pausar',
  'header.repo': 'Versão desktop no GitHub',
  'header.contact': 'Contato',
  'header.portfolio': 'Portfólio',
  'stage.label': 'Área de teste',
  'intro.title.face': 'Mova o cursor com o rosto',
  'intro.title.hand': 'Mova o cursor com a mão',
  'intro.lead.face': 'Um cursor de demonstração que você move com a cabeça e clica piscando.',
  'intro.lead.hand': 'Um cursor de demonstração que você move com o indicador e clica com o polegar.',
  'intro.safe': 'Não mexe no seu mouse.',
  'intro.privacy': 'O vídeo é processado no seu aparelho e não é enviado a nenhum servidor.',
  'intro.inapp': (app: AppKind) => `Você está no navegador ${APP_PT[app]}. Se a câmera não ligar, abra esta página no Chrome ou Safari.`,
  'intro.copyLink': 'Copiar link',
  'intro.linkCopied': 'Link copiado',
  'intro.start': 'Ligar câmera',
  'intro.retry': 'Tentar de novo',
  'loading.label': 'Carregamento',
  'loading.permission': 'Permita o uso da câmera no aviso do navegador.',
  'loading.download': (percent: number) => `Baixando o modelo: ${percent}%`,
  'loading.preparing': 'Preparando o reconhecimento...',
  'calibration.time': 'Tempo desta etapa',
  'calibration.open.title': 'Mantenha os olhos abertos',
  'calibration.open.text': 'Quando este aviso mudar, feche os dois.',
  'calibration.closed.title': 'Feche os dois olhos',
  'calibration.closed.text': 'Abra quando a tela piscar, vibrar ou tocar dois bipes.',
  'calibration.done': 'Olhos calibrados.',
  'calibration.failed': 'Não consegui distinguir aberto de fechado. Ilumine o rosto, deixe a câmera na altura dos olhos e calibre de novo.',
  'away.face': 'Nenhum rosto no quadro. Fique de frente para a câmera, com o rosto iluminado.',
  'away.hand': 'Nenhuma mão no quadro. Mostre a mão inteira para a câmera.',

  'game.score': 'Acertos',
  'game.piece': 'Objeto',
  'game.drop': 'Destino',
  'game.source': 'Olá, visão computacional',
  'game.paste': 'Cole aqui',
  'target.here': 'Aqui',
  'target.right': 'Direito',
  'target.click': 'Clique',
  'log.start': 'Acerte o alvo.',
  'log.hit': 'Acertou o alvo.',
  'log.selected': 'Texto selecionado. Agora copie.',
  'log.miss': 'Clique fora do alvo.',
  'log.missRight': 'Clique direito fora do alvo.',
  'log.grabbed': 'Objeto selecionado.',
  'log.dropped': 'Objeto no destino.',
  'log.droppedOut': 'Objeto solto fora do destino.',
  'log.selectFirst': 'Clique no texto para selecioná-lo antes de copiar.',
  'log.copied': 'Copiado.',
  'log.nothing': 'Nada copiado ainda.',
  'log.pasted': 'Colado.',

  'hud.targets': 'Alvos',
  'hud.accuracy': 'Precisão',
  'hud.quit': 'Sair',

  'tutorial.label': 'Tutorial',
  'tutorial.next': 'Pular gesto',
  'tutorial.skip': 'Pular tutorial',
  'tutorial.count': (step: number, total: number) => `Gesto ${step} de ${total}`,
  'tutorial.finished': 'Tutorial concluído',
  'tutorial.done.title': 'Pronto, é com você',
  'tutorial.done.text': 'Teste a velocidade no desafio ou explore a área livre.',
  'tutorial.startCalibration': 'Começar calibração',
  'tutorial.again': 'Calibrar de novo',
  'tutorial.challenge': 'Desafio de 30 s',
  'tutorial.noWink': 'Não consigo piscar um olho só',
  'tutorial.explore': 'Explorar livre',
  'tutorial.success': 'Isso!',
  'tutorial.selected.face': 'Selecionado. Agora as sobrancelhas.',
  'tutorial.selected.hand': 'Selecionado. Agora feche a mão.',
  'tutorial.miss': 'Quase. Leve o cursor para cima do alvo.',
  'tutorial.calibrationFailed': 'Não deu para distinguir aberto de fechado. Ilumine o rosto e tente de novo.',
  'step.point.title': 'Mova o indicador',
  'step.point.text': 'Mostre a mão e leve o cursor até o alvo apontando.',
  'step.pinch.title': 'Clique com o polegar',
  'step.pinch.text': 'Aponte com o polegar aberto, em L. Recolha o polegar e abra de novo.',
  'step.hold.title': 'Arraste o objeto',
  'step.hold.text': 'Sobre o objeto, mantenha o polegar recolhido, leve até o destino e abra o polegar.',
  'step.fist.title': 'Selecione e copie',
  'step.fist.text': 'Clique no texto. Depois feche a mão por um instante.',
  'step.palm.title': 'Cole o texto',
  'step.palm.text': 'Abra a mão, com todos os dedos, e segure por um segundo.',
  'step.move.title': 'Mova a cabeça',
  'step.move.text': 'O nariz é o cursor. Leve até o alvo com movimentos curtos.',
  'step.copy.title': 'Selecione e copie',
  'step.copy.text': 'Clique no texto. Depois levante as sobrancelhas e segure.',
  'step.dwell.title': 'Clique parando',
  'step.dwell.text': 'Deixe o cursor parado sobre o alvo até o anel completar.',
  'step.paste.title': 'Cole o texto',
  'step.paste.text': 'Feche o olho direito, abra a boca e segure por um instante.',
  'step.calibrate.title': 'Calibre os olhos',
  'step.calibrate.text': 'São 6 segundos: primeiro olhos abertos, depois fechados. A tela avisa cada troca.',
  'step.click.title': 'Clique com o olho esquerdo',
  'step.click.text': 'Sobre o alvo, feche o olho esquerdo por meio segundo e abra. Piscada rápida não conta.',
  'step.right.title': 'Clique direito',
  'step.right.text': 'Sobre o alvo âmbar, feche o olho direito por meio segundo e abra.',
  'step.drag.title': 'Arraste o objeto',
  'step.drag.text': 'Sobre o objeto, mantenha o olho esquerdo fechado, leve até o destino e abra.',

  'status.waiting': 'Aguardando',
  'status.moving': 'Movendo',
  'status.click': 'Clique',
  'status.rightClick': 'Clique direito',
  'status.dragging': 'Arrastando',
  'status.released': 'Soltou',
  'status.copy': 'Copiar',
  'status.paste': 'Colar',
  'status.noHand': 'Sem mão',
  'status.fist': 'Punho fechado',
  'status.palm': 'Palma aberta',
  'status.thumb': 'Polegar recolhido',
  'status.noFace': 'Sem rosto',
  'status.paused': 'Pausado',
  'status.eyesClosed': 'Olhos fechados',
  'status.centering': 'Centralizando',
  'status.leftEye': 'Olho esquerdo',
  'status.rightEye': 'Olho direito',
  'status.brows': 'Sobrancelhas',
  'status.eyeAndMouth': 'Olho direito e boca',
  'status.still': 'Parado para clicar',
  'status.calibrating': 'Calibrando',
  'status.calibrated': 'Olhos calibrados',
  'status.calibrationFailed': 'Calibração falhou',

  'aside.label': 'Câmera e guia de gestos',
  'camera.label': 'Imagem da câmera espelhada',
  'camera.empty': 'A imagem da câmera aparece aqui',
  'settings.title': 'Ajustes',
  'settings.calibrated': 'olhos calibrados',
  'settings.uncalibrated': 'olhos sem calibrar',
  'settings.sensitivity': (percent: number) => `sensibilidade ${percent}%`,
  'sensitivity.label': 'Sensibilidade do cursor',
  'sensitivity.reset': 'Voltar ao padrão',
  'eyes.title': 'Sinal dos olhos',
  'eyes.dwell': 'Clique por permanência',
  'eyes.left': 'Esquerdo',
  'eyes.right': 'Direito',
  'signal.none': 'sem sinal',
  'stats.none': 'Desempenho: sem sinal',
  'stats.value': (fps: number, ms: number) => `Desempenho: ${fps} quadros/s, ${ms} ms por quadro`,
  'guide.title': 'Gestos',
  'guide.face.move': 'Mover o nariz',
  'guide.face.click': 'Fechar o olho esquerdo por meio segundo',
  'guide.face.drag': 'Manter o esquerdo fechado',
  'guide.face.right': 'Fechar o olho direito por meio segundo',
  'guide.face.copy': 'Levantar as sobrancelhas',
  'guide.face.paste': 'Fechar o olho direito com a boca aberta',
  'guide.hand.move': 'Mover o indicador',
  'guide.hand.click': 'Abrir o polegar, recolher e soltar',
  'guide.hand.drag': 'Manter o polegar recolhido',
  'guide.hand.copy': 'Fechar a mão por um instante',
  'guide.hand.paste': 'Segurar a mão aberta por 1 s',
  'guide.move': 'Move o cursor',
  'guide.click': 'Clique',
  'guide.drag': 'Arrastar',
  'guide.right': 'Clique direito',
  'guide.copy': 'Copiar',
  'guide.paste': 'Colar',
  'tasks.title': 'Roteiro de teste',
  'tasks.click': 'Clicar no alvo',
  'tasks.right': 'Clique direito no alvo âmbar',
  'tasks.drag': 'Arrastar o objeto até o destino',
  'tasks.copy': 'Selecionar e copiar o texto',
  'tasks.paste': 'Colar o texto',

  'result.label': 'Resultado do desafio',
  'result.saveHint': 'Para salvar, você também pode segurar o dedo sobre a imagem.',
  'result.share': 'Compartilhar',
  'result.shareFailed': 'Não deu; use Baixar imagem',
  'result.download': 'Baixar imagem',
  'result.again': 'Jogar de novo',
  'result.close': 'Fechar',
  'result.alt': (hits: number, accuracy: number, perTarget: string) => `Resultado: ${hits} alvos, ${accuracy}% de precisão, ${perTarget} por alvo`,
  'result.shareText': (hits: number, seconds: number, url: string) => `Acertei ${hits} alvos em ${seconds} segundos no Hand Control: ${url}`,
  'result.file': 'hand-control-desafio.png',
  'card.title': (seconds: number, mode: Mode) => `Desafio de ${seconds} segundos, só com ${mode === 'face' ? 'o rosto' : 'a mão'}`,
  'card.hits': (hits: number): string => (hits === 1 ? 'alvo acertado' : 'alvos acertados'),
  'card.accuracy': 'precisão',
  'card.perTarget': 'por alvo',
  'card.noHits': 'sem acertos',
  'card.seconds': (value: number) => `${value.toFixed(1).replace('.', ',')} s`,
  'card.beat': (site: string) => `Tente bater: ${site}`,
  'card.author': 'por Diogo Oike Kanefuku',

  'present.exit': 'Sair da apresentação',

  'problem.denied.status': 'Câmera bloqueada',
  'problem.denied.app': (app: AppKind) => `O navegador ${APP_PT[app]} bloqueou a câmera. ${OUTSIDE_PT}`,
  'problem.denied.touch': 'A permissão da câmera foi negada. Libere a câmera para este site nas configurações do navegador e tente de novo.',
  'problem.denied.message': 'A permissão da câmera foi negada. Clique no ícone de câmera ao lado do endereço, escolha permitir e tente de novo.',
  'problem.nocamera.status': 'Sem câmera',
  'problem.nocamera.message': 'Não encontrei nenhuma câmera. Conecte uma ou abra esta página no celular.',
  'problem.inuse.status': 'Câmera ocupada',
  'problem.inuse.message': 'A câmera está em uso. Feche chamadas de vídeo e outros programas ou abas que a usam e tente de novo.',
  'problem.model.status': 'Download falhou',
  'problem.model.message': 'Não consegui baixar o modelo de reconhecimento. Confira a conexão e tente de novo.',
  'problem.unsupported.status': 'Sem acesso à câmera',
  'problem.unsupported.app': (app: AppKind) => `O navegador ${APP_PT[app]} não dá acesso à câmera. ${OUTSIDE_PT}`,
  'problem.unsupported.message': 'Este navegador não dá acesso à câmera. Use uma versão recente do Chrome, Edge, Firefox ou Safari.',
  'problem.init.status': 'Falha no reconhecimento',
  'problem.init.message': 'O reconhecimento parou ou não iniciou neste navegador. Tente de novo ou use uma versão recente do Chrome ou Safari.',
  'problem.interrupted.status': 'Câmera interrompida',
  'problem.interrupted.message': 'A câmera foi desligada pelo sistema ou por outro aplicativo. Tente de novo.',
  'problem.camera.status': 'Falha na câmera',
  'problem.camera.message': 'Não consegui abrir a câmera. Recarregue a página e tente de novo.',
}

export type Messages = typeof pt

const en: Messages = {
  'page.title': 'Hand Control: a computer vision cursor | Diogo Oike',
  'lang.switch': 'PT / EN: switch to Portuguese',
  'mode.legend': 'Control mode',
  'mode.face': 'Face',
  'mode.hand': 'Hand',
  'state.label': 'Status: ',
  'state.off': 'Camera off',
  'state.permission': 'Waiting for camera permission',
  'state.model': 'Loading the model',
  'state.on': 'Camera on',
  'actions.challenge': '30 s challenge',
  'actions.stop': 'Turn off',
  'actions.calibrate': 'Calibrate eyes',
  'actions.recalibrate': 'Recalibrate',
  'actions.more': 'More',
  'actions.present': 'Present',
  'actions.tutorial': 'Tutorial',
  'actions.recenter': 'Recenter',
  'actions.pause': 'Pause',
  'header.repo': 'Desktop version on GitHub',
  'header.contact': 'Contact',
  'header.portfolio': 'Portfolio',
  'stage.label': 'Test area',
  'intro.title.face': 'Move the cursor with your face',
  'intro.title.hand': 'Move the cursor with your hand',
  'intro.lead.face': 'A demo cursor you move with your head and click by winking.',
  'intro.lead.hand': 'A demo cursor you move with your index finger and click with your thumb.',
  'intro.safe': 'It does not touch your mouse.',
  'intro.privacy': 'Video is processed on your device and never sent to any server.',
  'intro.inapp': (app: AppKind) => `You are in ${APP_EN[app]}. If the camera does not turn on, open this page in Chrome or Safari.`,
  'intro.copyLink': 'Copy link',
  'intro.linkCopied': 'Link copied',
  'intro.start': 'Turn on camera',
  'intro.retry': 'Try again',
  'loading.label': 'Loading',
  'loading.permission': "Allow camera access in your browser's prompt.",
  'loading.download': (percent: number) => `Downloading the model: ${percent}%`,
  'loading.preparing': 'Preparing recognition...',
  'calibration.time': 'Time for this step',
  'calibration.open.title': 'Keep your eyes open',
  'calibration.open.text': 'When this notice changes, close both.',
  'calibration.closed.title': 'Close both eyes',
  'calibration.closed.text': 'Open them when the screen flashes, vibrates or beeps twice.',
  'calibration.done': 'Eyes calibrated.',
  'calibration.failed': 'Could not tell open from closed. Light up your face, keep the camera at eye level and calibrate again.',
  'away.face': 'No face in the frame. Face the camera, with your face well lit.',
  'away.hand': 'No hand in the frame. Show your whole hand to the camera.',

  'game.score': 'Hits',
  'game.piece': 'Object',
  'game.drop': 'Drop here',
  'game.source': 'Hello, computer vision',
  'game.paste': 'Paste here',
  'target.here': 'Here',
  'target.right': 'Right',
  'target.click': 'Click',
  'log.start': 'Hit the target.',
  'log.hit': 'Target hit.',
  'log.selected': 'Text selected. Now copy it.',
  'log.miss': 'Click missed the target.',
  'log.missRight': 'Right click missed the target.',
  'log.grabbed': 'Object grabbed.',
  'log.dropped': 'Object delivered.',
  'log.droppedOut': 'Object dropped outside the destination.',
  'log.selectFirst': 'Click the text to select it before copying.',
  'log.copied': 'Copied.',
  'log.nothing': 'Nothing copied yet.',
  'log.pasted': 'Pasted.',

  'hud.targets': 'Targets',
  'hud.accuracy': 'Accuracy',
  'hud.quit': 'Quit',

  'tutorial.label': 'Tutorial',
  'tutorial.next': 'Skip gesture',
  'tutorial.skip': 'Skip tutorial',
  'tutorial.count': (step: number, total: number) => `Gesture ${step} of ${total}`,
  'tutorial.finished': 'Tutorial complete',
  'tutorial.done.title': 'All set, your turn',
  'tutorial.done.text': 'Test your speed in the challenge or explore freely.',
  'tutorial.startCalibration': 'Start calibration',
  'tutorial.again': 'Calibrate again',
  'tutorial.challenge': '30 s challenge',
  'tutorial.noWink': "I can't wink one eye",
  'tutorial.explore': 'Explore freely',
  'tutorial.success': 'Nice!',
  'tutorial.selected.face': 'Selected. Now your eyebrows.',
  'tutorial.selected.hand': 'Selected. Now close your hand.',
  'tutorial.miss': 'Almost. Move the cursor onto the target.',
  'tutorial.calibrationFailed': 'Could not tell open from closed. Light up your face and try again.',
  'step.point.title': 'Move your index finger',
  'step.point.text': 'Show your hand and point the cursor to the target.',
  'step.pinch.title': 'Click with your thumb',
  'step.pinch.text': 'Point with your thumb open, in an L shape. Tuck the thumb in and open it again.',
  'step.hold.title': 'Drag the object',
  'step.hold.text': 'Over the object, keep your thumb tucked in, move to the destination and open it.',
  'step.fist.title': 'Select and copy',
  'step.fist.text': 'Click the text. Then close your hand for a moment.',
  'step.palm.title': 'Paste the text',
  'step.palm.text': 'Open your hand, all fingers out, and hold for one second.',
  'step.move.title': 'Move your head',
  'step.move.text': 'Your nose is the cursor. Reach the target with short movements.',
  'step.copy.title': 'Select and copy',
  'step.copy.text': 'Click the text. Then raise your eyebrows and hold.',
  'step.dwell.title': 'Click by resting',
  'step.dwell.text': 'Keep the cursor still over the target until the ring fills.',
  'step.paste.title': 'Paste the text',
  'step.paste.text': 'Close your right eye, open your mouth and hold for a moment.',
  'step.calibrate.title': 'Calibrate your eyes',
  'step.calibrate.text': 'It takes 6 seconds: eyes open first, then closed. The screen tells you when to switch.',
  'step.click.title': 'Click with your left eye',
  'step.click.text': 'Over the target, close your left eye for half a second and open it. Quick blinks do not count.',
  'step.right.title': 'Right click',
  'step.right.text': 'Over the amber target, close your right eye for half a second and open it.',
  'step.drag.title': 'Drag the object',
  'step.drag.text': 'Over the object, keep your left eye closed, move to the destination and open it.',

  'status.waiting': 'Waiting',
  'status.moving': 'Moving',
  'status.click': 'Click',
  'status.rightClick': 'Right click',
  'status.dragging': 'Dragging',
  'status.released': 'Released',
  'status.copy': 'Copy',
  'status.paste': 'Paste',
  'status.noHand': 'No hand',
  'status.fist': 'Closed fist',
  'status.palm': 'Open palm',
  'status.thumb': 'Thumb tucked',
  'status.noFace': 'No face',
  'status.paused': 'Paused',
  'status.eyesClosed': 'Eyes closed',
  'status.centering': 'Centering',
  'status.leftEye': 'Left eye',
  'status.rightEye': 'Right eye',
  'status.brows': 'Eyebrows',
  'status.eyeAndMouth': 'Right eye and mouth',
  'status.still': 'Resting to click',
  'status.calibrating': 'Calibrating',
  'status.calibrated': 'Eyes calibrated',
  'status.calibrationFailed': 'Calibration failed',

  'aside.label': 'Camera and gesture guide',
  'camera.label': 'Mirrored camera image',
  'camera.empty': 'The camera image shows up here',
  'settings.title': 'Settings',
  'settings.calibrated': 'eyes calibrated',
  'settings.uncalibrated': 'eyes not calibrated',
  'settings.sensitivity': (percent: number) => `sensitivity ${percent}%`,
  'sensitivity.label': 'Cursor sensitivity',
  'sensitivity.reset': 'Reset to default',
  'eyes.title': 'Eye signal',
  'eyes.dwell': 'Dwell click',
  'eyes.left': 'Left',
  'eyes.right': 'Right',
  'signal.none': 'no signal',
  'stats.none': 'Performance: no signal',
  'stats.value': (fps: number, ms: number) => `Performance: ${fps} frames/s, ${ms} ms per frame`,
  'guide.title': 'Gestures',
  'guide.face.move': 'Move your nose',
  'guide.face.click': 'Close your left eye for half a second',
  'guide.face.drag': 'Keep the left eye closed',
  'guide.face.right': 'Close your right eye for half a second',
  'guide.face.copy': 'Raise your eyebrows',
  'guide.face.paste': 'Close your right eye with mouth open',
  'guide.hand.move': 'Move your index finger',
  'guide.hand.click': 'Open the thumb, tuck it in and release',
  'guide.hand.drag': 'Keep the thumb tucked in',
  'guide.hand.copy': 'Close your hand for a moment',
  'guide.hand.paste': 'Hold your hand open for 1 s',
  'guide.move': 'Moves the cursor',
  'guide.click': 'Click',
  'guide.drag': 'Drag',
  'guide.right': 'Right click',
  'guide.copy': 'Copy',
  'guide.paste': 'Paste',
  'tasks.title': 'Test script',
  'tasks.click': 'Click the target',
  'tasks.right': 'Right click the amber target',
  'tasks.drag': 'Drag the object to the destination',
  'tasks.copy': 'Select and copy the text',
  'tasks.paste': 'Paste the text',

  'result.label': 'Challenge result',
  'result.saveHint': 'To save it, you can also press and hold the image.',
  'result.share': 'Share',
  'result.shareFailed': 'Failed; use Download image',
  'result.download': 'Download image',
  'result.again': 'Play again',
  'result.close': 'Close',
  'result.alt': (hits: number, accuracy: number, perTarget: string) => `Result: ${hits} targets, ${accuracy}% accuracy, ${perTarget} per target`,
  'result.shareText': (hits: number, seconds: number, url: string) => `I hit ${hits} targets in ${seconds} seconds on Hand Control: ${url}`,
  'result.file': 'hand-control-challenge.png',
  'card.title': (seconds: number, mode: Mode) => `${seconds}-second challenge, ${mode === 'face' ? 'face' : 'hand'} only`,
  'card.hits': (hits: number) => (hits === 1 ? 'target hit' : 'targets hit'),
  'card.accuracy': 'accuracy',
  'card.perTarget': 'per target',
  'card.noHits': 'no hits',
  'card.seconds': (value: number) => `${value.toFixed(1)} s`,
  'card.beat': (site: string) => `Beat my score: ${site}`,
  'card.author': 'by Diogo Oike Kanefuku',

  'present.exit': 'Exit presentation',

  'problem.denied.status': 'Camera blocked',
  'problem.denied.app': (app: AppKind) => `${APP_EN[app]} blocked the camera. ${OUTSIDE_EN}`,
  'problem.denied.touch': "Camera permission was denied. Allow the camera for this site in your browser's settings and try again.",
  'problem.denied.message': 'Camera permission was denied. Click the camera icon next to the address, choose allow and try again.',
  'problem.nocamera.status': 'No camera',
  'problem.nocamera.message': 'No camera found. Connect one or open this page on your phone.',
  'problem.inuse.status': 'Camera busy',
  'problem.inuse.message': 'The camera is in use. Close video calls and other programs or tabs using it and try again.',
  'problem.model.status': 'Download failed',
  'problem.model.message': 'Could not download the recognition model. Check your connection and try again.',
  'problem.unsupported.status': 'No camera access',
  'problem.unsupported.app': (app: AppKind) => `${APP_EN[app]} does not give access to the camera. ${OUTSIDE_EN}`,
  'problem.unsupported.message': 'This browser does not give access to the camera. Use a recent version of Chrome, Edge, Firefox or Safari.',
  'problem.init.status': 'Recognition failed',
  'problem.init.message': 'Recognition stopped or did not start in this browser. Try again or use a recent version of Chrome or Safari.',
  'problem.interrupted.status': 'Camera interrupted',
  'problem.interrupted.message': 'The camera was turned off by the system or another app. Try again.',
  'problem.camera.status': 'Camera error',
  'problem.camera.message': 'Could not open the camera. Reload the page and try again.',
}

export const messages: Record<Lang, Messages> = { pt, en }

export type Key = keyof Messages
/** Chaves de texto fixo, sem parâmetros. */
export type TextKey = { [K in Key]: Messages[K] extends string ? K : never }[Key]
type Args<K extends Key> = Messages[K] extends (...args: infer A) => string ? A : []

const STORAGE_KEY = 'hand-control.lang'
let lang: Lang = 'pt'

export function t<K extends Key>(key: K, ...args: Args<K>): string {
  const message = messages[lang][key] as string | ((...values: unknown[]) => string)
  return typeof message === 'string' ? message : message(...args)
}

// Textos escritos pelo código: guarda como refazer cada um quando o idioma muda.
const bound = new Map<Element, Map<string, () => string>>()
const listeners: (() => void)[] = []

function put(element: Element, attribute: string, value: string) {
  if (attribute) element.setAttribute(attribute, value)
  else if (element.textContent !== value) element.textContent = value // não repete o anúncio de role=status
}

/** Escreve o texto (ou o atributo) e o mantém no idioma atual. */
export function localized(element: Element, value: () => string, attribute = '') {
  let entries = bound.get(element)
  if (!entries) bound.set(element, (entries = new Map()))
  entries.set(attribute, value)
  put(element, attribute, value())
}

/** Para o que é desenhado (imagem do resultado), e não texto de um elemento. */
export function onLanguage(listener: () => void) {
  listeners.push(listener)
}

const STATIC = [
  ['data-i18n', ''],
  ['data-i18n-aria', 'aria-label'],
  ['data-i18n-title', 'title'],
] as const

function apply(next: Lang) {
  lang = next
  document.documentElement.lang = next === 'pt' ? 'pt-BR' : 'en'
  document.title = t('page.title')
  for (const [source, attribute] of STATIC) {
    for (const element of document.querySelectorAll(`[${source}]`)) put(element, attribute, t(element.getAttribute(source) as TextKey))
  }
  for (const [element, entries] of bound) for (const [attribute, value] of entries) put(element, attribute, value())
  listeners.forEach((listener) => listener())
}

const isLang = (value: string | null): value is Lang => value === 'pt' || value === 'en'

/** ?lang= (link de uma publicação) vence a escolha guardada, que vence o idioma do navegador. */
export function initLanguage() {
  const asked = new URLSearchParams(location.search).get('lang')
  const saved = read(STORAGE_KEY)
  apply(isLang(asked) ? asked : isLang(saved) ? saved : navigator.language?.toLowerCase().startsWith('pt') ? 'pt' : 'en')
  delete document.documentElement.dataset.pending // o texto certo está na tela
}

export function toggleLanguage() {
  const next = lang === 'pt' ? 'en' : 'pt'
  write(STORAGE_KEY, next)
  // O parâmetro venceria a escolha ao recarregar: passa a dizer o mesmo que ela.
  const url = new URL(location.href)
  if (url.searchParams.has('lang')) {
    url.searchParams.set('lang', next)
    history.replaceState(null, '', url)
  }
  apply(next)
}
