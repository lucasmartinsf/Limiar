'use strict'

const { quote } = require('../../../ai/router-budget')
const { usageOf } = require('../../../ai/gateway')
const { hash } = require('../arquivos')
const { criarInterprete } = require('../interprete')
const { exigir, inteiro, campos } = require('../../nucleo/integridade')

const escala = 1e9
const nano = usd => Math.ceil(usd * escala)
const usd = n => n / escala
const perfis = [
  { contrato: 'nucleo-05r2', saida: 256 },
  { contrato: 'nucleo-05r2i', saida: 256 },
  { contrato: 'nucleo-05r3', saida: 1024, raciocinio: 'low' }
]

// Autorização do operador para UMA sessão. Nunca construída a partir de um pedido HTTP.
function configurar(modo, ordem) {
  const mock = modo === 'mock'
  exigir(mock || modo === 'openrouter', 'Alpha desativada')
  if (mock) exigir(!ordem, 'Mock isolado')
  const o = mock ? { tetoUSD: 0.003, chamadas: 3 } : structuredClone(ordem)
  inteiro(o.chamadas, 0, 1000)
  exigir(Number.isFinite(o.tetoUSD) && o.tetoUSD >= 0 && o.tetoUSD <= 1000, 'Teto inválido')
  const teto = Math.floor(o.tetoUSD * escala)
  if (!mock) {
    campos(o, ['id', 'modelo', 'tetoUSD', 'chamadas', 'versao', 'emitida', 'expira', 'endpoint'])
    exigir(typeof o.id === 'string' && /^[a-z0-9-]{8,64}$/.test(o.id), 'Autorização inválida')
    exigir(o.modelo === 'openai/gpt-5.1' && o.endpoint.tag === 'openai/flex', 'Rota não permitida')
    exigir(typeof o.versao === 'string' && /^[\w.-]{1,40}$/.test(o.versao), 'Tarifa sem versão')
    inteiro(o.emitida)
    inteiro(o.expira, o.emitida + 1, o.emitida + 86400000)
    const p = o.endpoint.pricing
    campos(p, ['prompt', 'completion', 'input_cache_read', 'input_cache_write', 'internal_reasoning', 'request'])
    exigir(Object.values(p).every(v => Number.isFinite(v) && v >= 0) && p.prompt > 0 && p.completion > 0,
      'Tarifa incompleta')
  }
  const opcoes = perfis.map(perfil => {
    const { saida, raciocinio } = perfil
    const pricing = mock ? null : quote([o.endpoint], saida, raciocinio ?? 'default', o.endpoint.tag)
    // Toda a capacidade de entrada, caches, taxa fixa e margem para raciocínio cobrado à parte.
    const reserva = mock ? nano(0.001) : pricing && nano(pricing.reserve + saida * pricing.reasoning) + 1
    inteiro(reserva, 1)
    return {
      ...perfil, provider: modo, model: mock ? 'mock' : o.modelo, tarifa: mock ? 'simulada-v1' : o.versao,
      teto, limite: o.chamadas, reserva, pricing
    }
  })
  return {
    opcoes, autorizacao: mock ? null : o.id, assinatura: hash(JSON.stringify(o)),
    vigente: () => mock || (Date.now() >= o.emitida && Date.now() < o.expira &&
      !process.env.LIMIAR_OPENROUTER_URL && Boolean(process.env.LIMIAR_OPENROUTER_KEY))
  }
}

function extrato(s, politica) {
  const { pricing, teto, limite, reserva, ...modelo } = s.perfil
  const usadas = s.tentativas.length
  const saldo = teto - s.tentativas.reduce((n, t) => n + (t.custo ?? reserva), 0)
  let bloqueio = null
  if (s.parada) bloqueio = 'Sessão encerrada'
  else if (s.assinatura !== politica.assinatura || !politica.vigente()) bloqueio = 'Autorização ou tarifa inválida'
  else if (s.tentativas.some(t => t.custo === null)) bloqueio = 'Reserva sem recibo'
  else if (s.tentativas.some(t => t.custo > reserva)) bloqueio = 'Custo acima da reserva'
  else if (saldo < reserva) bloqueio = 'Saldo insuficiente'
  else if (usadas >= limite) bloqueio = 'Limite de chamadas'
  return { ...modelo, teto: usd(teto), limite, reserva: usd(reserva), usadas, saldo: usd(saldo), bloqueio }
}

function reservar(s, politica, operacao) {
  const { bloqueio, saldo } = extrato(s, politica)
  if (bloqueio) {
    s.ultimoBloqueio = { operacao, motivo: bloqueio, saldo }
    return false
  }
  const { reserva } = s.perfil
  s.tentativas.push({
    operacao, inicio: Date.now(), reserva, custo: null, status: 'RESERVADA', ms: null, tokens: null,
    saldo: Math.round(saldo * escala) - reserva
  })
  return true
}

// O gateway pode engolir erros do observador. A escrita final é explícita e externa ao callback.
async function consultar(s, visao, texto, mock) {
  const t = s.tentativas.at(-1)
  const { provider, model, contrato, raciocinio, saida, pricing } = s.perfil
  let metrica
  const interpretar = criarInterprete({
    provider, model, contrato, raciocinio, saida, pricing: pricing ?? undefined,
    mock: provider === 'mock' ? mock : undefined,
    charge: pricing ? () => (_, recibo) => ({ custo: recibo?.cost ?? null }) : undefined,
    observar: m => { metrica = m }
  })
  let proposta
  try {
    proposta = await interpretar(visao, texto, t.operacao)
  } catch {
    // Apenas os códigos e contadores do gateway. Nunca guardar erro bruto, prompt ou resposta do provedor.
  }
  t.status = metrica?.status ?? 'SEM_RECIBO'
  t.tokens = usageOf(metrica?.tokens)
  t.ms = metrica?.ms ?? Date.now() - t.inicio
  const custo = provider === 'mock' ? t.reserva : nano(metrica?.usd ?? NaN)
  if (Number.isSafeInteger(custo) && custo >= 0) {
    t.custo = custo
    t.saldo += t.reserva - custo
  }
  return proposta
}

module.exports = { configurar, extrato, reservar, consultar }
