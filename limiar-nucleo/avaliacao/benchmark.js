'use strict'

const { parseArgs } = require('node:util')
const { endpoints } = require('../../ai/openrouter')
const { Orcamento, cotar } = require('./orcamento')
const { criarInterprete, limite } = require('../servidor/interprete')
const { projetar } = require('../servidor/http')
const { falha } = require('./avaliador')
const { avaliarConsolidada: avaliar, cenariosConsolidados: cenarios } = require('./consolidacao')
const { exigir } = require('../nucleo/integridade')
const { a } = require('./cenarios')

async function executarLote(config) {
  const linhas = []
  const metricas = []
  const interpretar = criarInterprete({ ...config, observar: m => metricas.push(m) })
  for (const c of config.casos ?? cenarios) {
    const visao = projetar(a, { estado: c.estado, chat: c.chat })
    let proposta
    try {
      proposta = await interpretar(visao, c.fonte.frase, c.id)
    } catch {
      const m = metricas.at(-1)
      const erro = m?.status ?? 'CONTEXTO'
      linhas.push(erro === 'ORCAMENTO' ? { id: c.id, erro } : falha(c.id, erro))
      if (config.provider === 'openrouter' && (m?.status !== 'INVALID' || m.financeiro?.bloqueado)) break
      continue
    }
    linhas.push(avaliar(c, proposta))
    if (metricas.at(-1)?.financeiro?.bloqueado) break
  }
  return { linhas, metricas }
}

async function planejar(provider, model, usd, executar, catalogo = endpoints, opcoes = {}) {
  const { ids = cenarios.map(c => c.id), tag, saida = limite } = opcoes
  exigir(Array.isArray(ids) && ids.length && new Set(ids).size === ids.length, 'Seleção vazia ou duplicada')
  const casos = ids.map(id => cenarios.find(c => c.id === id))
  exigir(casos.every(Boolean), 'Caso desconhecido')
  exigir([limite, 1024].includes(saida), 'Limite de saída inválido')
  exigir(tag === undefined || (typeof tag === 'string' && tag.trim()), 'Endpoint inválido')
  exigir(['local', 'openrouter', 'mock'].includes(provider), 'Provedor desconhecido')
  exigir(model && (provider !== 'mock' || model === 'mock'), 'Modelo obrigatório')
  if (provider !== 'openrouter') return { provider, model, casos, saida }
  exigir(/^[a-z0-9_.-]+\/[a-z0-9_.:-]+$/i.test(model) && !model.startsWith('openrouter/') &&
    !model.includes(':online'), 'Escolha um modelo direto sem pesquisa')
  const pricing = cotar(await catalogo(model, new AbortController().signal), saida, tag)
  const orcamento = usd instanceof Orcamento ? usd : new Orcamento(usd)
  console.log({ endpoint: pricing.tag, chamadas: casos.length, entrada: pricing.entrada, saida,
    reservaUSD: pricing.reserve, semLiberacoesUSD: Number((pricing.reserve * casos.length).toFixed(12)),
    ...orcamento.resumo() })
  if (!executar) return
  const charge = orcamento.bateria(model, pricing, casos)
  return { provider, model, pricing, charge, casos, saida, orcamento }
}

async function main() {
  const { values } = parseArgs({ options: {
    provider: { type: 'string', default: 'mock' }, modelo: { type: 'string' }, usd: { type: 'string' },
    executar: { type: 'boolean' }, casos: { type: 'string' }, endpoint: { type: 'string' },
    saida: { type: 'string', default: String(limite) }
  } })
  const provider = values.provider
  const modelo = values.modelo ?? (provider === 'mock' ? 'mock' : '')
  const config = await planejar(provider, modelo, Number(values.usd ?? 0), values.executar, endpoints, {
    ids: values.casos?.split(','), tag: values.endpoint, saida: Number(values.saida)
  })
  if (!config) return
  if (provider === 'mock') {
    console.log('Ensaio de execução com propostas de referência. Não mede compreensão linguística.')
    let indice = 0
    config.mock = () => ({
      output: { passos: config.casos[indice++].passos }, usage: { input_tokens: 0, output_tokens: 0 }
    })
  }
  const { linhas, metricas } = await executarLote(config)
  for (const [i, linha] of linhas.entries()) console.log(JSON.stringify({ ...linha, consumo: metricas[i] }))
  const acertos = linhas.filter(l => l.acerto).length
  const criticos = linhas.filter(l => l.critico).length
  const total = config.casos.length
  const custo = metricas.every(m => m.usd != null) ? metricas.reduce((n, m) => n + m.usd, 0) : null
  const financeiro = config.orcamento?.resumo()
  const executados = metricas.filter(m => m.status !== 'ORCAMENTO').length
  const completo = total === 72 && executados === 72 && linhas.length === 72
  const aprovado = provider !== 'mock' && completo && acertos >= 65 && !criticos && !financeiro?.bloqueado
  console.log({ provider, modelo, total, executados, completo, aprovado,
    versao: '05.R1-consolidada', mecanicas: linhas.filter(l => l.mecanica).length, financeiro,
    intencoes: linhas.filter(l => l.intencao).length,
    acertos, criticos, custo, falhas: linhas.filter(l => !l.acerto).map(l => l.id) })
  if (financeiro?.bloqueado || linhas.length !== total || criticos || acertos / total < 0.9) process.exitCode = 1
}

if (require.main === module) main().catch(e => {
  console.error(e.message)
  process.exitCode = 1
})

module.exports = { executarLote, avaliar, planejar }
