'use strict'

const { quote } = require('../../../ai/router-budget')
const { usageOf } = require('../../../ai/gateway')
const { hash } = require('../arquivos')
const { criarInterprete } = require('../interprete')
const { exigir, inteiro, campos } = require('../../nucleo/integridade')
const { observar, classificar } = require('./falhas')

const escala = 1e9
const nano = usd => Math.ceil(usd * escala)
const usd = n => n / escala
// ALPHA.INT.01. Configuração validada na confirmação da BENCH.01 (c05 e c10, matriz a47797dd…88cc): contrato R3,
// esforço low e saída de 2048 tokens no endpoint openai/flex. É a única oferecida com o provedor real.
const validado = { contrato: 'nucleo-05r3', saida: 2048, raciocinio: 'low' }
// R2 e R2i seguem só no mock, para os ensaios offline da JOGO.01.
const perfisMock = [validado, { contrato: 'nucleo-05r2', saida: 256 }, { contrato: 'nucleo-05r2i', saida: 256 }]
// Decisão do mantenedor em 20/12/2026: GPT-6 Luna principal, GPT-5.1 alternativo. A troca é feita na ordem do
// operador, nunca por fallback ou pelo pedido HTTP.
const rotas = {
  'openai/gpt-6-luna': { nome: 'GPT-6 Luna', papel: 'principal' },
  'openai/gpt-5.1': { nome: 'GPT-5.1', papel: 'alternativo' }
}
// Falha sem recibo classificada com segurança (falhas.js, regra da BENCH.01.2): a reserva fica retida e a sessão
// continua. Três seguidas bloqueiam. Qualquer outra ausência de recibo bloqueia.
const seguidasMaximo = 3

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
    exigir(Object.hasOwn(rotas, o.modelo) && o.endpoint.tag === 'openai/flex', 'Rota não permitida')
    exigir(typeof o.versao === 'string' && /^[\w.-]{1,40}$/.test(o.versao), 'Tarifa sem versão')
    inteiro(o.emitida)
    inteiro(o.expira, o.emitida + 1, o.emitida + 86400000)
    const p = o.endpoint.pricing
    campos(p, ['prompt', 'completion', 'input_cache_read', 'input_cache_write', 'internal_reasoning', 'request'])
    exigir(Object.values(p).every(v => Number.isFinite(v) && v >= 0) && p.prompt > 0 && p.completion > 0,
      'Tarifa incompleta')
  }
  const opcoes = (mock ? perfisMock : [validado]).map(perfil => {
    const { saida, raciocinio } = perfil
    const pricing = mock ? null : quote([o.endpoint], saida, raciocinio ?? 'default', o.endpoint.tag)
    // Toda a capacidade de entrada, caches, taxa fixa e margem para raciocínio cobrado à parte.
    const reserva = mock ? nano(0.001) : pricing && nano(pricing.reserve + saida * pricing.reasoning) + 1
    inteiro(reserva, 1)
    return {
      ...perfil, provider: modo, model: mock ? 'mock' : o.modelo, ...(!mock && rotas[o.modelo]),
      tarifa: mock ? 'simulada-v1' : o.versao, teto, limite: o.chamadas, reserva, pricing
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
  else if (s.tentativas.some(t => t.custo === null && !t.operacional)) bloqueio = 'Reserva sem recibo'
  else if (s.tentativas.some(t => t.custo > reserva)) bloqueio = 'Custo acima da reserva'
  else if (seguidas(s) >= seguidasMaximo) bloqueio = 'Falhas operacionais seguidas'
  else if (saldo < reserva) bloqueio = 'Saldo insuficiente'
  else if (usadas >= limite) bloqueio = 'Limite de chamadas'
  return { ...modelo, teto: usd(teto), limite, reserva: usd(reserva), usadas, saldo: usd(saldo), bloqueio }
}

function seguidas(s) {
  const i = s.tentativas.findLastIndex(t => !t.operacional)
  return s.tentativas.length - 1 - i
}

// Agregados sem conteúdo: latência, tokens, custo confirmado, reservas retidas e falhas por status.
function telemetria(s) {
  const ts = s.tentativas
  const ms = ts.map(t => t.ms).filter(Number.isFinite).sort((a, b) => a - b)
  const tokens = campo => ts.reduce((n, t) => n + (Number.isSafeInteger(t.tokens?.[campo]) ? t.tokens[campo] : 0), 0)
  const falhas = {}
  for (const t of ts) {
    const nome = t.falha ?? t.status
    if (nome !== 'OK') falhas[nome] = (falhas[nome] ?? 0) + 1
  }
  return {
    chamadas: ts.length, ok: ts.filter(t => t.status === 'OK').length, falhas,
    msMediana: ms.length ? ms[Math.floor((ms.length - 1) / 2)] : null, msMaximo: ms.at(-1) ?? null,
    tokens: { entrada: tokens('input_tokens'), saida: tokens('output_tokens'),
      raciocinio: tokens('reasoning_output_tokens') },
    custo: usd(ts.reduce((n, t) => n + (t.custo ?? 0), 0)),
    retido: usd(ts.reduce((n, t) => n + (t.custo === null ? t.reserva : 0), 0)),
    modelos: [...new Set(ts.map(t => t.modeloReal).filter(Boolean))]
  }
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
  let enviado = false
  let recibo = null
  const interpretar = criarInterprete({
    provider, model, contrato, raciocinio, saida, pricing: pricing ?? undefined,
    mock: provider === 'mock' ? mock : undefined,
    // O gateway chama a cobrança imediatamente antes de entregar o pedido ao adaptador.
    charge: pricing ? () => {
      enviado = true
      return (_, r) => {
        recibo = r ?? null
        return { custo: r?.cost ?? null }
      }
    } : undefined,
    observar: m => { metrica = m }
  })
  // Apenas os códigos e contadores do gateway. Nunca guardar erro bruto, prompt ou resposta do provedor.
  const consulta = () => interpretar(visao, texto, t.operacao)
  const semRede = async () => ({ resultado: await consulta().catch(() => undefined), eventos: [] })
  const { resultado: proposta, eventos } = await (provider === 'mock' ? semRede() : observar(consulta))
  t.status = metrica?.status ?? 'SEM_RECIBO'
  // Truncamento chega como resposta inválida; o motivo de término vem no recibo do adaptador.
  if (t.status === 'INVALID' && recibo?.finish === 'length') t.status = 'TRUNCADO'
  t.tokens = usageOf(metrica?.tokens)
  t.ms = metrica?.ms ?? Date.now() - t.inicio
  const real = recibo?.actualModel
  t.modeloReal = typeof real === 'string' && /^[\w.:/-]{1,80}$/.test(real) ? real : null
  // Nada enviado (recusa local antes do adaptador) libera a reserva. O mock cobra a reserva fictícia.
  const custo = provider === 'mock' ? t.reserva : !enviado ? 0 : nano(metrica?.usd ?? NaN)
  if (Number.isSafeInteger(custo) && custo >= 0) {
    t.custo = custo
    t.saldo += t.reserva - custo
  } else {
    // Tempo esgotado comprovado, HTTP 429 ou 5xx estruturado, sem recibo: a reserva inteira continua contada como gasta.
    const falha = classificar(eventos, t.status)
    if (falha) Object.assign(t, { operacional: true, falha })
  }
  const retorno = eventos.find(e => e.tipo === 'retorno')
  t.http = retorno ? retorno.http : null
  return proposta
}

module.exports = { configurar, extrato, reservar, consultar, telemetria }
