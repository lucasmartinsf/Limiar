'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { temporario } = require('./temporario')
const { abrir } = require('../servidor/alpha/disco')
const { configurar } = require('../servidor/alpha/orcamento')
const { servico } = require('../servidor/alpha/sessoes')

test('Alpha preserva revisões após Desfazer sem incluir a chave no prompt', async t => {
  const pasta = await temporario()
  const banco = abrir(pasta.diretorio)
  t.after(async () => {
    banco.fechar()
    await pasta.remover()
  })
  const prompts = []
  const j = servico(banco, configurar('mock'), req => {
    prompts.push(req.prompt)
    return { output: req.fixture }
  })
  let v = await j.criar({ operacao: randomUUID(), revisao: 0, versao: 0, autorizar: true, perfil: 'nucleo-05r3' })
  async function enviar(rota, dados) {
    const { id, revisao, versao } = v
    v = await j.executar(id, rota, { operacao: randomUUID(), revisao, versao, ...dados })
  }
  async function confirmar(acao) {
    await enviar('acao', { acao })
    await enviar('aprovar', { proposta: v.pendente.id })
  }
  const oi = { tipo: 'falar', npc: 'nara' }
  await confirmar(oi)
  await confirmar({ tipo: 'examinar' })
  await confirmar(oi)
  assert.deepEqual(v.chat.map(r => r.revisaoAlpha), [2, 3, 4])
  await enviar('desfazer')
  await confirmar(oi)
  assert.deepEqual((await j.carregar(v.id)).chat.map(r => r.revisaoAlpha), [2, 6])
  await enviar('texto', { texto: 'Oi, Nara!' })
  assert.equal(prompts.length, 1)
  assert.doesNotMatch(prompts[0], /revisaoAlpha/)
  assert.ok(!banco.ler(v.id).save.includes('revisaoAlpha'))
})
