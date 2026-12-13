'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { rolar } = require('../nucleo/rolagens')
const { criar, temporario, rolagem, escritaParcial } = require('./temporario')

test('vetor fixo, identidade lógica, contador, limites e soma dos dados', () => {
  const semente = 'cd'.repeat(32)
  const esperado = { quantidade: 4, lados: 20, faces: [5, 12, 12, 17], total: 46 }
  assert.deepEqual(rolar(semente, 0, rolagem), esperado)
  assert.deepEqual(rolar(semente, 0, { ...rolagem }), esperado)
  assert.notDeepEqual(rolar(semente, 1, rolagem).faces, esperado.faces)
  assert.notDeepEqual(rolar(semente, 0, { ...rolagem, chave: 'outra' }).faces, esperado.faces)
  for (const lados of [2, 6, 20, 100, 1000]) {
    const r = rolar(semente, 3, { chave: 'limites', quantidade: 100, lados })
    assert.equal(r.faces.length, 100)
    assert.ok(r.faces.every(n => Number.isInteger(n) && n >= 1 && n <= lados))
    assert.equal(r.total, r.faces.reduce((soma, n) => soma + n, 0))
  }
  for (const dados of [{ quantidade: 0 }, { quantidade: 101 }, { lados: 1 }, { lados: 2.5 }, { chave: '' }]) {
    assert.throws(() => rolar(semente, 0, { ...rolagem, ...dados }))
  }
})

test('uma repetição conserva as faces antigas e o estado atual, Desfazer restaura a sequência', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const pedido = { operacao: 'r1', revisao: 1, eventos: [{ tipo: 'pv', delta: -1 }], rolagem }
  const um = await s.confirmar(id, pedido)
  const dois = await s.confirmar(id, { ...pedido, operacao: 'r2', revisao: 2 })
  const arquivo = await pasta.ler(id)
  const c = JSON.parse(arquivo)
  assert.equal(c.contador, 2)
  assert.deepEqual(dois.resultado, rolar(c.semente, 1, rolagem))
  const novo = pasta.abrir()
  const repetida = await novo.confirmar(id, pedido)
  assert.deepEqual(repetida.resultado, um.resultado)
  assert.deepEqual(repetida.estado, dois.estado)
  assert.equal(repetida.situacao, 'repetida')
  await assert.rejects(novo.confirmar(id, { ...pedido, rolagem: { ...rolagem, lados: 6 } }),
    /identificador_incompativel/)
  assert.equal(await pasta.ler(id), arquivo)
  await novo.desfazer(id, { operacao: 'd2', revisao: 3 })
  await assert.rejects(novo.confirmar(id, { ...pedido, operacao: 'nova', revisao: 4 }), /identificador_incompativel/)
  const outra = await pasta.abrir().confirmar(id, { ...pedido, operacao: 'r3', revisao: 4 })
  assert.deepEqual(outra.resultado, dois.resultado)
  assert.deepEqual(outra.estado, dois.estado)
  assert.equal(outra.revisao, 5)
})

test('uma gravação interrompida não queima faces, contador, operação ou alterações', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const original = await pasta.ler(id)
  let tentativa
  const io = {
    ...escritaParcial,
    async writeFile(arquivo, texto, opcoes) {
      tentativa = JSON.parse(texto).diario.at(-1).resultado
      await escritaParcial.writeFile(arquivo, texto, opcoes)
    }
  }
  const pedido = { operacao: 'r', revisao: 1, eventos: [{ tipo: 'moedas', delta: -2 }], rolagem }
  await assert.rejects(pasta.abrir({ io }).confirmar(id, pedido), /interrompida/)
  assert.equal(await pasta.ler(id), original)
  const final = await pasta.abrir().confirmar(id, pedido)
  assert.ok(tentativa)
  assert.deepEqual(final.resultado, tentativa)
  assert.equal(final.estado.personagem.dinheiro.moedas, 6)
  assert.equal(JSON.parse(await pasta.ler(id)).contador, 1)
})
