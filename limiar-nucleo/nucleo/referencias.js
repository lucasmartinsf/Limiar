'use strict'

const acoes = require('./acoes')
const combate = require('./combate')
const { presentes } = require('./estado')

// Entidades conhecidas por Lia, com a elegibilidade já calculada pelo motor. Nada aqui interpreta frases:
// a correspondência compara palavras de uma referência curta com nomes, IDs e papéis declarados.
function palavras(texto) {
  return String(texto).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .split(/[^a-z0-9]+/).filter(p => p.length >= 3)
}

function entidade(id, nome, extra, ...termos) {
  return { id, nome, ...extra, palavras: [...new Set([id, nome, ...termos].flatMap(palavras))] }
}

function nomeOferta(a, o) {
  return o.entrega.item ? a.itens.find(i => i.id === o.entrega.item).nome : 'Diária'
}

function conhecidas(a, e) {
  const aqui = e.personagem.local
  const saidas = acoes.caminhos(a, e)
  const ids = new Set([...e.conhecidos, ...saidas.map(s => s.id)])
  const lugares = a.locais.filter(l => ids.has(l.id)).map(l => {
    const saida = saidas.find(s => s.id === l.id)
    return entidade(l.id, l.nome, {
      atual: l.id === aqui, saida: Boolean(saida), bloqueio: saida?.bloqueio ?? null,
      visitado: e.visitados.includes(l.id)
    })
  })
  const aquiNpcs = new Set(presentes(e).map(n => n.id))
  const npcs = e.npcs.filter(n => aquiNpcs.has(n.id) || e.visitados.includes(n.local)).map(n => {
    const { nome, papel } = a.npcs.find(p => p.id === n.id)
    return entidade(n.id, nome, { papel, presente: aquiNpcs.has(n.id) }, papel)
  })
  // Ordem autoral do encontro, independente da iniciativa e da distância.
  const op = combate.opcoes(a, e)
  const perfis = op ? a.encontros[e.combate.encontro].inimigos : []
  const inimigos = perfis.map(p => op.ordem.find(i => i.id === p.id)).map(i => entidade(i.id, i.nome, {
    vivo: !i.derrotado, distancia: i.distancia, atacar: i.atacar, aproximar: i.aproximar
  }))
  const disponiveis = new Set(acoes.ofertas(a, e).map(o => o.id))
  const vendas = a.comercio.ofertas.filter(o => aquiNpcs.has(o.npc))
  const ofertas = vendas.map(o => entidade(o.id, nomeOferta(a, o), {
    vendedor: a.npcs.find(n => n.id === o.npc).nome, preco: o.preco, porCompra: o.entrega.quantidade ?? 1,
    disponivel: disponiveis.has(o.id) && !e.combate && !e.pendencia
  }, o.entrega.direito ?? ''))
  const posse = new Map(e.personagem.inventario.map(i => [i.id, i.quantidade]))
  const itemIds = new Set([...posse.keys(), ...vendas.map(o => o.entrega.item).filter(Boolean)])
  const itens = a.itens.filter(i => itemIds.has(i.id)).map(i => entidade(i.id, i.nome, {
    quantidade: posse.get(i.id) ?? 0, usavel: !i.slot
  }))
  const missoes = Object.entries(a.missoes).filter(([id, m]) => e.missoes[id] !== m.oferta.de)
    .map(([id, m]) => entidade(id, m.nome, { fase: e.missoes[id] }))
  return { lugares, npcs, inimigos, itens, ofertas, missoes }
}

// Campo de referência de cada comando, coleção consultada, candidatos de uma referência implícita
// e elegíveis para desempatar uma referência que não distingue entre entidades conhecidas.
const campos = {
  mover: ['destino', 'lugares', x => x.saida, x => x.saida && !x.bloqueio],
  falar: ['npc', 'npcs', x => x.presente, x => x.presente],
  comprar: ['oferta', 'ofertas', x => x.disponivel, x => x.disponivel],
  usar: ['item', 'itens', x => x.usavel && x.quantidade > 0, x => x.usavel && x.quantidade > 0],
  aceitar: ['missao', 'missoes', () => true, () => true],
  entregar: ['missao', 'missoes', () => true, () => true],
  aproximar: ['alvo', 'inimigos', x => x.vivo, x => x.vivo],
  atacar: ['alvo', 'inimigos', x => x.vivo, x => x.vivo]
}

function todas(r) {
  return [...r.lugares, ...r.npcs, ...r.inimigos, ...r.itens, ...r.ofertas, ...r.missoes]
}

function corresponder(lista, referencia) {
  const alvo = palavras(referencia)
  let melhor = 0
  let escolhidos = []
  for (const x of lista) {
    const n = alvo.filter(p => x.palavras.includes(p)).length
    if (n > melhor) [melhor, escolhidos] = [n, [x]]
    else if (n && n === melhor) escolhidos.push(x)
  }
  return escolhidos
}

// Devolve { id }, { ambiguos } ou { ausente }. Um ID explícito segue ao motor, que decide a viabilidade.
function escolher(lista, id, referencia, candidato, elegivel) {
  if (id) return { id }
  let opcoes
  if (referencia) {
    opcoes = corresponder(lista, referencia)
    if (opcoes.length > 1) {
      const aptas = opcoes.filter(elegivel)
      if (aptas.length === 1) opcoes = aptas
    }
  } else {
    opcoes = lista.filter(candidato)
  }
  if (!opcoes.length) return { ausente: true }
  if (opcoes.length === 1) return { id: opcoes[0].id }
  return { ambiguos: opcoes.map(x => x.id) }
}

function resolverReferencia(a, e, passo, r = conhecidas(a, e)) {
  const [campo, colecao, candidato, elegivel] = campos[passo.tipo]
  return { campo, colecao, ...escolher(r[colecao], passo[campo], passo.referencia, candidato, elegivel) }
}

module.exports = { conhecidas, todas, palavras, corresponder, escolher, resolverReferencia, campos, nomeOferta }
