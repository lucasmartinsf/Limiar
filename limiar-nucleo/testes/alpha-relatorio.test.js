'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { temporario } = require('./temporario')
const { abrir } = require('../servidor/alpha/disco')
const { configurar } = require('../servidor/alpha/orcamento')
const { servico } = require('../servidor/alpha/sessoes')

async function sessao(t, mock = req => ({ output: req.fixture })) {
  const pasta = await temporario()
  const banco = abrir(pasta.diretorio)
  t.after(async () => {
    banco.fechar()
    await pasta.remover()
  })
  const j = servico(banco, configurar('mock'), mock)
  const inicial = await j.criar({
    operacao: randomUUID(), revisao: 0, versao: 0, autorizar: true, perfil: 'nucleo-05r3'
  })
  const { id } = inicial
  function pedido({ revisao, versao }, dados) {
    return { operacao: randomUUID(), revisao, versao, ...dados }
  }
  return { banco, inicial, pedido, enviar: (rota, p) => j.executar(id, rota, p), ler: () => j.carregar(id) }
}

test('Resumo Alpha só após parada, separa recusas e bloqueios sem contar repetições', async t => {
  const { inicial, pedido, enviar, ler } = await sessao(t)
  let v = inicial
  const texto = { texto: 'Oi, Nara!' }
  for (let i = 0; i < 3; i++) {
    v = await enviar('texto', pedido(v, texto))
    const p = pedido(v, { proposta: v.pendente.id })
    v = await enviar('cancelar', p)
    await enviar('cancelar', p)
  }
  const tentativa = pedido(v, texto)
  v = await enviar('texto', tentativa)
  await enviar('texto', tentativa)
  assert.ok(v.erroAlpha)
  assert.equal((await ler()).resumo, undefined)
  const parar = pedido(v)
  const fim = await enviar('parar', parar)
  assert.ok(Number.isSafeInteger(fim.resumo.duracaoMs) && fim.resumo.duracaoMs >= 0)
  assert.equal(fim.resumo.recusadas, 3)
  assert.equal(fim.resumo.bloqueios, 1)
  assert.equal(fim.telemetria.chamadas, 3)
  assert.deepEqual(fim.telemetria.falhas, {})
  assert.deepEqual(await enviar('parar', parar), fim)
  assert.deepEqual(await ler(), fim)
})

test('Resumo Alpha mantém a janela da parada quando o recibo chega depois', async t => {
  const iniciou = Promise.withResolvers()
  const liberar = Promise.withResolvers()
  const { inicial, pedido, enviar, ler } = await sessao(t, async req => {
    iniciou.resolve()
    await liberar.promise
    return { output: req.fixture }
  })
  const chamada = enviar('texto', pedido(inicial, { texto: 'Oi, Nara!' }))
  await iniciou.promise
  const parada = await enviar('parar', pedido(inicial))
  liberar.resolve()
  const final = await chamada
  assert.deepEqual(parada.telemetria.falhas, { RESERVADA: 1 })
  assert.equal(parada.telemetria.retido, 0.001)
  assert.equal(parada.telemetria.custo, 0)
  assert.deepEqual(final.resumo, parada.resumo)
  assert.equal(final.resumo.recusadas, 0)
  assert.equal(final.pendente, null)
  assert.equal(final.telemetria.chamadas, 1)
  assert.equal(final.telemetria.retido, 0)
  assert.equal(final.telemetria.custo, 0.001)
  assert.deepEqual(await ler(), final)
})

test('Sessão Alpha anterior aos contadores distingue dados ausentes de zero', async t => {
  const { banco, inicial, pedido, enviar, ler } = await sessao(t)
  const s = banco.ler(inicial.id)
  delete s.playtest
  banco.gravar(s)
  const fim = await enviar('parar', pedido(await ler()))
  assert.deepEqual(fim.resumo, { duracaoMs: null, recusadas: null, diretas: null, bloqueios: null })
  assert.equal(fim.telemetria.chamadas, 0)
  assert.equal(fim.telemetria.msMediana, null)
})
