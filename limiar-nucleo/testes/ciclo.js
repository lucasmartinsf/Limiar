'use strict'

const assert = require('node:assert/strict')
const { temporario, escritaParcial, criar, compra, rolagem } = require('./temporario')
const { presentes } = require('../nucleo/estado')

async function demonstrar(pasta) {
  let servico = pasta.abrir()
  const inicial = await criar(servico)
  const { id } = inicial
  assert.equal(inicial.estado.personagem.local, 'portao')
  assert.equal(presentes(inicial.estado)[0].id, 'nara')
  const suborno = await servico.confirmar(id, {
    operacao: 'suborno', revisao: 1, acao: { tipo: 'subornar' }
  }, () => [{ tipo: 'moedas', delta: -2 }, { tipo: 'flag', id: 'autorizacao', valor: true }])
  assert.equal(suborno.estado.flags.autorizacao, true)
  assert.equal(suborno.estado.personagem.dinheiro.moedas, 6)
  const patio = await servico.confirmar(id, {
    operacao: 'passagem', revisao: 2, acao: { tipo: 'passar' }
  }, () => [{ tipo: 'mover', local: 'patio' }])
  assert.deepEqual(presentes(patio.estado).map(n => n.id), ['rui'])

  const pedido = { operacao: 'compra', revisao: 3, acao: { tipo: 'comprar', item: 'tonico' } }
  const pago = await servico.confirmar(id, pedido, () => compra)
  const duplicado = await servico.confirmar(id, pedido, () => compra)
  assert.equal(duplicado.situacao, 'repetida')
  assert.equal(duplicado.revisao, 4)
  assert.deepEqual(duplicado.estado, pago.estado)
  assert.equal(pago.estado.personagem.dinheiro.moedas, 4)
  assert.equal(pago.estado.personagem.inventario.find(i => i.id === 'tonico').quantidade, 2)
  const antes = await pasta.ler(id)
  await assert.rejects(servico.confirmar(id, {
    operacao: 'invalida', revisao: 4, acao: pedido.acao
  }, () => [compra[0], { ...compra[1], item: 'inexistente' }]), /Item inexistente/)
  assert.equal(await pasta.ler(id), antes)
  assert.deepEqual((await servico.carregar(id)).estado, pago.estado)
  console.log('Portão → pátio. Suborno e compra confirmados. Repetição e erro preservam 4 moedas e 2 tônicos.')

  const sorte = { operacao: 'rolar', revisao: 4, acao: { tipo: 'sorte' } }
  function resolver(_, rolar) {
    rolar(rolagem)
    return []
  }
  const primeira = await servico.confirmar(id, sorte, resolver)
  servico = pasta.abrir()
  assert.deepEqual((await servico.carregar(id)).estado, primeira.estado)
  const volta = await servico.desfazer(id, { operacao: 'volta', revisao: 5 })
  assert.equal(volta.revisao, 6)
  const segunda = await servico.confirmar(id, { ...sorte, operacao: 'repetir', revisao: 6 }, resolver)
  assert.deepEqual(segunda.rolagens, primeira.rolagens)
  const revertida = await servico.confirmar(id, sorte, resolver)
  assert.equal(revertida.situacao, 'revertida')
  assert.equal(revertida.revisao, 7)
  assert.equal(revertida.rolagens, undefined)
  console.log('Reabertura e Desfazer. Faces originais e novas', primeira.rolagens[0].faces, segunda.rolagens[0].faces)

  const corridas = await Promise.allSettled(['a', 'b'].map(operacao => servico.confirmar(id, {
    operacao, revisao: 7, acao: { tipo: 'esperar' }
  }, () => [{ tipo: 'avancarRelogio', minutos: 1 }])))
  assert.equal(corridas.filter(r => r.status === 'fulfilled').length, 1)
  assert.equal(corridas.find(r => r.status === 'rejected').reason.status, 409)
  const ultima = await servico.carregar(id)
  assert.equal(ultima.revisao, 8)
  assert.equal(ultima.estado.relogio.minuto, 481)
  const arquivo = await pasta.ler(id)
  await assert.rejects(pasta.abrir({ io: escritaParcial }).confirmar(id, {
    operacao: 'falha', revisao: 8, acao: pedido.acao
  }, () => compra), /Escrita interrompida/)
  assert.equal(await pasta.ler(id), arquivo)
  assert.deepEqual(await pasta.abrir().carregar(id), ultima)
  console.log('Uma confirmação concorrente e um conflito. Escrita interrompida preservou a revisão 8.')
}

async function executar() {
  const pasta = await temporario()
  try {
    await demonstrar(pasta)
  } finally {
    await pasta.remover()
  }
}

executar().catch(erro => {
  console.error(erro)
  process.exitCode = 1
})
