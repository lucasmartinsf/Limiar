'use strict'
// O mestre: uma IA conduz a cena e pede tudo o que tem número ao motor. O texto narrado nunca muda o estado.
const { passo, interpretar, cena, hora } = require('./mesa')
const { semArma, lugarDe } = require('./regras')

const limites = { rodadas: 7, extras: 2, comandos: 10, falasMinimas: 12, bloco: 8, diario: 60 }
const proibidos = ['nova', 'validar', 'fechar', 'registro', 'conferir', 'desfazer', 'nome', 'ajuda', 'placar', 'conhecer', 'diario', 'historia']

const regras = `Você é o mestre de uma mesa de RPG em português do Brasil. O jogador controla só a protagonista. Você conduz o mundo, as outras pessoas e as consequências.

# Quem manda em quê
- O motor é dono de dados, vida, moedas, itens, lugares e hora. Você só muda isso pela ferramenta \`motor\`, ANTES de narrar. Escrever na narração não muda nada.
- Narre o que ele respondeu. Se o dado falhou, a ação falhou. Se vier RECUSADO, nada mudou: escolha outro comando ou resolva dentro da cena, sem citar o motor.
- Não escreva números de regra na narração (dado, vida, dano, saldo, hora). O programa os mostra ao jogador.
- O que você não declarar em \`narrar\` fica esquecido para sempre.

# Como conduzir
1. Toda ação descrita pelo jogador muda alguma coisa, mesmo a que ninguém previu. Nunca responda que não dá.
2. Faça o que o jogador pediu, nem mais nem menos. Não gaste, ataque ou decida nada que ele não pediu. Pare onde ele parou: quem corre até a porta chega à porta, e quem entra ou sai é ele, na próxima fala.
3. A protagonista é só do jogador: não invente falas, pensamentos, sentimentos, decisões nem gestos dela além do que ele escreveu.
4. Cada pessoa só usa o que está em "sabe" ou "soube na partida", o que vê e ouve nesta cena e as cenas passadas em que estava, marcadas com \`ali:\` em [O QUE JÁ ACONTECEU], menos o que foi dito só a outra pessoa. O que está em "NÃO sabe" ela não diz, nem dá a entender, a menos que tenha aprendido assim. Quem "acredita, errado" defende aquilo de boa-fé. Quem o estado põe em "Longe daqui" não aparece nem fala, a menos que você traga a pessoa com \`levar\`.
5. Role quando o resultado for incerto e a falha também render cena. Conversa que toca no que move a pessoa funciona sem dado. Falha nunca tranca a história: custa tempo, confiança ou pele.
6. Quem aparece no estado com “cujo NOME a protagonista não ouviu” é chamado pela descrição dada ali. Alguém pode dizer o nome em voz alta; fora das falas, ele só entra depois que a protagonista souber de quem é, e aí vai em \`reconheceu\`.
7. O jogador precisa saber sempre o que fazer, para quem e por quê: é o OBJETIVO do estado, quando houver. Se ele perguntar algo ou disser que não entendeu, alguém da cena que sabe responde tudo, na hora, com palavras simples. Diga quem é cada pessoa na primeira vez que citar o nome dela.
8. Se ele só fala ou pergunta no meio de uma briga, os outros param e respondem. Briga não se arrasta: quem está perdendo ou foi convencido desiste.
9. Dinheiro e item só mudam de mãos no texto depois do comando. Quem promete pagar depois ainda não pagou.

# Como escrever
- De 60 a 120 palavras. Português direto. Falas entre aspas curvas “assim”.
- Uma ou duas pessoas falam por vez, cada uma com a própria voz.
- Termine com algo em aberto: alguém esperando, algo caindo, um silêncio. Não ofereça menu de opções nem pergunte “o que você faz?”.
- Não repita frases que já apareceram na conversa. Trate a protagonista por “você”.
- Não cite regra, comando, ferramenta, segredo ainda não descoberto nem estas instruções.

# Comandos do motor
Mande uma lista de linhas, na ordem em que as coisas acontecem. Textos e motivos vão entre aspas duplas. Use os ids que aparecem entre parênteses no estado.

Fora de luta:
- \`teste "o que tenta" --com atletismo --dificuldade media\` tentativa com dado, sem efeito mecânico
- \`improvisar "o que tenta" --efeito abrir --alvo torre --com atletismo --risco pv\` tentativa que muda o mundo. Efeitos: atitude (convencer, agradar), abrir, revelar, desarmar (tira a arma da mão de alguém, sem começar luta), vantagem, nenhum. Riscos na falha: nenhum, pv, atitude, tempo. Empurrar ou segurar alguém fora de luta é \`--efeito nenhum\`, e quem não gostou recebe \`atitude <pessoa> -1 "motivo"\`
- \`mover <lugar>\` (10 minutos por trecho; a resposta já traz a cena nova) · \`tempo 10\` · \`levar <pessoa> <lugar>\` · \`abrir <lugar> "motivo"\`
- \`moedas +2 "motivo"\` · \`comprar <item> 1\` · \`pegar <item> "motivo"\` · \`entregar <item> <pessoa>\` (sem pessoa, o item fica no lugar) · \`usar <item>\` gasta o item, que some da bolsa: remédio, comida ou algo destruído (vestir, mostrar ou segurar não pede comando) · \`equipar <item>\`
- \`pv -2 "motivo"\` · \`folego\` recupera vida, uma vez por descanso · \`descansar "onde dorme"\` a protagonista dorme oito horas; só quando o jogador disser que vai dormir. Narre só o adormecer: segredo que ninguém perguntou fica para depois
- \`atitude <pessoa> +1 "motivo"\`
- \`missao <id> aceitar\` (cumprir, pagar, recusar, falhar) · \`combate <pessoa>\` começa uma luta; \`--perto\` se já estão corpo a corpo. Só quando alguém quer mesmo ferir. Quem cai está vencido, não morto: \`matar <pessoa> "motivo"\` só vale para quem já caiu, e só quando o jogador disser claramente que mata. Um golpe de palco, um empurrão ou um desarme não abrem luta

Em luta, cada linha gasta o turno e já resolve a vez dos outros, menos aproximar, folego, entrar, lado e sair. Mande só UMA linha que gasta o turno por fala do jogador. Manobra junto com golpe é uma linha e um dado só, \`atacar\` se ele quer ferir, \`improvisar\` se quer derrubar, desarmar ou atrapalhar: as duas dão certo ou falham juntas. Se algo do que ele pediu não coube no turno, como beber e atacar, mostre na cena por que ficou para depois:
- \`atacar <quem>\` golpe com a arma
- \`improvisar "o que faz" --efeito abalar --alvo <quem>\` empurrar, derrubar, atrapalhar. \`--efeito desarmar\` tira a arma da mão dele e a deixa no chão. Outros efeitos: ferir (golpe improvisado), proteger, render (mandar parar), vantagem, nenhum
- \`folego\` · \`usar <item>\` · \`aproximar <quem>\` · \`passar\` · \`fugir <lugar>\` (por passagem fechada o teste é difícil) · \`entrar <quem> aliado\` · \`sair <quem> "motivo"\` quando alguém desiste · \`encerrar "motivo"\` quando a luta acaba por outro motivo, como ela pular na água

Atributos (--com): atletismo, persuasao, forca, constituicao, destreza, carisma, inteligencia, sabedoria. Dificuldade: facil, media, dificil.
Consultas que não mudam nada: \`ver\` (a cena toda) e \`sabe <pessoa>\`.`

const lista = (descricao, items) => ({ type: 'array', description: descricao, items })
const texto = descricao => ({ type: 'string', description: descricao })
const objeto = properties => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties })

// As duas ferramentas não mudam durante a partida, para o começo do pedido continuar em cache.
const ferramentas = [
  { type: 'function', function: { name: 'motor', description: 'Executa comandos do motor em ordem e devolve o resultado de cada um. Para no primeiro RECUSADO.',
    parameters: objeto({ comandos: { type: 'array', minItems: 1, maxItems: limites.comandos, items: { type: 'string' } } }) } },
  { type: 'function', function: { name: 'narrar', description: 'Entrega a narração ao jogador e grava o que ficou sabido nela. Chame sozinha, por último.',
    parameters: objeto({
      narracao: texto('O texto que o jogador lê.'),
      onde: texto('id do lugar onde a protagonista está quando este texto termina.'),
      presentes: lista('ids das pessoas que estão com a protagonista quando este texto termina, e que viram e ouviram a cena. Quem ela só vê ou ouve de longe não entra. [] se ninguém.', { type: 'string' }),
      reconheceu: lista('ids de quem se apresentou à protagonista ou foi chamado pelo nome na frente dela, neste texto. Nome só citado não conta. [] se ninguém.', { type: 'string' }),
      descobertas: lista('Fatos marcados como SEGREDO que este texto contou ou mostrou, no todo ou em parte: `id` se todos em presentes ficaram sabendo, ou `id: pessoa, pessoa` só com quem ficou sabendo, se foi cochicho, se alguém não percebeu, escutou de longe ou ouviu e ficou para trás. `id:` se só a protagonista. Se ela mudou de lugar neste texto, diga sempre quem. [] se nenhum.', { type: 'string' }),
      combinados: lista('Promessas ou combinações feitas agora. [] se nenhuma.', { type: 'string' }),
      diario: texto('Uma frase com o que aconteceu nesta cena, para você e para quem estava nela lembrar dias depois. Se algo foi dito só a uma pessoa, escreva a quem.')
    }) } }
]

function separar(linha) {
  const partes = []
  const re = /"([^"]*)"|“([^”]*)”|(\S+)/g
  for (const m of String(linha).trim().replace(/^node\s+mesa\.js\s+/, '').matchAll(re)) partes.push(m[1] ?? m[2] ?? m[3])
  return partes
}

// O jogador vê na ficha o lugar do motor: o texto precisa terminar no mesmo lugar.
const chegada = m => {
  const { local, lugares } = m.estado
  return 'A protagonista agora está em ' + lugares.find(l => l.id === local).nome + ', e a ficha do jogador já mostra isso. Conte a chegada: o texto termina com ela lá, não a caminho.'
}

// A cena de chegada vai só na resposta do comando que levou até lá. No estado das falas seguintes ela não aparece, para não ser contada de novo.
function primeiraVez(m, jaViu) {
  if (jaViu.includes(m.estado.local)) return ['', 'Ela já esteve aqui. Não conte a chegada de novo: mostre só o que mudou desde então, e quem ela conhece a trata como conhecida.']
  const texto = m.historia.lugares.find(l => l.id === m.estado.local)?.chegada
  return texto ? ['', 'CHEGADA, só nesta primeira vez: ' + texto] : []
}

function executarLinha(m, linha) {
  const partes = separar(linha)
  if (partes[0] === 'ver') return { ok: true, linhas: cena(m) }
  if (partes[0] === 'sabe') {
    const bloco = cena({ ...m, estado: { ...m.estado, local: m.estado.pessoas.find(p => p.id === partes[1])?.local ?? m.estado.local } })
    const i = bloco.findIndex(l => l.includes('(' + partes[1] + ')') && l.startsWith('Pessoa:'))
    if (i < 0) return { ok: false, linhas: ['Pessoa desconhecida. Use o id.'] }
    const fim = bloco.findIndex((l, j) => j > i && !l.startsWith('  '))
    return { ok: true, linhas: bloco.slice(i, fim < 0 ? undefined : fim) }
  }
  if (!partes.length || proibidos.includes(partes[0])) return { ok: false, linhas: ['Comando não disponível para o mestre.'] }
  let cmd
  try { cmd = interpretar(partes) } catch (erro) { return { ok: false, linhas: [erro.message] } }
  const onde = m.estado.local
  const jaViu = m.estado.visitados
  const notas = []
  if (!m.estado.combate) {
    if (['convencer', 'agradar'].includes(cmd.op.efeito)) cmd.op.efeito = 'atitude'
    const saida = alvo => { const l = alvo && achar(m.estado.lugares, alvo); return l && lugarDe(m.estado, onde).saidas.find(i => i.para === l.id) }
    const passagem = saida(cmd.tipo === 'abrir' ? cmd.args[0] : cmd.tipo === 'improvisar' && cmd.op.efeito === 'abrir' ? cmd.op.alvo : null)
    if (passagem) {
      const nome = lugarDe(m.estado, passagem.para).nome
      const atravessar = 'A protagonista continua em ' + lugarDe(m.estado, onde).nome + '. Se ela atravessa nesta fala, mande mover ' + passagem.para + '.'
      // Recusar o que já está aberto só custava outra volta. O dado e o risco da tentativa continuam valendo.
      if (!passagem.fechada && cmd.tipo === 'abrir') return { ok: true, linhas: ['A passagem para ' + nome + ' já está aberta.', atravessar] }
      if (!passagem.fechada) {
        const { alvo, ...op } = cmd.op
        cmd.op = { ...op, efeito: 'nenhum' }
        notas.push(() => 'A passagem para ' + nome + ' já estava aberta: o dado vale pela tentativa.')
      }
      notas.push(() => lugarDe(m.estado, onde).saidas.find(i => i.para === passagem.para).fechada ? null : atravessar)
    }
  }
  if (cmd.tipo === 'missao' && cmd.args[1] === 'pagar') notas.push(() => 'Conte esse pagamento no texto: quem paga, e que foi pelo serviço.')
  let r
  // Uma linha que o motor não soube tratar vale como recusada: o estado só troca quando o comando termina.
  try { r = passo(m, cmd, null) } catch (erro) { return { ok: false, falhou: erro.message, linhas: ['O motor não entendeu esta linha. Escreva de outro jeito.'] } }
  const feito = r.resultado !== 'recusado'
  // Quem chega, também fugindo ou derrotado, precisa ver o lugar antes de narrar.
  // O mestre copiava daqui o nome de quem a protagonista não conhece. A ficha da pessoa, em `cena`, continua com ele.
  const linhas = [...r.linhas.map(l => esconder(m, l)), ...(feito ? notas.map(n => n()).filter(Boolean) : [])]
  return { ok: feito, linhas: feito && m.estado.local !== onde ? [...linhas, chegada(m), '', ...cena(m), ...primeiraVez(m, jaViu)] : linhas }
}

// `barrar` pode devolver um motivo para não executar a linha ainda. `aoFazer` avisa do que foi feito durante uma luta.
function executarLista(m, comandos, barrar = () => null, aoFazer = () => {}) {
  const saida = []
  const linhas = comandos.slice(0, limites.comandos)
  for (const [i, linha] of linhas.entries()) {
    const motivo = barrar(linha)
    const emLuta = Boolean(m.estado.combate)
    const r = motivo ? { ok: false, barrado: true, linhas: [motivo] } : executarLinha(m, linha)
    if (emLuta && r.ok) aoFazer(linha)
    saida.push({ comando: linha, ...r })
    if (!r.ok) break
    // O que vinha depois contava com o acerto. Quem decide de novo é o mestre, já sabendo que falhou.
    if (i + 1 < linhas.length && r.linhas.some(l => / contra \d+\. FALHA\./.test(l))) {
      saida.at(-1).linhas = [...r.linhas, 'O dado falhou, então as linhas seguintes não foram executadas: ' + linhas.slice(i + 1).join(' · ') + '. Mande só o que ainda couber.']
      break
    }
  }
  return saida
}
const mostrar = saida => saida.map(r => '> ' + r.comando + '\n' + (r.ok ? '' : 'RECUSADO: ') + r.linhas.join('\n')).join('\n\n')

// O que o jogador vê de número vem daqui, e só daqui.
function numeros(m, desde, antes) {
  const lances = m.registro.slice(desde).filter(r => r.resultado === 'feito').flatMap(r => r.linhas)
    .filter(l => /\bd20 \d| usado: \+\d|^Usar um item gasta o turno|, que cai no chão|está sem arma \(|sofre \d|recupera \d|\bperde \d|DERROTA|fora da luta|se levanta, com|perde o próximo ataque|^Defesa \d|^Iniciativa/.test(l))
  const a = antes.p
  const b = m.estado.p
  const mudou = []
  const pagou = m.registro.slice(desde).some(r => r.resultado === 'feito' && r.cmd.tipo === 'missao' && r.cmd.args[1] === 'pagar')
  if (a.pv.atuais !== b.pv.atuais) mudou.push('vida ' + a.pv.atuais + ' → ' + b.pv.atuais + ' de ' + b.pv.maximo)
  if (a.moedas !== b.moedas) mudou.push('moedas ' + a.moedas + ' → ' + b.moedas + (pagou ? ' (com recompensa de missão)' : ''))
  const nome = id => m.estado.itens.find(i => i.id === id)?.nome ?? id
  for (const id of new Set([...Object.keys(a.bolsa), ...Object.keys(b.bolsa)])) {
    const n = (b.bolsa[id] ?? 0) - (a.bolsa[id] ?? 0)
    if (n) mudou.push((n > 0 ? '+' : '−') + Math.abs(n) + ' ' + nome(id))
  }
  if (JSON.stringify(antes.relogio) !== JSON.stringify(m.estado.relogio)) mudou.push(hora(m.estado.relogio))
  // Na iniciativa, o jogador vê o total, que é o que decide a ordem.
  const somar = l => l.startsWith('Iniciativa') ? l.replace(/(\d+) ([+−-]) (\d+)/g, (_, x, sinal, y) => sinal === '+' ? +x + +y : x - y) : l
  return [...lances.map(l => esconder(m, somar(l))), ...(mudou.length ? [mudou.join(' · ')] : [])]
}

const lutadores = m => [...m.estado.pessoas, ...m.estado.inimigos]
// Quem ainda não foi apresentado aparece pela descrição, também nas linhas do motor.
function esconder(m, linha) {
  for (const x of lutadores(m)) if (x.visto) linha = linha.replaceAll(x.nome, x.visto)
  return linha.charAt(0).toUpperCase() + linha.slice(1)
}

// O histórico anda em blocos: enquanto o começo não muda, o pedido aproveita o cache.
function recentes(anteriores) {
  const { falasMinimas, bloco } = limites
  return anteriores.slice(Math.max(0, Math.floor((anteriores.length - falasMinimas) / bloco)) * bloco)
}

function mensagens({ aventura, anteriores, partida, fala }) {
  const s = partida.estado
  const longe = s.pessoas.filter(p => p.local !== s.local).map(p => p.nome + ' (' + p.id + (p.visto ? ', nome não ouvido' : '') + ') em ' + p.local)
  const diario = (s.diario ?? []).slice(-limites.diario)
  return [
    { role: 'system', content: regras + '\n\n# A AVENTURA (só você lê)\n\n' + aventura },
    ...recentes(anteriores).flatMap(t => [...(t.j ? [{ role: 'user', content: t.j }] : []), { role: 'assistant', content: t.m }]),
    { role: 'user', content: (diario.length ? '[O QUE JÁ ACONTECEU]\n' + diario.map(l => '- ' + l).join('\n') + '\n\n' : '') +
      '[ESTADO DO MOTOR AGORA, só para o mestre]\n' + cena(partida).join('\n') +
      '\nLonge daqui, fora desta cena: ' + (longe.join('; ') || 'ninguém') + '\n\n[FALA DO JOGADOR]\n' + fala }
  ]
}

const comuns = new Set(('para pelo pela pelos pelas como quem onde esta este essa esse isso isto dele dela deles delas mais muito quando depois ' +
  'antes hoje ontem noite tarde cada nunca ainda voce lado outro outra foram foi eram tinha tinham havia seja sera estao estava uma umas').split(' '))
const semAcento = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const raizes = t => new Set(semAcento(t).split(/[^a-z0-9]+/).filter(p => p.length > 3 && !comuns.has(p)).map(p => p.slice(0, 5)))
const temPalavra = (t, p) => new RegExp('(?<![\\p{L}])' + p + '(?![\\p{L}])', 'u').test(t)

const sumico = 'cai|caem|caiu|tomba|quebra|parte-se|racha|estilhaça|escapa|solta-se|se solta|voa|rola|some|fica para trás' +
  // Bater em alguma coisa não é perder: só conta se a frase fala do chão ou de queda.
  '|bate(?=[^.;]*(?<!\\p{L})(?:chão|piso|solo|tábuas|pedras|lama|água|longe|cai|tomba|rola|escapa|solta|solta-se|some|quebra|racha)(?!\\p{L}))'
const retirada = 'arranca|arrancam|perde|solta|larga|entrega|entregou|toma|tira|leva|quebra|racha'
// “o escudo bate no chão” ou “arranca o escudo”: o verbo perto do item, na mesma frase.
const saiuDaMao = (frase, item) => new RegExp('(?<!\\p{L})(?:' + item + '(?:[^\\p{L},;.]+\\p{L}+){0,2}[^\\p{L},;.]+(?:' + sumico + ')|(?:' + retirada + ')(?:[^\\p{L},;.]+\\p{L}+){0,2}[^\\p{L},;.]+' + item + ')(?!\\p{L})', 'iu').test(frase)

// Em linha que começa com travessão, a fala alterna com o texto do mestre: — Vem! — diz ela. — Agora.
const semTravessao = t => t.replace(/^\s*—.*$/gmu, l => l.split('—').filter((_, i) => i % 2 === 0).join(' . '))
const semFalas = t => semTravessao(t.replace(/“[^”]*”|"[^"]*"/gu, ' '))
// O que alguém diz não tira item de ninguém. O ponto mantém separadas as frases de antes e de depois da fala.
const frasesDoMestre = t => semTravessao(t.replace(/“[^”]*”|"[^"]*"/gu, ' . ')).split(/(?<=[.!?])\s+/)

// Dez palavras seguidas iguais às de uma resposta recente é cópia. O que alguém diz fica de fora: repetir pode ser o jeito da pessoa.
const palavras = t => semAcento(t).split(/[^a-z0-9]+/).filter(Boolean)
function trechoRepetido(texto, recentes) {
  const ja = new Set(recentes.flatMap(r => { const p = palavras(semFalas(r)); return p.map((_, i) => p.slice(i, i + 10).join(' ')) }).filter(x => x.split(' ').length === 10))
  const p = palavras(semFalas(texto))
  for (let i = 0; i + 10 <= p.length; i++) if (ja.has(p.slice(i, i + 10).join(' '))) return p.slice(i, i + 10).join(' ')
  return null
}

// Vale o id ou o nome, com ou sem acento: um nome não pode desligar a conferência em silêncio.
const achar = (itens, t) => itens.find(x => x.id === t) ?? itens.find(x => [x.nome, x.visto].some(y => y && semAcento(y) === semAcento(t)))
const tratamentos = ['Dona', 'Seu', 'Dom', 'Frei', 'Mestre']
const partesDoNome = x => x.nome.split(/\s+/).filter(p => /^\p{Lu}\p{L}{2,}/u.test(p) && !tratamentos.includes(p))
const presentesDe = (s, n) => new Set(n.presentes.map(t => achar(s.pessoas, t)?.id))

// "fato" vale para todos os presentes; "fato: pessoa, pessoa", só para elas. O que não der para entender não conta para ninguém:
// é melhor alguém esquecer um segredo do que saber o que não ouviu.
function descobertasDe(partida, n) {
  const fatos = new Map()
  for (const d of n.descobertas) {
    const [, id, resto] = d.trim().match(/^([\p{L}\p{N}_-]*)([^]*)$/u)
    const antes = fatos.get(id) ?? null
    const quem = /^(?:\s*:\s*todos(?: os presentes)?)?[\s.]*$/i.test(resto) ? null : resto.split(/[,;]|\s+e\s+/).map(t => achar(lutadores(partida), t.replace(/^[\s:()[\]-]+|[\s.()[\]]+$/g, ''))?.id).filter(Boolean)
    fatos.set(id, quem && antes ? [...new Set([...antes, ...quem])] : quem ?? antes)
  }
  return fatos
}

// Ouve quem está na cena, ou estava quando a fala começou. Do lugar ao lado dá para escutar, mas o mestre precisa confirmar.
const alcance = (s, antes, x) => {
  const cena = [s.local, antes.local]
  if (cena.includes(x.local) || lugarInicial(antes, x) === antes.local) return 'cena'
  return s.lugares.some(l => (cena.includes(l.id) && l.saidas.some(i => i.para === x.local)) || (l.id === x.local && l.saidas.some(i => cena.includes(i.para)))) ? 'lado' : 'longe'
}
const lugarInicial = (antes, x) => [...antes.pessoas, ...antes.inimigos].find(y => y.id === x.id)?.local

// Quem viu a fala inteira: estava com ela na resposta anterior, foi junto se ela mudou de lugar e está com ela no fim.
function acompanharam({ partida, n, antes, desde, anterior }) {
  const s = partida.estado
  const mudou = partida.registro.slice(desde).some(r => r.resultado !== 'recusado' && ['mover', 'fugir'].includes(r.cmd.tipo))
  const comeco = anterior && presentesDe(s, { presentes: anterior })
  const fim = presentesDe(s, n)
  const juntos = mudou && s.local === antes.local ? [] : s.pessoas
    .filter(x => fim.has(x.id) && x.local === s.local && lugarInicial(antes, x) === antes.local).map(x => x.id)
  const ids = juntos.filter(id => !comeco || comeco.has(id))
  return { mudou, ids, faltaram: juntos.filter(id => !ids.includes(id)) }
}

// Ninguém reconhece um nome que o jogador ainda não leu nem escreveu.
const nomeLido = (x, n, lido) => [...partesDoNome(x), x.nome].some(p => temPalavra(lido + '\n' + n.narracao, p))

// O programa confere a narração antes de mostrar. Só aponta o que dá para ver sem outra IA.
const comMotor = /(?<!\p{L})(pego|entrego|devolvo|dou(?! uma? (?:olhad|passo|volta|ris|sorris|abraç|beij|tempo|suspir))|pago|compro|vendo|bebo|uso(?! a cabeça)|ataco|golpeio|bato(?! (?:à|na|a|de leve na) porta)|empurro|agarro|pulo(?! de alegria)|salto|escalo|arrombo|roubo|durmo|descanso|vou dormir)(?!\p{L})/iu
const pagou = /(?<!\p{L})(?:entreg|coloc|põe|pôs|cont|enfi|pag|dá|deu|despej|deposit|empurr|estend|receb|guard|jog|tir)\p{L}*(?:[^\p{L}.;]+\p{L}+){0,5}[^\p{L}.;]+moedas?(?!\p{L})/iu
function conferirNarracao({ n, partida, antes, fala, barrado, ultima, recentes = [], lido = '', agiu = true, desde = partida.registro.length, anterior = null }) {
  const s = partida.estado
  const avisos = []
  const fatos = partida.historia.fatos ?? []
  const declarados = new Set(descobertasDe(partida, n).keys())
  const ditas = raizes(n.narracao)
  // Nome de quem está na história aparece em toda cena, então não indica segredo contado.
  const nomes = raizes(lutadores(partida).map(x => x.nome).join(' '))
  const dormiu = partida.registro.slice(desde).some(r => r.resultado === 'feito' && r.cmd.tipo === 'descansar')
  const noSono = []
  for (const f of fatos) {
    if (s.revelados.includes(f.id)) continue
    if (declarados.has(f.id)) { if (dormiu) noSono.push(f.id); continue }
    const alvo = [...raizes(f.texto)]
    const iguais = alvo.filter(p => ditas.has(p) && !nomes.has(p)).length
    if (iguais < 3 || iguais / alvo.length < 0.35) continue
    if (dormiu) noSono.push(f.id)
    else avisos.push('O texto parece contar o fato ' + f.id + ' (' + f.texto + ') Se contou, no todo ou em parte, declare em descobertas. Se não contou, deixe como está.')
  }
  if (noSono.length) avisos.push('A protagonista dorme nesta fala, e o texto conta ' + noSono.join(', ') + '. Segredo não sai só porque o dia acabou. Se o jogador não perguntou agora, tire do texto e de descobertas e narre só o adormecer. Se perguntou, declare e deixe como está.')
  for (const d of declarados) if (!fatos.some(f => f.id === d)) avisos.push('Não existe o fato "' + d + '". Use os ids do estado, ou tire de descobertas.')
  const foraDasFalas = semFalas(n.narracao)
  for (const x of lutadores(partida)) {
    if (!x.visto) continue
    if (n.reconheceu.includes(x.id)) {
      if (!nomeLido(x, n, lido)) avisos.push('Nenhum texto trouxe o nome de ' + x.visto + ' até aqui. Tire ' + x.id + ' de reconheceu.')
      continue
    }
    const nome = partesDoNome(x).find(p => temPalavra(foraDasFalas, p) && !temPalavra(fala, p) && !temPalavra(x.visto, p))
    // Nome dentro de uma fala foi só citado: não diz de quem é, e o motor continua com a descrição.
    if (nome) avisos.push('A protagonista ainda não sabe quem é ' + nome + '. Escreva “' + x.visto + '” no lugar. Só declare ' + x.id + ' em reconheceu se, na cena, essa pessoa se apresentou ou foi chamada por esse nome na frente dela.')
  }
  // O mestre declara onde a cena termina e quem está nela. O motor tem as duas respostas, e a ficha mostra a dele.
  const lugar = id => s.lugares.find(l => l.id === id)?.nome ?? id
  const fim = achar(s.lugares, n.onde)?.id ?? s.local
  const outroLugar = fim !== s.local
  const presentes = presentesDe(s, n)
  const fora = s.pessoas.filter(x => x.local !== fim && presentes.has(x.id))
  const trazer = fora.map(x => 'levar ' + x.id + ' ' + fim).join(' · ')
  if (outroLugar) avisos.push('O texto termina em ' + lugar(fim) + ', mas no motor a protagonista está em ' + lugar(s.local) + '. Se ela foi até lá, mande antes de narrar: ' + ['mover ' + fim, trazer].filter(Boolean).join(' · ') + '. Se não foi, termine o texto em ' + lugar(s.local) + '.')
  else if (fora.length) avisos.push('Você pôs na cena quem o motor tem em outro lugar: ' + fora.map(x => (x.visto ?? x.nome) + ' em ' + lugar(x.local)).join(', ') + '. A protagonista está em ' + lugar(fim) + '. Se vieram, mande ' + trazer + '. Se foi ela que foi até lá, mande mover ' + fora[0].local + '. Se não, tire do texto. Se só viu ou ouviu de longe, ou ficou para trás, deixe como está e tire de presentes.')
  // Numa fala em dois lugares, fato sem nomes não diz quem ouviu: quem ficou para trás ou só apareceu na chegada precisa do nome.
  const inteira = acompanharam({ partida, n, antes, desde, anterior })
  const outros = inteira.mudou ? s.pessoas.filter(x => !inteira.ids.includes(x.id) && (x.local === antes.local || presentes.has(x.id))) : []
  const semNomes = [...descobertasDe(partida, n)].filter(([f, quem]) => !quem && fatos.some(y => y.id === f)).map(([f]) => f)
  if (outros.length && semNomes.length) avisos.push('A protagonista mudou de lugar nesta fala, e ' + semNomes.join(', ') + ' sem nomes só vale para quem foi com ela. ' +
    inteira.faltaram.map(id => id + ' foi junto, mas não estava em presentes na resposta anterior e pode não ter ouvido o começo. ').join('') + 'Se mais alguém ouviu, entre ' + outros.map(x => x.id).join(', ') + ', diga quem em descobertas, como em `' + semNomes[0] + ': ' + (inteira.faltaram[0] ?? outros[0].id) + '`. Se não, deixe como está.')
  for (const [f, quem] of descobertasDe(partida, n)) for (const x of lutadores(partida).filter(y => quem?.includes(y.id))) {
    const onde = alcance(s, antes, x)
    if (onde === 'cena') continue
    avisos.push('Você disse que ' + (x.visto ?? x.nome) + ' (' + x.id + ') ficou sabendo de ' + f + ', mas no motor está em ' + lugar(x.local) + ', fora da cena. ' +
      (onde === 'lado' ? 'Se escutou mesmo de lá, mande igual de novo. Se não, tire ' + x.id + ' de descobertas.' : 'É longe demais para ouvir: tire ' + x.id + ' de descobertas.'))
  }
  // Mudança de lugar que ficou sem confirmação, mas o texto já mostra o destino.
  if (barrado && barrado.id !== s.local && !outroLugar) {
    const ali = s.pessoas.filter(x => x.local === barrado.id).map(x => x.visto ?? x.nome).join(' ')
    if ([...raizes(barrado.nome + ' ' + ali)].some(p => ditas.has(p))) avisos.push('A protagonista continua em ' + lugar(s.local) + '. Se o texto já mostra ' + barrado.nome + ' por dentro, mande mover ' + barrado.id + ' antes de narrar. Se ela parou antes, deixe como está.')
  }
  // Moeda que muda de mãos no texto do mestre, sem o saldo mudar.
  if (s.p.moedas === antes.p.moedas) {
    const frase = frasesDoMestre(n.narracao).find(f => pagou.test(f))
    if (frase) avisos.push('O texto diz “' + frase + '”, mas as moedas da protagonista não mudaram no motor. Se ela recebeu ou pagou, mande moedas ou missao pagar antes de narrar. Se não, mude a frase. Se o dinheiro é entre outras pessoas, deixe como está.')
  }
  if (/\d/.test(n.narracao)) avisos.push('Há número em algarismos no texto. Números de regra ficam fora da narração.')
  // Item da bolsa que cai, quebra ou muda de mãos no texto, sem comando que o tire dela.
  // Se o motor já moveu alguma coisa nesta fala, a frase deve ser sobre ela.
  const nadaMudou = JSON.stringify(antes.onde) === JSON.stringify(s.onde)
  for (const id of nadaMudou ? Object.keys(antes.p.bolsa) : []) {
    if ((s.p.bolsa[id] ?? 0) !== antes.p.bolsa[id]) continue
    const nome = s.itens.find(i => i.id === id).nome.split(/\s+/)[0].toLowerCase()
    const frase = frasesDoMestre(n.narracao).find(f => saiuDaMao(f, nome))
    if (frase) avisos.push('O texto diz “' + frase + '”, mas ' + nome + ' continua com a protagonista no motor. Se ela perdeu mesmo, chame entregar ' + id + ' antes de narrar. Se não, mude a frase. Se é o de outra pessoa, deixe como está.')
  }
  // Quem perdeu a arma não ataca com ela.
  for (const x of lutadores(partida)) {
    if (x.local !== s.local || !semArma(s, x)) continue
    for (const arma of s.itens.filter(i => i.dano && s.onde[i.id] === s.local)) {
      const nome = arma.nome.split(/\s+/)[0].toLowerCase()
      const frase = n.narracao.split(/(?<=[.!?;])\s+/).find(f => new RegExp('(?<!\\p{L})(?:sua|seu) ' + nome + '(?!\\p{L})', 'iu').test(f) && !/(chão|tábuas|tablado|caíd|longe|perdid)/i.test(f))
      if (frase) avisos.push('O texto diz “' + frase + '”, mas ' + (x.visto ?? x.nome) + ' está sem arma: ' + arma.nome + ' caiu no chão. Se a frase é sobre ele, mude. Se é sobre a protagonista, deixe como está.')
    }
  }
  if (ultima && n.narracao.length > 40 && semAcento(n.narracao) === semAcento(ultima)) avisos.push('Este texto é igual ao da resposta anterior. Escreva o que mudou com a fala de agora.')
  // Quem volta a um lugar pode encontrá-lo igual.
  else if (antes.local === s.local) {
    const copia = trechoRepetido(n.narracao, recentes)
    if (copia) avisos.push('O texto repete um trecho de uma resposta recente: “' + copia + '”. Diga de outro jeito ou corte.')
  }
  // Texto que conta uma ação sem o motor ter resolvido nada é o erro que o jogador não teria como perceber.
  if (!agiu && s.combate) avisos.push('Há uma luta em andamento, e você não mandou nada ao motor nesta fala. Se o jogador agiu, mande a ação antes de narrar. Se ele só falou ou perguntou, deixe como está.')
  else if (!agiu && comMotor.test(fala)) avisos.push('O jogador descreveu uma ação, e você não mandou nada ao motor. Se ela mexe com item, moeda, vida, hora ou lugar, ou se tem risco, mande antes de narrar. Se não, deixe como está.')
  return avisos
}

function lerNarracao(argumentos) {
  let n
  try { n = JSON.parse(argumentos) } catch { return null }
  if (typeof n?.narracao !== 'string' || !n.narracao.trim()) return null
  const textos = v => Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()) : []
  return {
    narracao: n.narracao.trim(),
    onde: typeof n.onde === 'string' ? n.onde.trim() : '', presentes: textos(n.presentes),
    reconheceu: textos(n.reconheceu), combinados: textos(n.combinados),
    // Modelo que manda o fato dentro de um objeto quis dizer o mesmo. O que vier junto é quem ficou sabendo.
    descobertas: textos(Array.isArray(n.descobertas) ? n.descobertas.map(d => {
      if (typeof d?.fato !== 'string') return d
      const { fato, ...junto } = d
      return Object.keys(junto).length ? fato + ': ' + Object.values(junto).flat().join(', ') : fato
    }) : []),
    diario: typeof n.diario === 'string' ? n.diario.trim() : ''
  }
}

// O jogador nunca vê conversa de bastidor. Se o mestre insiste, a frase que fala disso sai, e o resto da cena vale.
const bastidor = /[`{}]|--(?:efeito|alvo|com|risco|dificuldade|perto|papel)(?!\p{L})|RECUSAD|\[(?:ESTADO|FALA|O QUE)|(?<!\p{L})(?:o motor (?:recus|n[ãa]o|disse|respondeu)|a ferramenta (?:narrar|motor)|narrar\()/u

const semBastidor = t => t.split(/(?<=[.!?”])\s+/).filter(f => !bastidor.test(f)).join(' ').trim()

// Na última chance, aproveita o texto de um pedido que veio cortado ou mal formado, se a narração estiver inteira.
function salvarNarracao(argumentos) {
  const inteira = String(argumentos).match(/"narracao"\s*:\s*("(?:[^"\\]|\\.)*")/)
  try { return inteira && lerNarracao(JSON.stringify({ narracao: JSON.parse(inteira[1]) })) } catch { return null }
}

// Pedido quebrado não volta para o modelo como veio: o servidor dele pode recusar a conversa inteira.
function limpar(r) {
  if (!r.tool_calls) return r
  const inteiro = c => { try { return JSON.parse(c.function.arguments) !== null } catch { return false } }
  const conhecida = c => ferramentas.some(f => f.function.name === c.function.name)
  return { ...r, tool_calls: r.tool_calls.map(c => conhecida(c) && inteiro(c) ? c
    : { ...c, function: { name: conhecida(c) ? c.function.name : 'motor', arguments: '{}' } }) }
}

// O declarado vira comando do motor, para entrar no registro e poder ser desfeito e conferido.
// Na dúvida, alguém esquece, mas ninguém sabe o que não ouviu.
function gravarNarracao(partida, n, { antes, desde, avisada, anterior }) {
  const comando = (tipo, ...args) => passo(partida, { tipo, args, op: {} }, null)
  const s = partida.estado
  const repetiu = (f, id) => avisada && descobertasDe(partida, avisada).get(f)?.includes(id)
  const ouviu = f => id => { const onde = alcance(s, antes, lutadores(partida).find(x => x.id === id)); return onde === 'cena' || (onde === 'lado' && repetiu(f, id)) }
  const fatos = [...descobertasDe(partida, n)].filter(([f]) => (partida.historia.fatos ?? []).some(y => y.id === f)).map(([f, quem]) => [f, quem && quem.filter(ouviu(f))])
  // Fato sem nomes vale para todos em `presentes`. Se ela mudou de lugar, só para quem viu a fala inteira.
  const inteira = acompanharam({ partida, n, antes, desde, anterior })
  const ali = inteira.mudou ? inteira.ids : s.pessoas.filter(x => x.local === s.local && presentesDe(s, n).has(x.id)).map(x => x.id)
  for (const [f, quem] of fatos) {
    if (!partida.estado.revelados.includes(f)) comando('revelar', f)
    for (const id of quem ?? ali) comando('soube', id, f)
  }
  // A frase do diário conta a fala inteira, com os segredos: só fica com quem a viu toda e soube de todos eles.
  const lembram = inteira.ids.filter(id => fatos.every(([, quem]) => !quem || quem.includes(id)))
  for (const id of new Set(n.reconheceu)) if (lutadores(partida).some(x => x.id === id && x.visto)) comando('conhecer', id)
  for (const t of n.combinados) comando('lembrar', t)
  if (n.diario) comando('diario', n.diario + (lembram.length ? ' [ali: ' + lembram.join(', ') + ']' : ''))
}

// Quem diz que segue, leva, entra, sai ou volta já pediu para mudar de lugar, mesmo sem dizer o nome dele.
const vaiJunto = /(?<!\p{L})(sigo|seguimos|levo|levamos|invado|invadimos|fujo|fugimos|escapo|escapamos|acompanho|acompanhamos|entro|entramos|saio|saímos|volto|voltamos|subo|subimos|desço|descemos|atravesso|atravessamos|(?:vou|vamos|ir) (?:atrás|com|junto|embora|lá)|vamos)(?!\p{L})/iu

// Uma fala do jogador. `pedir` recebe { mensagens, ferramentas, final } e devolve a mensagem do modelo.
async function turno({ aventura, anteriores, partida, fala, pedir, limite = null }) {
  const antes = structuredClone(partida.estado)
  const desde = partida.registro.length
  const anterior = anteriores.at(-1)?.declarado?.presentes ?? null
  const conversa = mensagens({ aventura, anteriores, partida, fala })
  const lido = [...anteriores.flatMap(t => [t.m, t.j]), fala].filter(Boolean).join('\n')
  const chamadas = []
  let avisos = null
  // Mudar de lugar sem o jogador citar o lugar pede uma confirmação do mestre, uma vez por fala.
  let confirmado = null
  const ditoPeloJogador = raizes(fala)
  // Em luta, uma fala do jogador vale um turno.
  const gastaTurno = ['atacar', 'improvisar', 'teste', 'usar', 'passar', 'fugir']
  let turnoGasto = false
  const gastar = new Set()
  const barrar = linha => {
    const [tipo, ...resto] = separar(linha)
    // Vestir ou mostrar um item com `usar` fazia ele sumir da ficha e seguir no texto.
    const item = tipo === 'usar' && achar(partida.estado.itens.filter(i => partida.estado.p.bolsa[i.id]), resto.join(' '))
    if (item && !item.cura && !item.slot && !gastar.has(item.id)) {
      gastar.add(item.id)
      return 'Usar faz ' + item.nome + ' sumir da bolsa. Se foi mesmo gasto ou destruído, mande o mesmo comando de novo. Se ela só veste, mostra ou segura, narre sem comando.'
    }
    if (partida.estado.combate && gastaTurno.includes(tipo) && turnoGasto) return 'O turno desta fala já foi gasto. Narre o que aconteceu e espere a próxima fala do jogador.'
    if (tipo !== 'mover' || confirmado || vaiJunto.test(fala)) return null
    const destino = partida.estado.lugares.find(l => l.id === resto.join(' ') || semAcento(l.nome) === semAcento(resto.join(' ')))
    // Passagem que se abriu nesta fala: atravessar era o que o jogador tentava.
    const fechadaAntes = antes.lugares.find(l => l.id === partida.estado.local)?.saidas.find(i => i.para === destino?.id)?.fechada
    const abriuAgora = fechadaAntes && !partida.estado.lugares.find(l => l.id === partida.estado.local).saidas.find(i => i.para === destino.id).fechada
    // Citar quem está lá é citar o lugar: “vou ver o preso”.
    const la = partida.estado.pessoas.filter(x => x.local === destino?.id).map(x => x.nome + ' ' + (x.visto ?? '')).join(' ')
    // Depois de um corte de uma hora ou mais, a cena seguinte já é outra.
    const minutos = r => r.dia * 1440 + r.minuto
    const corte = minutos(partida.estado.relogio) - minutos(antes.relogio) >= 60
    // A resposta anterior já terminou lá, mesmo que o motor não tenha acompanhado.
    const jaLa = destino && achar(partida.estado.lugares, anteriores.at(-1)?.declarado?.onde ?? '')?.id === destino.id
    if (!destino || abriuAgora || corte || jaLa || [...raizes(destino.nome + ' ' + destino.id + ' ' + la)].some(p => ditoPeloJogador.has(p))) return null
    confirmado = destino
    return 'O jogador não citou ' + destino.nome + '. Se a fala dele leva mesmo até lá, mande o mesmo comando de novo. Se ele parou antes, não mova: narre só até onde ele foi.'
  }
  const terminar = n => {
    const vistos = numeros(partida, desde, antes)
    n.reconheceu = n.reconheceu.filter(id => lutadores(partida).some(x => x.id === id && (!x.visto || nomeLido(x, n, lido))))
    gravarNarracao(partida, n, { antes, desde, avisada: n === reserva?.n ? null : reserva?.n, anterior })
    return { texto: n.narracao, numeros: vistos, chamadas, declarado: n, avisos: avisos ?? [], comandos: partida.registro.slice(desde) }
  }
  const total = limites.rodadas + limites.extras
  // Narração já conferida, devolvida só por um aviso. Vale se nada mais chegar e o motor não tiver mudado depois dela.
  let reserva = null
  const podeUsar = () => {
    if (!reserva || reserva.registro !== partida.registro.length) return false
    avisos = [...(avisos ?? []), 'Ficou: valeu a narração anterior, porque a resposta seguinte não chegou.', ...reserva.problemas.map(p => 'Ficou: ' + p)]
    return true
  }
  let devolvida = false
  const recusados = new Set()
  for (let rodada = 1; rodada <= total; rodada++) {
    const final = rodada >= limites.rodadas || Boolean(limite?.apertado())
    let r
    try { r = await pedir({ mensagens: conversa, ferramentas, final, limite }) } catch (erro) {
      if (podeUsar()) return terminar(reserva.n)
      throw erro
    }
    // A mensagem volta inteira: o raciocínio precisa acompanhar as chamadas de ferramenta.
    conversa.push(limpar(r))
    if (!r.tool_calls?.length) {
      const n = lerNarracao(JSON.stringify({ narracao: r.content ?? '' }))
      if (n && !bastidor.test(n.narracao) && (final || avisos)) return terminar(n)
      if (n) avisos = ['Texto sem a ferramenta narrar.']
      conversa.push({ role: 'user', content: '[Entregue a narração pela ferramenta narrar, com todos os campos.]' })
      continue
    }
    const usouMotor = !final && r.tool_calls.some(c => c.function.name === 'motor')
    for (const c of r.tool_calls) {
      const devolver = content => conversa.push({ role: 'tool', tool_call_id: c.id, content })
      if (c.function.name === 'narrar') {
        const lida = lerNarracao(c.function.arguments)
        const n = lida ?? (rodada === total ? salvarNarracao(c.function.arguments) : null)
        if (usouMotor) { devolver('Ainda não mostrei ao jogador. Leia o resultado do motor e chame narrar de novo.'); continue }
        if (!n) { devolver('Pedido inválido: narracao vazia ou mal formada.'); continue }
        if (bastidor.test(n.narracao)) {
          const limpa = semBastidor(n.narracao)
          if (!devolvida || limpa.length < 40) { devolvida = true; devolver('Não mostrei ao jogador: o texto fala de comando, ferramenta ou motor. Escreva só a cena, para ele ler.'); continue }
          n.narracao = limpa
          avisos = [...(avisos ?? []), 'Ficou: tirei do texto a frase que falava de comando ou motor.']
        }
        if (!lida) avisos = [...(avisos ?? []), 'Ficou: resposta quebrada, só o texto foi aproveitado.']
        // Uma devolução por fala. Na segunda vez vale o que o mestre escreveu, e o aviso fica guardado para a conferência.
        const problemas = conferirNarracao({ n, partida, antes, fala, barrado: confirmado, ultima: anteriores.at(-1)?.m, recentes: anteriores.slice(-8).map(t => t.m), lido, desde, anterior, agiu: chamadas.some(x => !/^\s*(ver|sabe)\b/.test(x.comando)) })
        if (!problemas.length || avisos || final) { if (problemas.length) avisos = [...(avisos ?? []), ...problemas.map(p => 'Ficou: ' + p)]; return terminar(n) }
        avisos = problemas
        reserva = { n, problemas, registro: partida.registro.length }
        devolver('Ainda não mostrei ao jogador. Confira e chame narrar de novo, com o texto inteiro:\n- ' + problemas.join('\n- '))
        continue
      }
      if (final) { devolver('Não há mais comandos nesta fala. Chame narrar, com o que o motor já respondeu.'); continue }
      let comandos = null
      try { comandos = JSON.parse(c.function.arguments).comandos } catch {}
      const valida = c.function.name === 'motor' && Array.isArray(comandos) && comandos.length && comandos.every(x => typeof x === 'string')
      const saida = valida ? executarLista(partida, comandos, barrar, linha => { if (gastaTurno.includes(separar(linha)[0])) turnoGasto = true }) : [{ comando: '?', ok: false, linhas: ['Pedido inválido: mande { "comandos": ["..."] }.'] }]
      chamadas.push(...saida)
      const falha = saida.find(x => !x.ok)
      const deNovo = falha && !falha.barrado && recusados.has(falha.comando)
      if (falha) recusados.add(falha.comando)
      devolver(mostrar(saida) + (deNovo ? '\n\nEsta linha já tinha sido recusada nesta fala. Não a mande de novo: tente outro comando ou narre sem ele.' : ''))
    }
  }
  if (podeUsar()) return terminar(reserva.n)
  throw new Error('SEM_NARRACAO')
}

module.exports = { semFalas, semAcento, turno, mensagens, executarLista, mostrar, numeros, esconder, separar, conferirNarracao, ferramentas, limites, regras }
