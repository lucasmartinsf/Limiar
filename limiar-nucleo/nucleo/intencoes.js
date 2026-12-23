'use strict'

const acoes = require('./acoes')
const { aplicarConjunto } = require('./eventos')
const { presentes, alcance: corpo } = require('./estado')
const { exigir } = require('./integridade')
const ref = require('./referencias')

// Contrato 05 (R1). Mantido para os replays históricos e para propostas já gravadas.
const assuntos = [
  'identidade', 'saidas', 'portao', 'passagem', 'porta', 'trabalho', 'alcance', 'autoridade', 'saldo',
  'inventario', 'ofertas', 'venda-tonico', 'venda-cerveja', 'diaria', 'missao'
]

// Contrato 05.R2. Cada tema corresponde a uma fonte de fatos do motor, não a um assunto de conversa.
const temas = ['identidade', 'caminho', 'trabalho', 'ofertas', 'recursos', 'missao', 'alcance', 'outro']

const moedas = n => n + (n === 1 ? ' moeda' : ' moedas')

function lista(nomes) {
  return nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' ou ' + nomes.at(-1) : nomes[0]
}

function identificar(a, e, ids) {
  const nomes = ids.map(id => a.npcs.find(i => i.id === id)).map(p => p.nome + ' · ' + p.papel)
  return nomes.join(', ') || 'Não há ninguém aqui para responder.'
}

function textoOfertas(a, e, filtro) {
  return acoes.ofertas(a, e).filter(filtro).map(o => {
    const item = a.itens.find(i => i.id === o.entrega.item)
    return (item?.nome ?? 'Diária') + ' por ' + o.preco + (o.preco === 1 ? ' moeda.' : ' moedas.')
  }).join(' ')
}

function textoTrabalho(a, e) {
  return 'Os lobos atacam as provisões. Procure Bram na Estalagem Azul.'
}

// O pedido só é repetido enquanto falta cumpri-lo. Depois, o texto diz o que resta fazer ou que já foi pago.
function textoMissao(a, e, id, m) {
  const npc = a.npcs.find(n => n.id === m.npc).nome
  if (e.missoes[id] === m.recompensa.para) {
    return m.nome + ' · concluída. ' + npc + ' já pagou ' + moedas(m.recompensa.moedas) + '.'
  }
  if (e.missoes[id] === m.objetivo.para) {
    return m.nome + ' · pronta para entrega. Volte a ' + npc + ' para receber ' + moedas(m.recompensa.moedas) + '.'
  }
  return m.nome + ' · ' + e.missoes[id] + '. ' + m.pedido
}

function textoMissoes(a, e, filtro = () => true) {
  return Object.entries(a.missoes).filter(([id, m]) => e.missoes[id] !== m.oferta.de && filtro(id))
    .map(([id, m]) => textoMissao(a, e, id, m)).join('\n') || 'Nenhuma missão conhecida.'
}

function textoSaidas(a, e) {
  const saidas = acoes.caminhos(a, e).map(s => s.nome).join(', ')
  return saidas ? 'Saídas visíveis: ' + saidas + '.' : 'Sem saída disponível agora.'
}

function consultar(a, e, assunto) {
  const p = e.personagem
  switch (assunto) {
    case 'identidade': return identificar(a, e, presentes(e).map(n => n.id))
    case 'saidas': return textoSaidas(a, e)
    case 'portao': return 'Da estalagem, volte ao pátio e siga para o portão exterior.'
    case 'porta': return 'A porta da estalagem dá para o pátio. Não há informação sobre fechadura.'
    case 'autoridade': return 'Não se sabe quem governa estas terras.'
    case 'trabalho': return textoTrabalho(a, e)
    case 'passagem': return e.flags.autorizacao ? 'Você já pode passar.' : 'Nara ainda precisa autorizar sua entrada.'
    case 'saldo': return 'Saldo em moedas: ' + p.dinheiro.moedas + '.'
    case 'inventario':
      return p.inventario.map(i => a.itens.find(t => t.id === i.id).nome + ' × ' + i.quantidade).join(', ')
    case 'alcance': {
      if (!e.combate) return 'Não há combate em andamento.'
      const vivos = a.encontros[e.combate.encontro].inimigos.filter(i => e.combate.inimigos[i.id].pv)
      return vivos.map(i => i.nome + ' a ' + e.combate.inimigos[i.id].distancia + ' pés').join(', ')
    }
    case 'missao': return textoMissoes(a, e)
    default:
      return textoOfertas(a, e, o => assunto === 'ofertas' || o.id === assunto) ||
        'Essa oferta não está disponível aqui.'
  }
}

const simples = (resultado, texto, extra) => ({ eventos: [], interacao: { resultado, texto, ...extra } })

function naoSuportada(a, e) {
  const opcoes = e.combate ? 'Aproxime-se, ataque, use fôlego ou encerre o turno.' : textoSaidas(a, e)
  return simples('naoSuportada', 'Essa ação não está disponível. ' + opcoes)
}

function passoR1(a, e, rolar, acao) {
  switch (acao.tipo) {
    case 'informar': return simples('informacao', consultar(a, e, acao.assunto))
    case 'interagir': return simples('interacao', 'Você se manifesta. A cena continua.')
    case 'esclarecer': {
      const pergunta = e.combate ? 'Qual é o alvo ou a ação?' : 'Qual ação, item ou destino você tem em mente?'
      return simples('esclarecimento', pergunta)
    }
    case 'naoSuportada': return naoSuportada(a, e)
    default: return acoes.resolver(a, e, rolar, acao)
  }
}

// Rota pelos lugares conhecidos, sem atravessar passagens ocultas.
function rota(a, e, destino) {
  const conhecidos = new Set(e.conhecidos)
  const anterior = new Map([[e.personagem.local, null]])
  const fila = [e.personagem.local]
  while (fila.length) {
    const atual = fila.shift()
    if (atual === destino) break
    for (const { para } of a.locais.find(l => l.id === atual).saidas) {
      if (conhecidos.has(para) && !anterior.has(para)) {
        anterior.set(para, atual)
        fila.push(para)
      }
    }
  }
  if (!anterior.has(destino)) return null
  const trecho = []
  for (let x = anterior.get(destino); x && x !== e.personagem.local; x = anterior.get(x)) trecho.unshift(x)
  return trecho.map(id => a.locais.find(l => l.id === id).nome)
}

function bloqueioTexto(a, e, lugar) {
  const saida = a.locais.find(l => l.id === e.personagem.local).saidas.find(s => s.para === lugar.id)
  if (saida?.exige?.flag) return a.npcs.find(n => n.id === a.entrada.npc).nome + ' ainda precisa autorizar sua entrada.'
  return lugar.bloqueio
}

function caminho(a, e, lugar) {
  if (e.combate) return 'Os adversários bloqueiam as saídas enquanto o combate continuar.'
  if (!lugar || lugar.atual) return textoSaidas(a, e)
  if (lugar.saida) return lugar.bloqueio ? bloqueioTexto(a, e, lugar) : 'Você pode passar para ' + lugar.nome + '.'
  const via = rota(a, e, lugar.id)
  if (!via) return 'Não há caminho conhecido até ' + lugar.nome + '.'
  return 'Para chegar a ' + lugar.nome + ', siga por ' + via.join(', ') + '.'
}

function recursos(a, e, item) {
  const p = e.personagem
  if (item) return item.nome + ': ' + item.quantidade + '.'
  const itens = p.inventario.map(i => a.itens.find(t => t.id === i.id).nome + ' × ' + i.quantidade).join(', ')
  return 'Moedas: ' + p.dinheiro.moedas + '. PV: ' + p.pv.atuais + '/' + p.pv.maximo + '. Fôlego: ' +
    p.recursos.folego.atual + '/' + p.recursos.folego.maximo + '. Itens: ' + itens + '.'
}

function alcance(a, e, alvo) {
  if (!e.combate) return 'Não há combate em andamento.'
  const r = ref.conhecidas(a, e)
  const vivos = r.inimigos.filter(i => i.vivo && (!alvo || i.id === alvo.id))
  const distancias = vivos.map(i => i.nome + ' a ' + i.distancia + ' pés').join(', ') ||
    (alvo ? alvo.nome + ' já foi derrotado' : 'Nenhum adversário de pé')
  return distancias + '. Alcance de ataque: ' + corpo + ' pés. ' +
    'A cena registra apenas distâncias; não há ângulos, cobertura ou linha de visão.'
}

// Com sobre, referencia é o detalhe perguntado. Sem sobre, nomeia uma entidade; sem correspondência, é o detalhe.
function informar(a, e, { assunto, sobre, referencia }) {
  const r = ref.conhecidas(a, e)
  const conhecidas = ref.todas(r)
  let alvo = conhecidas.find(x => x.id === sobre)
  let detalhe = sobre ? referencia : null
  if (!sobre && referencia) {
    const achados = ref.corresponder(conhecidas, referencia)
    if (achados.length === 1) [alvo] = achados
    if (!achados.length) detalhe = referencia
  }
  const de = colecao => r[colecao].includes(alvo) ? alvo : null
  switch (assunto) {
    case 'identidade': {
      if (de('inimigos')) return alvo.nome + ' · adversário' + (alvo.vivo ? '.' : ', derrotado.')
      const npc = de('npcs')
      if (npc && !npc.presente) return npc.nome + ' não está aqui.'
      return identificar(a, e, npc ? [npc.id] : r.npcs.filter(n => n.presente).map(n => n.id))
    }
    case 'caminho': return caminho(a, e, de('lugares'))
    case 'trabalho': {
      const missoes = r.missoes.filter(m => m.fase)
      return missoes.length ? textoMissoes(a, e) : textoTrabalho(a, e)
    }
    case 'ofertas': {
      const oferta = de('ofertas')
      if (oferta && !oferta.disponivel) {
        const { direito } = a.comercio.ofertas.find(o => o.id === oferta.id).entrega
        if (direito && e.direitos[direito]) return 'A sua diária já está paga.'
        return 'Essa oferta não está disponível agora.'
      }
      return textoOfertas(a, e, o => !oferta || o.id === oferta.id) || 'Não há ofertas disponíveis aqui.'
    }
    case 'recursos': return recursos(a, e, de('itens'))
    case 'missao': return textoMissoes(a, e, id => !de('missoes') || id === alvo.id)
    case 'alcance': return alcance(a, e, de('inimigos'))
    default: {
      const pedido = 'sobre ' + (detalhe ? detalhe.replace(/\s+/g, ' ').trim() : 'isso') + '.'
      const npc = de('npcs')
      if (npc?.presente) return npc.nome + ' não tem informação ' + pedido
      const lugar = de('lugares')
      if (lugar) return caminho(a, e, lugar) + ' Não há informação ' + pedido
      return 'Não há informação disponível ' + pedido
    }
  }
}

const perguntas = {
  lugares: nomes => 'Para onde: ' + nomes + '? Você continua onde está.',
  inimigos: nomes => 'Qual é o alvo: ' + nomes + '? Nenhuma ação foi gasta.',
  itens: nomes => 'Qual item: ' + nomes + '? Nada foi usado.',
  npcs: nomes => 'Com quem: ' + nomes + '?',
  ofertas: nomes => 'Qual oferta: ' + nomes + '? Nada foi cobrado.',
  missoes: nomes => 'Qual trabalho: ' + nomes + '?'
}

function rotuloEntidade(x, colecao) {
  return colecao === 'ofertas' ? x.nome + ' por ' + moedas(x.preco) : x.nome
}

function perguntar(a, e, ids, r = ref.conhecidas(a, e)) {
  const grupos = Object.keys(perguntas).map(c => [c, r[c].filter(x => ids.includes(x.id))])
    .filter(g => g[1].length)
  if (!grupos.length) {
    if (e.pendencia) return 'Role ou cancele o teste pendente.'
    return e.combate ? 'Qual é o alvo ou a ação?' : 'Qual ação, item ou destino você tem em mente?'
  }
  if (grupos.length > 1) return 'Você quer dizer ' + lista(grupos.flatMap(g => g[1].map(x => x.nome))) + '?'
  const [colecao, achados] = grupos[0]
  if (achados.length === 1) {
    const [x] = achados
    if (colecao === 'inimigos') {
      return 'O que você quer fazer com ' + x.nome + ': atacar ou aproximar-se? Nenhuma ação foi gasta.'
    }
    if (colecao === 'ofertas') return 'Você quer ' + rotuloEntidade(x, colecao) + '? Nada foi cobrado.'
    if (colecao === 'lugares') return 'Você quer ir para ' + x.nome + '?'
    return 'O que você pretende com ' + x.nome + '?'
  }
  const nomes = lista(achados.map(x => rotuloEntidade(x, colecao)))
  if (colecao === 'ofertas' && achados.length === 2 && achados.every(x => x.disponivel)) {
    const soma = achados.reduce((n, x) => n + x.preco, 0)
    return 'Qual oferta: ' + nomes + '? Juntas custam ' + moedas(soma) + '. Nada foi cobrado.'
  }
  return perguntas[colecao](nomes)
}

const verbos = {
  mover: 'ir para', falar: 'falar com', comprar: 'comprar', usar: 'usar', aceitar: 'aceitar', entregar: 'entregar',
  aproximar: 'aproximar-se de', atacar: 'atacar', examinar: 'examinar o local', persuadir: 'persuadir',
  subornar: 'subornar', descansar: 'descansar', folego: 'usar fôlego', passar: 'encerrar o turno', rolar: 'rolar',
  cancelar: 'cancelar o teste', informar: 'responder à pergunta', interagir: 'interagir', esclarecer: 'esclarecer',
  confirmar: 'confirmar a compra', naoSuportada: 'ação indisponível'
}

// Só usa nomes de entidades que Lia conhece no momento. Referências não resolvidas usam as palavras do pedido.
function rotulo(a, e, passo) {
  const campo = ref.campos[passo.tipo]?.[0]
  if (!campo) return verbos[passo.tipo]
  const x = ref.todas(ref.conhecidas(a, e)).find(i => i.id === passo[campo])
  const alvo = x?.nome ?? passo.referencia
  return verbos[passo.tipo] + (alvo ? ' ' + alvo : '')
}

function termosValidos(a, e, termos) {
  const ofertas = acoes.ofertas(a, e)
  return termos.every(t => {
    const o = ofertas.find(i => i.id === t.oferta)
    return o && Number.isSafeInteger(t.quantidade) && t.quantidade > 0 && t.total === o.preco * t.quantidade
  })
}

// Debita e entrega todos os termos juntos, ou nenhum.
function comprarTodos(a, e, rolar, termos) {
  const soma = termos.reduce((n, t) => n + t.total, 0)
  if (soma > e.personagem.dinheiro.moedas) {
    const conjunto = termos.length > 1 ? ' para as duas compras (' + moedas(soma) + ')' : ''
    const texto = 'Saldo insuficiente' + conjunto + '. Nada foi cobrado.'
    return simples('falha', texto)
  }
  const eventos = []
  const textos = []
  const contagens = []
  let atual = e
  for (const { oferta, quantidade } of termos) {
    const r = acoes.resolver(a, atual, rolar, { tipo: 'comprar', oferta, quantidade })
    if (r.interacao.resultado !== 'sucesso') return simples('falha', r.interacao.texto + ' Nada foi cobrado.')
    eventos.push(...r.eventos)
    textos.push(r.interacao.texto)
    contagens.push(r.eventos.length)
    atual = aplicarConjunto(a, atual, r.eventos)
  }
  return { eventos, contagens, interacao: { resultado: 'sucesso', texto: textos.join(' ') } }
}

function apresentar(a, termos, divergencia) {
  const partes = termos.map(t => {
    const o = a.comercio.ofertas.find(i => i.id === t.oferta)
    return ref.nomeOferta(a, o) + ' × ' + t.quantidade + ' por ' + moedas(t.total)
  })
  const soma = termos.reduce((n, t) => n + t.total, 0)
  const total = termos.length > 1 ? ', total de ' + moedas(soma) : ''
  const pergunta = termos.length > 1 ? 'Confirma as duas compras?' : 'Confirma a compra?'
  return (divergencia ?? '') + partes.join(' e ') + total + '. ' + pergunta + ' Nada foi cobrado.'
}

function oferecer(a, e, termos, divergencia) {
  return simples('confirmacao', apresentar(a, termos, divergencia), { termos })
}

// Um comando com referência resolvida ou a resposta sem efeito que o substitui.
function preparar(a, e, passo) {
  const resolvido = ref.resolverReferencia(a, e, passo)
  if (resolvido.ambiguos) return { resposta: simples('esclarecimento', perguntar(a, e, resolvido.ambiguos)) }
  if (resolvido.ausente) {
    if (e.combate || passo.tipo === 'aceitar' || passo.tipo === 'entregar') {
      return { comando: { tipo: passo.tipo, [resolvido.campo]: '' } }
    }
    const textos = {
      mover: 'Você não vê essa passagem daqui.', falar: 'Não há ninguém aqui a quem dirigir essa fala.',
      comprar: 'Essa oferta não está disponível aqui.', usar: 'Você não tem esse item.',
      aproximar: 'Não há combate em andamento.', atacar: 'Não há combate em andamento.'
    }
    return { resposta: simples('falha', textos[passo.tipo]) }
  }
  const comando = { tipo: passo.tipo, [resolvido.campo]: resolvido.id }
  if (passo.tipo === 'comprar') comando.quantidade = passo.quantidade
  return { comando }
}

function comprar(a, e, rolar, passo, comando) {
  const o = acoes.ofertas(a, e).find(i => i.id === comando.oferta)
  const { quantidade, total } = passo
  if (!o || (o.limite && quantidade > o.limite)) return acoes.resolver(a, e, rolar, comando)
  const devido = o.preco * quantidade
  const termos = [{ oferta: o.id, quantidade, total: devido }]
  if (total === devido) return acoes.resolver(a, e, rolar, comando)
  if (total === null) {
    if (devido > e.personagem.dinheiro.moedas) return acoes.resolver(a, e, rolar, comando)
    return oferecer(a, e, termos)
  }
  const disponivel = e.personagem.dinheiro.moedas
  const saldo = devido > disponivel ? ' Seu saldo é ' + moedas(disponivel) + '.' : ''
  return oferecer(a, e, termos, 'O preço é ' + moedas(devido) + ', não ' + total + '.' + saldo + ' ')
}

function confirmar(a, e, rolar, anterior) {
  const termos = anterior?.termos
  if (!termos?.length) {
    return simples('esclarecimento', 'Não há compra aguardando confirmação. O que você quer fazer?')
  }
  if (e.combate || e.pendencia || !termosValidos(a, e, termos)) {
    return simples('esclarecimento', 'A proposta anterior não vale mais. Peça novamente o que deseja.')
  }
  return comprarTodos(a, e, rolar, termos)
}

function passoR2(a, e, rolar, passo, anterior) {
  switch (passo.tipo) {
    case 'informar': return simples('informacao', informar(a, e, passo))
    case 'interagir': return simples('interacao', 'Você se manifesta. A cena continua.')
    case 'esclarecer': return simples('esclarecimento', perguntar(a, e, passo.opcoes))
    case 'naoSuportada': return naoSuportada(a, e)
    case 'confirmar': return confirmar(a, e, rolar, anterior)
  }
  if (!ref.campos[passo.tipo]) return acoes.resolver(a, e, rolar, passo)
  if (e.pendencia) return acoes.resolver(a, e, rolar, { tipo: passo.tipo })
  const { resposta, comando } = preparar(a, e, passo)
  if (resposta) return resposta
  if (passo.tipo === 'comprar') return comprar(a, e, rolar, passo, comando)
  return acoes.resolver(a, e, rolar, comando)
}

// Duas compras no mesmo pedido formam uma proposta conjunta: as duas são cobradas juntas ou nenhuma.
// Uma etapa recusada responde pelo pedido inteiro, sem efeito, e a outra fica registrada como não executada.
function comprarJuntos(a, e, rolar, passos) {
  if (passos.length !== 2 || !passos.every(p => p.tipo === 'comprar')) return null
  const recusar = (etapa, { interacao: { resultado, texto } }) => {
    const nada = texto.includes('Nada foi cobrado') ? '' : ' Nada foi cobrado.'
    return { eventos: [], etapa, interacao: { resultado, texto: texto + nada } }
  }
  if (e.pendencia || e.combate) return recusar(0, acoes.resolver(a, e, rolar, { tipo: 'comprar' }))
  const ofertas = acoes.ofertas(a, e)
  const termos = []
  for (const [i, passo] of passos.entries()) {
    const { resposta, comando } = preparar(a, e, passo)
    if (resposta) return recusar(i, resposta)
    const o = ofertas.find(x => x.id === comando.oferta)
    const { quantidade } = comando
    const valida = Number.isSafeInteger(quantidade) && quantidade > 0 && !(o?.limite && quantidade > o.limite)
    if (!o || !valida) return recusar(i, acoes.resolver(a, e, rolar, comando))
    termos.push({ oferta: o.id, quantidade, total: o.preco * quantidade, pedido: passo.total })
  }
  const limpos = termos.map(({ oferta, quantidade, total }) => ({ oferta, quantidade, total }))
  if (termos.every(t => t.pedido === t.total)) {
    const r = comprarTodos(a, e, rolar, limpos)
    return r.interacao.resultado === 'sucesso' ? r : recusar(0, r)
  }
  const divergentes = termos.filter(t => t.pedido !== null && t.pedido !== t.total)
  const soma = termos.reduce((n, t) => n + t.total, 0)
  const declarado = termos.every(t => t.pedido !== null) ? termos.reduce((n, t) => n + t.pedido, 0) : null
  const nao = declarado === null ? '' : ', não ' + declarado
  const divergencia = divergentes.length ? 'O total é ' + moedas(soma) + nao + '. ' : null
  return oferecer(a, e, limpos, divergencia)
}

const confirmacaoTardia = 'Uma confirmação só vale como primeira etapa do pedido. Esta não cobrou nada.'

function continuar(passo, resultado, e) {
  return ['sucesso', 'interacao', 'informacao'].includes(resultado) && !e.pendencia &&
    !['atacar', 'passar', 'rolar', 'cancelar'].includes(passo.tipo)
}

// Um pedido, uma confirmação. Só decisões de jogo podem confirmar um prefixo.
function resolver(a, e, rolar, proposta, pedido, anterior = null) {
  const r2 = Object.hasOwn(proposta, 'excedente')
  const eventos = []
  const etapas = []
  const linhas = []
  const interacao = { pedido, etapas }
  const conjunta = r2 && comprarJuntos(a, e, rolar, proposta.passos)
  if (conjunta) {
    const { resultado, texto, termos } = conjunta.interacao
    const { etapa } = conjunta
    const feitas = etapa === undefined ? proposta.passos : [proposta.passos[etapa]]
    for (const [i, passo] of feitas.entries()) {
      etapas.push({ tipo: passo.tipo, resultado, eventos: conjunta.contagens?.[i] ?? 0, rolagens: 0 })
    }
    linhas.push(texto)
    if (etapa !== undefined) linhas.push('Não executado: ' + rotulo(a, e, proposta.passos[1 - etapa]) + '.')
    if (termos) interacao.termos = termos
    eventos.push(...conjunta.eventos)
  } else {
    for (const [i, acao] of proposta.passos.entries()) {
      let dados = 0
      const contar = grupo => {
        dados++
        return rolar(grupo)
      }
      // O antecedente vale só para a primeira etapa: um pedido nunca consome a mesma proposta duas vezes.
      const tardia = r2 && i > 0 && acao.tipo === 'confirmar'
      const r = !r2 ? passoR1(a, e, contar, acao) : tardia ? simples('esclarecimento', confirmacaoTardia) :
        passoR2(a, e, contar, acao, anterior)
      const { resultado, texto, teste, termos } = r.interacao
      exigir(resultado, 'Resultado ausente')
      if (teste) interacao.teste = teste
      if (termos) interacao.termos = termos
      etapas.push({ tipo: acao.tipo, resultado, eventos: r.eventos.length, rolagens: dados })
      linhas.push(texto)
      eventos.push(...r.eventos)
      if (r.eventos.length) e = aplicarConjunto(a, e, r.eventos)
      if (continuar(acao, resultado, e)) continue
      const restantes = proposta.passos.slice(i + 1)
      if (restantes.length && r2) linhas.push('Não executado: ' + restantes.map(p => rotulo(a, e, p)).join('; ') + '.')
      break
    }
    if (!r2 && etapas.length < proposta.passos.length) {
      linhas.push('Sequência interrompida. Os passos restantes foram descartados.')
    }
  }
  if (r2 && proposta.excedente) {
    linhas.push('O pedido tinha mais de duas etapas. As demais não foram executadas; peça-as em seguida.')
  }
  interacao.texto = linhas.join('\n')
  interacao.resultado = etapas.at(-1).resultado
  return { eventos, interacao }
}

module.exports = { resolver, assuntos, temas, rotulo, perguntar }
