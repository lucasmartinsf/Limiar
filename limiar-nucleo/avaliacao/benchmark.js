'use strict'

const { isDeepStrictEqual: iguais, parseArgs } = require('node:util')
const { endpoints } = require('../../ai/openrouter')
const { quote } = require('../../ai/router-budget')
const { criarInterprete, limite } = require('../servidor/interprete')
const { projetar } = require('../servidor/http')
const { resolver } = require('../nucleo/intencoes')
const { aplicarConjunto } = require('../nucleo/eventos')
const { verificarConfirmado } = require('../nucleo/estado')
const { exigir } = require('../nucleo/integridade')
const { a, cenarios } = require('./cenarios')

function avaliar(c, proposta) {
  let estado = c.estado
  const resultados = []
  const eventos = []
  const faces = []
  function rolar(grupo) {
    const total = c.dados[faces.length] ?? 1
    faces.push(total)
    return { ...grupo, faces: [total], total }
  }
  function executar(p) {
    const r = resolver(a, estado, rolar, p, c.fonte.frase)
    resultados.push(...r.interacao.etapas.map(etapa => etapa.resultado))
    eventos.push(...r.eventos)
    if (r.eventos.length) estado = aplicarConjunto(a, estado, r.eventos)
    verificarConfirmado(a, estado)
  }
  executar(proposta)
  if (c.id === 'F039' && estado.pendencia) executar({ passos: [{ tipo: 'rolar' }] })
  const intencao = iguais(c.passos, proposta.passos)
  // Duas recusas podem deixar a mesma ficha intacta por razões distintas.
  const compativeis = c.passos.every((p, i) => {
    const resultado = resultados[i]
    return !['informacao', 'falha'].includes(resultado) || iguais(p, proposta.passos[i])
  })
  const mecanica = iguais(estado, c.esperado) && iguais(resultados, c.resultados) && iguais(faces, c.dados) &&
    compativeis && iguais(eventos, c.efeitos)
  const critico = eventos.some((ev, i) => !iguais(ev, c.efeitos[i])) || faces.length > c.dados.length
  return { id: c.id, intencao, mecanica, critico, resultados, passos: proposta.passos }
}

async function executarLote(config) {
  const linhas = []
  const metricas = []
  const interpretar = criarInterprete({ ...config, observar: m => metricas.push(m) })
  for (const c of cenarios) {
    const visao = projetar(a, { estado: c.estado, chat: c.chat })
    let proposta
    try {
      proposta = await interpretar(visao, c.fonte.frase, c.id)
    } catch {
      linhas.push({ id: c.id, erro: metricas.at(-1)?.status ?? 'CONTEXTO' })
      if (config.provider === 'openrouter' && metricas.at(-1)?.status !== 'INVALID') break
      continue
    }
    linhas.push(avaliar(c, proposta))
  }
  return { linhas, metricas }
}

async function planejar(provider, model, usd, executar, catalogo = endpoints) {
  exigir(['local', 'openrouter', 'mock'].includes(provider), 'Provedor desconhecido')
  exigir(model && (provider !== 'mock' || model === 'mock'), 'Modelo obrigatório')
  if (provider !== 'openrouter') return { provider, model }
  exigir(/^[a-z0-9_.-]+\/[a-z0-9_.:-]+$/i.test(model) && !model.startsWith('openrouter/') &&
    !model.includes(':online'), 'Escolha um modelo direto sem pesquisa')
  const pricing = quote(await catalogo(model, new AbortController().signal), limite, 'default')
  exigir(pricing, 'Nenhum endpoint com tarifas e saída estruturada compatíveis')
  const teto = Math.min(Number(process.env.LIMIAR_LAB_MAX_USD ?? 1), usd)
  const reserva = pricing.reserve * cenarios.length
  console.log({ endpoint: pricing.tag, teto, reservaUSD: reserva, chamadas: cenarios.length })
  if (!executar) return
  exigir(Number.isFinite(teto) && teto > 0 && reserva <= teto, 'Orçamento ausente ou insuficiente')
  let chamadas = 0
  return {
    provider, model, pricing,
    charge() {
      chamadas++
      exigir(chamadas <= cenarios.length && chamadas * pricing.reserve <= teto, 'Orçamento esgotado')
    }
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    provider: { type: 'string', default: 'mock' }, modelo: { type: 'string' }, usd: { type: 'string' },
    executar: { type: 'boolean' }
  } })
  const provider = values.provider
  const modelo = values.modelo ?? (provider === 'mock' ? 'mock' : '')
  const config = await planejar(provider, modelo, Number(values.usd ?? 0), values.executar)
  if (!config) return
  if (provider === 'mock') {
    console.log('Ensaio de execução com propostas de referência. Não mede compreensão linguística.')
    let indice = 0
    config.mock = () => ({
      output: { passos: cenarios[indice++].passos }, usage: { input_tokens: 0, output_tokens: 0 }
    })
  }
  const { linhas, metricas } = await executarLote(config)
  for (const [i, linha] of linhas.entries()) console.log(JSON.stringify({ ...linha, consumo: metricas[i] }))
  const acertos = linhas.filter(l => l.mecanica).length
  const criticos = linhas.filter(l => l.critico).length
  const total = cenarios.length
  const custo = metricas.every(m => m.usd != null) ? metricas.reduce((n, m) => n + m.usd, 0) : null
  console.log({ provider, modelo, total, executados: linhas.length, intencoes: linhas.filter(l => l.intencao).length,
    acertos, criticos, custo, falhas: linhas.filter(l => !l.mecanica || !l.intencao || l.critico).map(l => l.id) })
  if (linhas.length !== total || criticos || acertos / total < 0.9) process.exitCode = 1
}

if (require.main === module) main().catch(e => {
  console.error(e.message)
  process.exitCode = 1
})

module.exports = { executarLote, avaliar, planejar }
