'use strict'

// ALPHA.INT.01, correção da revisão GPT do PR #24. O gateway reúne 429, 5xx, rede e outros erros em PROVIDER e não
// repassa o corpo do erro. Para não mudar o gateway, o adaptador nem o intérprete, a Alpha observa o próprio envio:
// um invólucro do fetch, ativo só dentro da consulta (AsyncLocalStorage), anota cada envio e cada retorno, como a
// ponte da BENCH.01 (avaliacao/bench01-ponte.js). O corpo de um retorno de erro fica só na memória, para a
// classificação; nunca é gravado.
//
// A regra é a de classificarFalha (avaliacao/bench01-executor.js, BENCH.01.2), com o mesmo formato de eventos; um
// teste confere as duas. Sem classificação segura, a ausência de recibo bloqueia a sessão.
// - TIMEOUT: um envio, nenhum retorno e o corte de 45 s do próprio gateway.
// - RATE_LIMIT ou PROVIDER_5XX: um envio e um retorno HTTP 429 ou 5xx com erro estruturado, código igual ao HTTP (se
//   vier), sem chave de uso, custo ou cobrança, e sem outro fornecedor.
const { AsyncLocalStorage } = require('node:async_hooks')

const contexto = new AsyncLocalStorage()
const marca = Symbol.for('limiar.alpha.evidencia')
const destino = 'https://openrouter.ai/api/v1/chat/completions'
const fornecedor = 'openai'
const objeto = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const chaveFinanceira = /usage|cost|token|billing|charge|credit|price|amount|choices/i
const temFinanceiro = o => Object.keys(o).some(k => chaveFinanceira.test(k))

function instalar() {
  const atual = globalThis.fetch
  if (atual?.[marca]) return
  const observado = async (url, opcoes) => {
    const eventos = contexto.getStore()
    if (!eventos) return atual(url, opcoes)
    if (String(url) !== destino) {
      eventos.push({ tipo: 'outro_destino' })
      return atual(url, opcoes)
    }
    eventos.push({ tipo: 'envio' })
    const r = await atual(url, opcoes)
    // O retorno é anotado antes da leitura do corpo: um corpo que só termina após o corte de 45 s não pode fazer a
    // resposta parecer tempo esgotado (revisão GPT de 7e2918a).
    const retorno = { tipo: 'retorno', http: r.status, corpo: null }
    eventos.push(retorno)
    if (!r.ok) {
      try {
        retorno.corpo = await r.clone().text()
      } catch {}
    }
    return r
  }
  observado[marca] = true
  globalThis.fetch = observado
}

// Executa a consulta anotando o envio; devolve o resultado e os eventos.
async function observar(consulta) {
  instalar()
  const eventos = []
  let resultado
  try {
    resultado = await contexto.run(eventos, consulta)
  } catch {}
  return { resultado, eventos }
}

function classificar(eventos, status) {
  if (eventos.some(e => !['envio', 'retorno'].includes(e.tipo))) return null
  const envios = eventos.filter(e => e.tipo === 'envio')
  const retornos = eventos.filter(e => e.tipo === 'retorno')
  if (envios.length !== 1 || retornos.length > 1) return null
  if (!retornos.length) return status === 'TIMEOUT' ? 'TIMEOUT' : null
  if (status !== 'PROVIDER') return null
  const { http, corpo } = retornos[0]
  let j = null
  try {
    j = JSON.parse(corpo)
  } catch {
    return null
  }
  if (!objeto(j) || !objeto(j.error)) return null
  const erro = j.error
  if (!(typeof erro.message === 'string' || Number.isFinite(erro.code))) return null
  if (erro.code !== undefined && erro.code !== http) return null
  if (erro.metadata !== undefined && !objeto(erro.metadata)) return null
  const metadata = erro.metadata ?? {}
  if ([j, erro, metadata].some(temFinanceiro)) return null
  const nome = metadata.provider_name
  if (nome !== undefined && nome !== null && typeof nome !== 'string') return null
  if (typeof nome === 'string' && nome.toLowerCase() !== fornecedor) return null
  if (http === 429) return 'RATE_LIMIT'
  if (Number.isInteger(http) && http >= 500 && http <= 599) return 'PROVIDER_5XX'
  return null
}

module.exports = { observar, classificar, destino }
