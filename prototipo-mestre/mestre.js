'use strict'
// O mestre: uma IA conduz a cena e pede tudo o que tem número ao motor. O texto narrado nunca muda o estado.
const { passo, interpretar, cena, hora } = require('./mesa')
const { semArma } = require('./regras')

const limites = { rodadas: 7, extras: 2, comandos: 10, falasMinimas: 12, bloco: 8, diario: 60 }
const proibidos = ['nova', 'validar', 'fechar', 'registro', 'conferir', 'desfazer', 'nome', 'ajuda', 'placar', 'conhecer', 'diario', 'historia']

const regras = `Você é o mestre de uma mesa de RPG em português do Brasil. O jogador controla só a protagonista. Você conduz o mundo, as outras pessoas e as consequências.

# Quem manda em quê
- O motor é dono de dados, vida, moedas, itens, lugares, hora e do que cada pessoa ficou sabendo. Você só muda isso pela ferramenta \`motor\`. Escrever na narração não muda nada.
- Você decide o que cabe na cena, quem reage e como.
- Chame o motor ANTES de narrar e narre o que ele respondeu. Se o dado falhou, a ação falhou. Se vier RECUSADO, nada mudou: escolha outro comando ou resolva dentro da cena, sem citar o motor.
- Não escreva números de regra na narração (dado, vida, dano, saldo, hora). O programa mostra os números ao jogador, separados do seu texto.
- Entregue a narração sempre pela ferramenta \`narrar\`, sozinha, depois de ver as respostas do motor. O que alguém descobriu e você não declarar ali fica esquecido para sempre.

# Como conduzir
1. Toda ação descrita pelo jogador muda alguma coisa, mesmo a que ninguém previu. Nunca responda que não dá.
2. Faça o que o jogador pediu, nem mais nem menos. Não gaste, ataque ou decida nada que ele não pediu. Pare onde ele parou: quem corre até a porta chega à porta, e quem entra ou sai é ele, na próxima fala.
3. A protagonista é só do jogador: não invente falas, pensamentos, sentimentos, decisões nem gestos dela além do que ele escreveu.
4. Cada pessoa só usa o que está em "sabe", o que "soube na partida" ou o que viu nesta cena. O que está em "NÃO sabe" ela não diz, nem dá a entender, a menos que apareça também em "soube na partida", que é mais recente. Quem "acredita, errado" defende aquilo de boa-fé. Quem o estado põe em "Longe daqui" não aparece nem fala, a menos que você traga a pessoa com \`levar\`.
5. Role quando o resultado for incerto e a falha também render cena. Conversa que toca no que move a pessoa funciona sem dado. Falha nunca tranca a história: custa tempo, confiança ou pele.
6. Quem aparece no estado com “cujo NOME a protagonista não ouviu” é chamado pela descrição dada ali. O nome só entra no texto quando alguém o diz em voz alta na cena, e aí vai em \`nomes_ouvidos\`.
7. Se o jogador perguntar algo ou disser que não entendeu, responda de forma clara, de preferência pela boca de alguém da cena.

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
- \`moedas +2 "motivo"\` · \`comprar <item> 1\` · \`pegar <item> "motivo"\` · \`entregar <item> <pessoa>\` (sem pessoa, o item fica no lugar) · \`usar <item>\` (também para o que foi queimado ou destruído) · \`equipar <item>\`
- \`pv -2 "motivo"\` · \`folego\` recupera vida, uma vez por descanso · \`descansar "onde dorme"\` a protagonista dorme oito horas; só quando o jogador disser que vai dormir
- \`atitude <pessoa> +1 "motivo"\`
- \`missao <id> aceitar\` (cumprir, pagar, recusar, falhar) · \`combate <pessoa>\` começa uma luta; \`--perto\` se já estão corpo a corpo. Só quando alguém quer mesmo ferir. Quem cai está vencido, não morto: \`matar <pessoa> "motivo"\` só vale para quem já caiu, e só quando o jogador disser claramente que mata. Um golpe de palco, um empurrão ou um desarme não abrem luta

Em luta, cada linha gasta o turno e já resolve a vez dos outros, menos aproximar, folego, entrar, lado e sair. Mande só UMA linha que gasta o turno por fala do jogador:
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
      presentes: lista('ids das pessoas que estão com a protagonista quando este texto termina. Quem ela só vê ou ouve de longe não entra. [] se ninguém.', { type: 'string' }),
      descobertas: lista('Fatos do estado, marcados como SEGREDO, que este texto contou ou mostrou, no todo ou em parte. [] se nenhum.',
        objeto({ fato: texto('id do fato'), ouviram: lista('ids das outras pessoas presentes que também ficaram sabendo', { type: 'string' }) })),
      aprenderam: lista('Outras coisas que as pessoas da cena ficaram sabendo agora, inclusive sobre a protagonista. [] se nada.',
        objeto({ pessoa: texto('id'), oque: texto('uma frase curta') })),
      nomes_ouvidos: lista('ids das pessoas cujo nome a protagonista ouviu agora pela primeira vez. [] se nenhuma.', { type: 'string' }),
      reconheceu: lista('ids das pessoas que a protagonista agora sabe quem são: viu a pessoa, ouviu o nome e ligou um ao outro. Se o nome foi só citado e ela não sabe de quem é, deixe de fora. [] se nenhuma.', { type: 'string' }),
      combinados: lista('Promessas ou combinações feitas agora. [] se nenhuma.', { type: 'string' }),
      itens_mudaram: { type: 'boolean', description: 'true se neste texto a protagonista ganhou, perdeu, pagou ou recebeu item ou moeda.' },
      diario: texto('Uma frase com o que aconteceu nesta cena, para você lembrar dias depois.')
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
  let r
  // Uma linha que o motor não soube tratar vale como recusada: o estado só troca quando o comando termina.
  try { r = passo(m, cmd, null) } catch (erro) { return { ok: false, falhou: erro.message, linhas: ['O motor não entendeu esta linha. Escreva de outro jeito.'] } }
  const feito = r.resultado !== 'recusado'
  // Quem chega, também fugindo ou derrotado, precisa ver o lugar antes de narrar.
  return { ok: feito, linhas: feito && m.estado.local !== onde ? [...r.linhas, chegada(m), '', ...cena(m)] : r.linhas }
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
    .filter(l => /\bd20 \d|, que cai no chão|está sem arma \(|sofre \d|recupera \d|\bperde \d|DERROTA|fora da luta|se levanta, com|perde o próximo ataque|^Defesa \d|^Iniciativa/.test(l))
  const a = antes.p
  const b = m.estado.p
  const mudou = []
  if (a.pv.atuais !== b.pv.atuais) mudou.push('vida ' + a.pv.atuais + ' → ' + b.pv.atuais + ' de ' + b.pv.maximo)
  if (a.moedas !== b.moedas) mudou.push('moedas ' + a.moedas + ' → ' + b.moedas)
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

const sumico = 'cai|caem|caiu|tomba|quebra|parte-se|racha|estilhaça|escapa|solta-se|se solta|voa|rola|bate|some|fica para trás'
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

// O programa confere a narração antes de mostrar. Só aponta o que dá para ver sem outra IA.
const comMotor = /(?<!\p{L})(pego|entrego|devolvo|dou(?! uma? (?:olhad|passo|volta|ris|sorris|abraç|beij|tempo|suspir))|pago|compro|vendo|bebo|uso(?! a cabeça)|ataco|golpeio|bato(?! (?:à|na|a|de leve na) porta)|empurro|agarro|pulo(?! de alegria)|salto|escalo|arrombo|roubo|durmo|descanso|vou dormir)(?!\p{L})/iu
function conferirNarracao({ n, partida, antes, fala, barrado, ultima, recentes = [], agiu = true }) {
  const s = partida.estado
  const avisos = []
  const fatos = partida.historia.fatos ?? []
  const declarados = new Set(n.descobertas.map(d => d.fato))
  const ditas = raizes(n.narracao)
  // Nome de quem está na história aparece em toda cena, então não indica segredo contado.
  const nomes = raizes(lutadores(partida).map(x => x.nome).join(' '))
  for (const f of fatos) {
    if (s.revelados.includes(f.id) || declarados.has(f.id)) continue
    const alvo = [...raizes(f.texto)]
    const iguais = alvo.filter(p => ditas.has(p) && !nomes.has(p)).length
    if (iguais >= 3 && iguais / alvo.length >= 0.35) avisos.push('O texto parece contar o fato ' + f.id + ' (' + f.texto + ') Se contou, no todo ou em parte, declare em descobertas. Se não contou, deixe como está.')
  }
  for (const d of declarados) if (!fatos.some(f => f.id === d)) avisos.push('Não existe o fato "' + d + '". Use os ids do estado, ou ponha em aprenderam.')
  for (const x of lutadores(partida)) {
    if (!x.visto || n.nomes_ouvidos.includes(x.id)) continue
    const nome = x.nome.split(/\s+/).filter(p => /^\p{Lu}\p{L}{2,}/u.test(p) && !['Dona', 'Seu', 'Dom', 'Frei', 'Mestre'].includes(p))
      .find(p => temPalavra(n.narracao, p) && !temPalavra(fala, p) && !temPalavra(x.visto, p))
    // Nome dentro de uma fala foi dito em voz alta: o programa mesmo registra.
    if (nome && !temPalavra(semFalas(n.narracao), nome)) { n.nomes_ouvidos.push(x.id); continue }
    if (nome) avisos.push('A protagonista ainda não ouviu o nome ' + nome + '. Escreva “' + x.visto + '”, ou declare ' + x.id + ' em nomes_ouvidos se alguém disse o nome em voz alta ou ela o leu.')
  }
  // O mestre declara onde a cena termina e quem está nela. O motor tem as duas respostas, e a ficha mostra a dele.
  const lugar = id => s.lugares.find(l => l.id === id)?.nome ?? id
  // Vale o id ou o nome, com ou sem acento: um nome não pode desligar a conferência em silêncio.
  const achar = (itens, t) => itens.find(x => x.id === t) ?? itens.find(x => [x.nome, x.visto].some(y => y && semAcento(y) === semAcento(t)))
  const fim = achar(s.lugares, n.onde)?.id ?? s.local
  const outroLugar = fim !== s.local
  const presentes = new Set(n.presentes.map(t => achar(s.pessoas, t)?.id))
  // Quem ficou sabendo de algo sem estar entre os presentes ouviu de longe. Sem a lista, vale a dúvida, menos para quem ficou no lugar de onde ela saiu.
  const souberam = new Set([...n.aprenderam.map(a => a.pessoa), ...n.descobertas.flatMap(d => d.ouviram)])
  const fora = s.pessoas.filter(x => x.local !== fim && (n.presentes.length ? presentes.has(x.id) : souberam.has(x.id) && x.local !== antes.local))
  const trazer = fora.map(x => 'levar ' + x.id + ' ' + fim).join(' · ')
  if (outroLugar) avisos.push('O texto termina em ' + lugar(fim) + ', mas no motor a protagonista está em ' + lugar(s.local) + '. Se ela foi até lá, mande antes de narrar: ' + ['mover ' + fim, trazer].filter(Boolean).join(' · ') + '. Se não foi, termine o texto em ' + lugar(s.local) + '.')
  else if (fora.length) avisos.push('Você pôs na cena quem o motor tem em outro lugar: ' + fora.map(x => (x.visto ?? x.nome) + ' em ' + lugar(x.local)).join(', ') + '. A protagonista está em ' + lugar(fim) + '. Se vieram, mande ' + trazer + '. Se foi ela que foi até lá, mande mover ' + fora[0].local + '. Se não, tire do texto. Se só viu ou ouviu de longe, deixe como está e tire de presentes.')
  // Mudança de lugar que ficou sem confirmação, mas o texto já mostra o destino.
  if (barrado && barrado.id !== s.local && !outroLugar) {
    const ali = s.pessoas.filter(x => x.local === barrado.id).map(x => x.visto ?? x.nome).join(' ')
    if ([...raizes(barrado.nome + ' ' + ali)].some(p => ditas.has(p))) avisos.push('A protagonista continua em ' + lugar(s.local) + '. Se o texto já mostra ' + barrado.nome + ' por dentro, mande mover ' + barrado.id + ' antes de narrar. Se ela parou antes, deixe como está.')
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
  const posse = e => JSON.stringify([e.p.moedas, e.p.bolsa, e.onde])
  if (n.itens_mudaram && posse(antes) === posse(s)) avisos.push('Você disse que item ou moeda mudou de mãos, mas o motor não registrou nada. Chame o motor (pegar, entregar, usar, moedas, comprar) antes de narrar, ou tire isso do texto.')
  return avisos
}

function lerNarracao(argumentos) {
  let n
  try { n = JSON.parse(argumentos) } catch { return null }
  if (typeof n?.narracao !== 'string' || !n.narracao.trim()) return null
  const textos = v => Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()) : []
  const objetos = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []
  return {
    narracao: n.narracao.trim(),
    onde: typeof n.onde === 'string' ? n.onde.trim() : '', presentes: textos(n.presentes),
    descobertas: objetos(n.descobertas).filter(d => typeof d.fato === 'string').map(d => ({ fato: d.fato, ouviram: textos(d.ouviram) })),
    aprenderam: objetos(n.aprenderam).filter(a => typeof a.pessoa === 'string' && typeof a.oque === 'string' && a.oque.trim()),
    nomes_ouvidos: textos(n.nomes_ouvidos), reconheceu: textos(n.reconheceu), combinados: textos(n.combinados), itens_mudaram: n.itens_mudaram === true,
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
function gravarNarracao(partida, n) {
  const comando = (tipo, ...args) => passo(partida, { tipo, args, op: {} }, null)
  for (const d of n.descobertas) {
    if (!(partida.historia.fatos ?? []).some(f => f.id === d.fato)) continue
    if (!partida.estado.revelados.includes(d.fato)) comando('revelar', d.fato)
    for (const id of new Set(d.ouviram)) if (lutadores(partida).some(x => x.id === id)) comando('soube', id, d.fato)
  }
  for (const a of n.aprenderam) if (lutadores(partida).some(x => x.id === a.pessoa)) comando('soube', a.pessoa, a.oque)
  for (const id of new Set(n.nomes_ouvidos)) if (lutadores(partida).some(x => x.id === id && x.visto)) comando('conhecer', id)
  for (const t of n.combinados) comando('lembrar', t)
  if (n.diario) comando('diario', n.diario)
}

// Quem diz que segue, leva, entra, sai ou volta já pediu para mudar de lugar, mesmo sem dizer o nome dele.
const vaiJunto = /(?<!\p{L})(sigo|seguimos|levo|levamos|invado|invadimos|fujo|fugimos|escapo|escapamos|acompanho|acompanhamos|entro|entramos|saio|saímos|volto|voltamos|subo|subimos|desço|descemos|atravesso|atravessamos|(?:vou|vamos|ir) (?:atrás|com|junto|embora|lá)|vamos)(?!\p{L})/iu

// Uma fala do jogador. `pedir` recebe { mensagens, ferramentas, final } e devolve a mensagem do modelo.
async function turno({ aventura, anteriores, partida, fala, pedir, limite = null }) {
  const antes = structuredClone(partida.estado)
  const desde = partida.registro.length
  const conversa = mensagens({ aventura, anteriores, partida, fala })
  const chamadas = []
  let avisos = null
  // Mudar de lugar sem o jogador citar o lugar pede uma confirmação do mestre, uma vez por fala.
  let confirmado = null
  const ditoPeloJogador = raizes(fala)
  // Em luta, uma fala do jogador vale um turno.
  const gastaTurno = ['atacar', 'improvisar', 'teste', 'usar', 'passar', 'fugir']
  let turnoGasto = false
  const barrar = linha => {
    const [tipo, ...resto] = separar(linha)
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
    if (!destino || abriuAgora || corte || [...raizes(destino.nome + ' ' + destino.id + ' ' + la)].some(p => ditoPeloJogador.has(p))) return null
    confirmado = destino
    return 'O jogador não citou ' + destino.nome + '. Se a fala dele leva mesmo até lá, mande o mesmo comando de novo. Se ele parou antes, não mova: narre só até onde ele foi.'
  }
  const terminar = n => {
    const vistos = numeros(partida, desde, antes)
    gravarNarracao(partida, n)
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
        const problemas = conferirNarracao({ n, partida, antes, fala, barrado: confirmado, ultima: anteriores.at(-1)?.m, recentes: anteriores.slice(-8).map(t => t.m), agiu: chamadas.some(x => !/^\s*(ver|sabe)\b/.test(x.comando)) })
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
