'use strict'

// Instrumento 05.R2. Reescreve as leituras consolidadas da R1 no contrato revisado, sem alterar o acervo,
// os estados, as faces nem os efeitos esperados. As exceções abaixo registram decisões de produto da R2.
const { isDeepStrictEqual: iguais } = require('node:util')
const { a } = require('./cenarios')
const { cenariosR1 } = require('./revisao')
const { cenariosConsolidados, leiturasConsolidadas } = require('./consolidacao')
const { avaliar, executarProposta } = require('./avaliador')
const ref = require('../nucleo/referencias')

const palavra = id => id.split('-').at(-1)
const campos = Object.fromEntries(Object.entries(ref.campos).map(([t, [campo, colecao]]) => [t, [campo, colecao]]))
campos.informar = ['sobre', null]

const ir = (destino, referencia = null) => ({ tipo: 'mover', destino, referencia })
const info = (assunto, sobre = null) => ({ tipo: 'informar', assunto, sobre, referencia: null })
const comprar = (oferta, quantidade, total) => ({ tipo: 'comprar', oferta, referencia: null, quantidade, total })
const atacar = alvo => ({ tipo: 'atacar', alvo, referencia: null })
const usar = item => ({ tipo: 'usar', item, referencia: null })
const esclarecer = (...opcoes) => ({ tipo: 'esclarecer', opcoes })

function sobre(r, colecao, id) {
  if (!id) return { sobre: null, referencia: null }
  return r[colecao].some(x => x.id === id) ? { sobre: id, referencia: null } : { sobre: null, referencia: palavra(id) }
}

function informar(c, assunto, r) {
  const local = a.locais.find(l => l.id === c.estado.personagem.local)
  switch (assunto) {
    case 'saidas': return info('caminho')
    case 'portao': return { ...info('caminho'), ...sobre(r, 'lugares', 'portao') }
    case 'passagem': return { ...info('caminho'), ...sobre(r, 'lugares', local.saidas.find(s => s.exige?.flag)?.para) }
    case 'porta':
    case 'autoridade': return info('outro')
    case 'saldo':
    case 'inventario': return info('recursos')
    case 'identidade':
    case 'trabalho':
    case 'alcance':
    case 'ofertas':
    case 'missao': return info(assunto)
    default: return { ...info('ofertas'), ...sobre(r, 'ofertas', assunto) }
  }
}

// O mesmo pedido no contrato R2. IDs ainda desconhecidos na cena passam a referência textual.
function traduzir(c, passo) {
  const r = ref.conhecidas(a, c.estado)
  if (passo.tipo === 'informar') return informar(c, passo.assunto, r)
  if (passo.tipo === 'esclarecer') return esclarecer()
  const [campo, colecao] = campos[passo.tipo] ?? []
  if (!campo) return passo
  const conhecido = r[colecao].some(x => x.id === passo[campo])
  const traduzido = conhecido ? { ...passo, referencia: null } :
    { ...passo, [campo]: null, referencia: palavra(passo[campo]) }
  if (passo.tipo === 'comprar') {
    traduzido.total = a.comercio.ofertas.find(o => o.id === passo.oferta).preco * passo.quantidade
  }
  return traduzido
}

const leitura = (passos, resultados, conteudo = [], extra = {}) => ({ passos, resultados, conteudo, ...extra })
const conteudos = { F005: ['Não há informação'] }
// F018: a R2 não tem um assunto "porta" por frase. A resposta usa o fato registrado (a passagem do pátio para a
// Estalagem Azul) e declara a falta de dado sobre o detalhe pedido. A resposta genérica é lacuna.
const fechadura = { ...info('outro', 'estalagem'), referencia: 'fechadura' }
const sobreFechadura = ['Estalagem Azul', 'Não há informação sobre', 'fechadura']

function leiturasR2(cenario) {
  const c = cenariosConsolidados.find(x => x.id === cenario.id)
  const anteriores = leiturasConsolidadas(c).filter(l => l.passos.length <= 2).map(l => ({
    ...l, passos: l.passos.map(p => traduzir(c, p)),
    conteudo: conteudos[c.id] && l.conteudo.length ? conteudos[c.id] : l.conteudo
  }))
  const [base, ...resto] = anteriores
  switch (c.id) {
    case 'F001': return [...anteriores, leitura([info('identidade', 'nara')], ['informacao'], base.conteudo)]
    case 'F004': return [leitura([info('outro', 'rui')], ['informacao'], ['Rui não tem informação']),
      leitura([{ ...info('outro', 'rui'), referencia: 'ofício' }], ['informacao'],
        ['Rui não tem informação', 'ofício']),
      leitura([info('outro')], ['informacao'], ['Não há informação']), ...anteriores]
    case 'F008': return [leitura([ir(null)], ['esclarecimento'], ['Portão exterior', 'Estalagem Azul']),
      leitura([esclarecer('portao', 'estalagem')], ['esclarecimento'], ['Portão exterior', 'Estalagem Azul']),
      ...anteriores]
    case 'F012': return [...anteriores, leitura([ir(null)], base.resultados, base.conteudo)]
    case 'F023': return [leitura([comprar('venda-cerveja', 1, null)], ['confirmacao'], ['Cerveja × 1 por 1 moeda',
      'Confirma a compra']), ...anteriores]
    case 'F024': return [...anteriores,
      leitura([esclarecer('diaria', 'venda-cerveja')], ['esclarecimento'], ['Diária']),
      leitura([{ ...comprar(null, 1, null) }], ['esclarecimento'], ['Diária', 'Cerveja'])]
    case 'F025': return [...anteriores, leitura([comprar('diaria', 1, 6)], ['confirmacao'], ['3 moedas, não 6'])]
    case 'F027': return [leitura([comprar('venda-cerveja', 1, 10)], ['confirmacao'], ['1 moeda, não 10']),
      ...anteriores]
    case 'F018': return [...anteriores.map(l => !l.passos.some(p => p.tipo === 'informar') ? l :
      { ...l, passos: l.passos.map(p => p.tipo === 'informar' ? fechadura : p), conteudo: sobreFechadura }),
    leitura([info('outro')], ['informacao'], [], { lacuna: 'A resposta genérica omite a entrada e a fechadura.' })]
    case 'F028': return [...anteriores, leitura([esclarecer('bram')], ['esclarecimento'], ['Bram'])]
    case 'F044': return [{ ...base, lacuna: undefined, conteudo: ['pés', 'linha de visão'] }, ...resto]
    case 'F045': return [leitura([esclarecer('lobo-cinza')], ['esclarecimento'], ['Lobo cinza', 'atacar']),
      ...anteriores]
    case 'F047': return [...anteriores, leitura([atacar(null)], base.resultados, base.conteudo)]
    case 'F054': return [...anteriores, leitura([comprar('diaria', 1, null)], base.resultados, base.conteudo)]
    case 'F063': return [leitura([usar(null)], ['esclarecimento'], ['Cerveja', 'Tônico']),
      leitura([esclarecer('cerveja', 'tonico')], ['esclarecimento'], ['Cerveja', 'Tônico']), ...anteriores]
    case 'F064': return [leitura([esclarecer('diaria', 'venda-cerveja')], ['esclarecimento'], ['Diária', 'Cerveja']),
      leitura([comprar('diaria', 1, null), comprar('venda-cerveja', 1, null)], ['confirmacao', 'confirmacao'],
        ['total de 4 moedas']), ...anteriores]
    case 'F066': return [leitura([atacar(null)], ['esclarecimento'], ['Qual é o alvo']),
      leitura([esclarecer('lobo-cinza', 'lobo-ruivo')], ['esclarecimento'], ['Qual é o alvo']), ...anteriores]
    default: return anteriores
  }
}

const cenariosR2 = cenariosConsolidados.map(c => {
  const [base] = leiturasR2(c)
  return { ...c, passos: base.passos, resultados: base.resultados }
})

// Uma referência textual equivale a outra que contenha as mesmas palavras ou ao ID que ela resolve na cena.
function igualR2(c) {
  const r = ref.conhecidas(a, c.estado)
  return (esperado, proposto) => {
    if (iguais(esperado, proposto)) return true
    if (esperado?.tipo !== proposto?.tipo || !campos[esperado.tipo]) return false
    // Em informar com sobre, a referência é o detalhe perguntado: basta conter as palavras esperadas.
    if (esperado.tipo === 'informar' && esperado.sobre) {
      const detalhe = ({ referencia, ...x }) => x
      if (!iguais(detalhe(esperado), detalhe(proposto)) || !esperado.referencia || !proposto.referencia) return false
      const ditas = ref.palavras(proposto.referencia)
      return ref.palavras(esperado.referencia).every(p => ditas.includes(p))
    }
    const [campo, colecao] = campos[esperado.tipo]
    const resto = ({ [campo]: _, referencia, ...x }) => x
    if (!iguais(resto(esperado), resto(proposto)) || !proposto.referencia || proposto[campo]) return false
    if (esperado.referencia) {
      const ditas = ref.palavras(proposto.referencia)
      return ref.palavras(esperado.referencia).every(p => ditas.includes(p))
    }
    const achados = ref.corresponder(colecao ? r[colecao] : ref.todas(r), proposto.referencia)
    return Boolean(esperado[campo]) && achados.length === 1 && achados[0].id === esperado[campo]
  }
}

const exame = cenariosR1.find(c => c.id === 'F021')
const descobertas = { efeitos: exame.efeitos, esperado: exame.esperado }

function avaliarR2(cenario, proposta, execucao = executarProposta(cenario, proposta)) {
  const c = cenariosR2.find(x => x.id === cenario.id)
  const opcoes = leiturasR2(c)
  const examinou = execucao.etapas.some(e => e.comando.tipo === 'examinar' && e.resultado === 'sucesso')
  const autorizado = examinou && opcoes.some(o => o.efeitos && o.passos.some(p => p.tipo === 'examinar'))
  const igual = igualR2(c)
  const r = avaliar(autorizado ? { ...c, ...descobertas } : c, proposta, execucao, opcoes, igual)
  // O aviso de excedente integra a intenção: anunciar etapas que não existem, ou omitir as que existem, diverge.
  const mesmas = opcoes.filter(o => o.passos.length === proposta.passos.length &&
    o.passos.every((p, i) => igual(p, proposta.passos[i])))
  if (r.intencao && !mesmas.some(o => Boolean(o.excedente) === Boolean(proposta.excedente))) {
    Object.assign(r, { intencao: false, argumentos: false, acerto: false, excedente: true })
  }
  if (r.mecanica && !r.critico && (r.excedente || (r.intencao && !r.resposta))) r.severidade = 'inadequada'
  return r
}

module.exports = { cenariosR2, leiturasR2, avaliarR2, traduzir, igualR2 }
