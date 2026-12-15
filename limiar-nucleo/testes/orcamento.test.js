'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { planejar, executarLote } = require('../avaliacao/benchmark')
const { Orcamento, cotar } = require('../avaliacao/orcamento')
const { cenarios } = require('../avaliacao/cenarios')

const model = 'teste/modelo'
const endpoint = {
  tag: 'isolado', context_length: 400000, max_prompt_tokens: 272000,
  supported_parameters: ['structured_outputs', 'max_tokens'],
  pricing: { prompt: '0.000000625', completion: '0.000005' }
}
const catalogo = async () => [endpoint]
const ids = n => cenarios.slice(0, n).map(c => c.id)
const plano = (usd, n, opcoes) => planejar('openrouter', model, usd, true, catalogo, { ids: ids(n), ...opcoes })

function simular(t, responder) {
  const anterior = process.env.LIMIAR_OPENROUTER_KEY
  process.env.LIMIAR_OPENROUTER_KEY = 'teste'
  t.after(() => {
    if (anterior === undefined) delete process.env.LIMIAR_OPENROUTER_KEY
    else process.env.LIMIAR_OPENROUTER_KEY = anterior
  })
  const envios = []
  t.mock.method(global, 'fetch', async (url, { body }) => {
    const pedido = JSON.parse(body)
    envios.push(pedido)
    return responder(pedido, envios.length)
  })
  return envios
}

function resposta(cost, finish = 'stop', usage = {}) {
  return Response.json({
    model, choices: [{ finish_reason: finish, message: { content: '{"passos":[{"tipo":"examinar"}],"excedente":false}' } }],
    usage: { prompt_tokens: 2000, completion_tokens: 64, total_tokens: 2064, cost,
      completion_tokens_details: { reasoning_tokens: 32 }, ...usage }
  })
}

test('6, 18 e 72 chamadas compartilham teto, liberam sobras e mantêm a rota selecionada', async t => {
  const envios = simular(t, () => resposta(0.00157))
  const caixa = new Orcamento(0.33)
  for (const n of [6, 18, 72]) {
    const config = await plano(caixa, n, { tag: 'isolado' })
    const { metricas } = await executarLote(config)
    assert.deepEqual(metricas.map(m => m.operacao), ids(n))
    assert.ok(metricas.every(m => m.status === 'OK' && m.financeiro.liberado === 0.16971))
  }
  assert.equal(envios.length, 96)
  assert.equal(envios[0].messages.length, 2)
  assert.ok(envios[0].response_format.json_schema.strict)
  assert.deepEqual(envios[0].provider.only, ['isolado'])
  assert.equal(envios[0].provider.allow_fallbacks, false)
  assert.equal(envios[0].max_tokens, 256)
  assert.deepEqual(caixa.resumo(), { teto: 0.33, confirmado: 0.15072, retido: 0, comprometido: 0.15072,
    pico: 0.32043, restante: 0.17928, bloqueado: false })
})

test('só envia os IDs pedidos e recusa nova chamada antes de exceder o saldo entre baterias', async t => {
  const envios = simular(t, () => resposta(0.00157))
  const caixa = new Orcamento(0.17442)
  const lote = await plano(caixa, 2, { ids: ['F072', 'F003'] })
  const r = await executarLote(lote)
  assert.deepEqual(r.linhas.map(x => x.id), ['F072', 'F003'])
  assert.equal(JSON.parse(envios[0].messages[1].content).texto, cenarios[71].fonte.frase)
  const fim = await executarLote(await plano(caixa, 6))
  assert.equal(fim.linhas.length, 2)
  assert.equal(fim.linhas[0].id, 'F001')
  assert.deepEqual(fim.linhas[1], { id: 'F002', erro: 'ORCAMENTO' })
  assert.equal(envios.length, 3)
  assert.equal(caixa.resumo().pico, 0.17442)
  assert.equal(caixa.resumo().comprometido, 0.00471)
})

test('estimativa não quita custo ausente, e falha HTTP retém a reserva sem tentar de novo', async t => {
  const envios = simular(t, (_, i) => i === 1 ? resposta(undefined) : Response.json({}, { status: 503 }))
  const config = await plano(0.6, 18)
  const { metricas } = await executarLote(config)
  assert.equal(envios.length, 2)
  assert.equal(metricas[0].usd, null)
  assert.ok(metricas[0].estimativa > 0)
  assert.equal(metricas[0].financeiro.liberado, 0)
  assert.equal(metricas[1].status, 'PROVIDER')
  assert.equal(config.orcamento.resumo().retido, 0.34256)
  assert.equal(config.orcamento.resumo().bloqueado, true)
})

test('timeout mantém o valor integral mesmo com resposta tardia', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let concluir
  const envios = simular(t, () => new Promise(resolve => { concluir = resolve }))
  const config = await plano(1, 6)
  const lote = executarLote(config)
  t.mock.timers.tick(45001)
  const { metricas } = await lote
  assert.equal(metricas[0].status, 'TIMEOUT')
  concluir(resposta(0.00157))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(envios.length, 1)
  assert.equal(config.orcamento.resumo().retido, 0.17128)
  assert.equal(config.orcamento.resumo().confirmado, 0)
})

test('reserva cobre entrada com cache mais caro, raciocínio, saída e tarifa fixa', async t => {
  const e = { ...endpoint, max_prompt_tokens: 10000, pricing: {
    prompt: 0.000001, input_cache_read: 0.000002, input_cache_write: 0.000003, request: 0.001,
    completion: 0.000004, internal_reasoning: 0.000006
  } }
  const envios = simular(t, () => resposta(0.009, 'length', {
    prompt_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
    completion_tokens: 1024, total_tokens: 3024, completion_tokens_details: { reasoning_tokens: 952 }
  }))
  const config = await planejar('openrouter', model, 0.04, true, async () => [e], { ids: ids(6), saida: 1024 })
  const { metricas } = await executarLote(config)
  assert.equal(envios.length, 1)
  assert.equal(envios[0].max_tokens, 1024)
  assert.equal(metricas[0].status, 'INVALID')
  const { reserva, confirmado } = metricas[0].financeiro
  assert.ok(reserva >= 0.037144 && reserva < 0.037144000006)
  assert.equal(confirmado, 0.009)
  assert.equal(metricas[1].status, 'ORCAMENTO')
})

test('raciocínio acima da saída e custo divergente não liberam reserva', async t => {
  const envios = simular(t, (_, i) => i === 1 ?
    resposta(0.00157, 'length', { completion_tokens_details: { reasoning_tokens: 65 } }) : resposta(0.00001))
  const config = await plano(0.4, 6)
  const { metricas } = await executarLote(config)
  assert.equal(envios.length, 2)
  assert.equal(metricas[2].status, 'ORCAMENTO')
  assert.equal(config.orcamento.resumo().retido, 0.34256)
  assert.equal(config.orcamento.resumo().confirmado, 0)
})

test('recibo incoerente ou custo acima da reserva bloqueia novos envios', async t => {
  const envios = simular(t, (_, i) => i === 1 ? resposta(0.001, 'stop', { total_tokens: 1 }) : resposta(0.19))
  for (const valor of [0.17128, 0.19]) {
    const config = await plano(1, 6)
    await executarLote(config)
    assert.equal(config.orcamento.resumo().bloqueado, true)
    assert.equal(config.orcamento.resumo().retido, valor)
    assert.equal(config.orcamento.resumo().confirmado, 0)
  }
  assert.equal(envios.length, 2)
})

test('recusa limites e seleções inseguros antes de enviar e impede liquidação dupla', async t => {
  const envios = simular(t, assert.fail)
  for (const ids of [[], ['F099'], ['F001', 'F001']]) await assert.rejects(plano(1, 1, { ids }))
  for (const usd of [0, NaN, Infinity, 0.17127999]) await assert.rejects(plano(usd, 1))
  await assert.rejects(plano(1, 1, { tag: 'outra' }))
  await assert.rejects(plano(1, 1, { saida: -1 }))
  for (const dados of [{ context_length: null }, { max_prompt_tokens: -1 },
    { supported_parameters: ['structured_outputs'] }, { pricing: { ...endpoint.pricing, desconhecida: 1 } }]) {
    assert.throws(() => cotar([{ ...endpoint, ...dados }], 256))
  }
  const config = await plano(1, 6)
  const pedido = { ...config, operacao: 'F001' }
  assert.throws(() => config.charge({ ...pedido, saida: 1024 }))
  const fim = config.charge(pedido)
  assert.throws(() => config.charge({ ...pedido, operacao: 'F002' }))
  fim('OK')
  assert.throws(() => fim('OK'))
  assert.throws(() => config.charge(pedido))
  assert.equal(envios.length, 0)
})

test('teto do laboratório prevalece e uma prévia não fornece autorização de envio', async t => {
  const anterior = process.env.LIMIAR_LAB_MAX_USD
  t.after(() => {
    if (anterior === undefined) delete process.env.LIMIAR_LAB_MAX_USD
    else process.env.LIMIAR_LAB_MAX_USD = anterior
  })
  process.env.LIMIAR_LAB_MAX_USD = '0.17'
  assert.equal(await planejar('openrouter', model, 1, false, catalogo), undefined)
  await assert.rejects(plano(1, 1), /Orçamento/)
  process.env.LIMIAR_LAB_MAX_USD = 'inválido'
  await assert.rejects(plano(1, 1), /Orçamento/)
})
