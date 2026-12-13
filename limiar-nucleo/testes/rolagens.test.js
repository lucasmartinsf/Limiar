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
  for (const dados of [
    { quantidade: 0 }, { quantidade: 101 }, { quantidade: 0.3 }, { lados: 1 }, { lados: 2.5 }, { lados: 1001 },
    { chave: '' }, { chave: 'texto livre' }, { chave: 'a'.repeat(65) }, { faces: [20] }, { total: 20 }
  ]) {
    assert.throws(() => rolar(semente, 0, { ...rolagem, ...dados }))
  }
})

const aventura = require('../dados/aventuras/fortaleza-fatia.json')
const arquivos = require('../servidor/arquivos')

test('uma única confirmação registra tentativa e usa a face real para decidir autorização', async t => {
  const pasta = await temporario(t)
  const disco = arquivos.abrir(pasta.diretorio)
  const s = pasta.abrir()
  const regra = aventura.entrada.persuasao
  const resolver = (estado, sortear, acao) => {
    assert.ok(Object.isFrozen(estado.personagem.pericias.persuasao))
    assert.ok(Object.isFrozen(acao))
    const dado = sortear({ chave: regra.pericia, quantidade: 1, lados: regra.dado })
    assert.ok(Object.isFrozen(dado.faces))
    const total = dado.total + estado.personagem.pericias[regra.pericia].bonus
    const eventos = [{ tipo: 'flag', id: regra.tentativa.flag, valor: regra.tentativa.valor }]
    if (total >= regra.cd) eventos.push({ tipo: 'flag', id: regra.sucesso.flag, valor: regra.sucesso.valor })
    return eventos
  }
  for (const [semente, face, sucesso] of [['0c', 6, false], ['12', 9, true]]) {
    const { id } = await criar(s, 'caso-' + face)
    // Vetores sintéticos fixos, sem substituir o gerador ou passar a semente no pedido.
    const fixture = await disco.ler(id)
    fixture.semente = semente.padStart(64, '0')
    await disco.gravar(fixture)
    const pedido = { operacao: 'tentar', revisao: 1, acao: { tipo: 'persuadir', npc: aventura.entrada.npc } }
    const resposta = await s.confirmar(id, pedido, resolver)
    const salvo = await disco.ler(id)
    assert.equal(salvo.revisao, 2)
    assert.equal(salvo.contador, 1)
    assert.equal(salvo.diario[1].eventos.length, sucesso ? 2 : 1)
    assert.deepEqual(salvo.diario[1].rolagens, resposta.rolagens)
    assert.deepEqual(resposta.rolagens[0].faces, [face])
    assert.deepEqual(salvo.estado.flags, { persuasaoTentada: true, autorizacao: sucesso })
    t.diagnostic('Face ' + face + ' + 3 contra CD 12, autorização ' + sucesso)
  }
})

const pedido = { operacao: 'r1', revisao: 1, acao: { tipo: 'experimento', alvo: 'lia' } }
const custo = { chave: 'custo', quantidade: 1, lados: 6 }

function resolver(_, sortear) {
  const ganho = sortear(rolagem)
  const perda = sortear(custo)
  return [{ tipo: 'moedas', delta: ganho.total }, { tipo: 'pv', delta: -perda.total }]
}

test('dois grupos determinam efeitos, sobrevivem a repetição, reinício e Desfazer', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const um = await s.confirmar(id, pedido, resolver)
  const arquivo = await pasta.ler(id)
  const c = JSON.parse(arquivo)
  assert.equal(c.contador, 2)
  assert.deepEqual(um.rolagens, [rolagem, custo].map((r, i) => ({ chave: r.chave, ...rolar(c.semente, i, r) })))
  assert.equal(um.estado.personagem.dinheiro.moedas, 8 + um.rolagens[0].total)
  assert.equal(um.estado.personagem.pv.atuais, 12 - um.rolagens[1].total)
  const novo = pasta.abrir()
  const proibido = () => assert.fail('Resolvedor não deveria executar')
  assert.deepEqual(await novo.confirmar(id, pedido, proibido), { ...um, situacao: 'repetida' })
  await assert.rejects(novo.confirmar(id, { ...pedido, acao: { ...pedido.acao, alvo: 'rui' } }, proibido),
    /identificador_incompativel/)
  await assert.rejects(novo.confirmar(id, { ...pedido, operacao: 'velha' }, proibido), /revisao_divergente/)
  assert.equal(await pasta.ler(id), arquivo)
  await novo.desfazer(id, { operacao: 'd1', revisao: 2 })
  assert.equal(JSON.parse(await pasta.ler(id)).contador, 0)
  const outra = await pasta.abrir().confirmar(id, { ...pedido, operacao: 'r2', revisao: 3 }, resolver)
  assert.deepEqual(outra.rolagens, um.rolagens)
  assert.deepEqual(outra.estado, um.estado)
  assert.equal(outra.revisao, 4)
  const antiga = await novo.confirmar(id, pedido, proibido)
  assert.equal(antiga.situacao, 'revertida')
  assert.equal(antiga.rolagens, undefined)
})

test('erros de resolução, eventos ou gravação não consomem nenhuma rolagem', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const original = await pasta.ler(id)
  let retida
  await assert.rejects(s.confirmar(id, pedido, (_, sortear) => {
    retida = sortear
    sortear(rolagem)
    throw new Error('Falha após sortear')
  }), /Falha após sortear/)
  assert.throws(() => retida(rolagem), /encerrada/)
  await assert.rejects(s.confirmar(id, pedido, (e, sortear) =>
    [...resolver(e, sortear), { tipo: 'mover', local: 'inexistente' }]), /Local inexistente/)
  await assert.rejects(s.confirmar(id, pedido, async () => []), /síncrono/)
  await assert.rejects(s.confirmar(id, pedido, () => Promise.resolve([])), /síncrona/)
  await assert.rejects(s.confirmar(id, { operacao: 'r1', revisao: 1, eventos: [], rolagem }), /pedido_invalido/)
  assert.equal(await pasta.ler(id), original)
  let tentativa
  const io = {
    ...escritaParcial,
    async writeFile(arquivo, texto, opcoes) {
      tentativa = JSON.parse(texto).diario.at(-1).rolagens
      await escritaParcial.writeFile(arquivo, texto, opcoes)
    }
  }
  await assert.rejects(pasta.abrir({ io }).confirmar(id, pedido, resolver), /interrompida/)
  assert.equal(await pasta.ler(id), original)
  const final = await pasta.abrir().confirmar(id, pedido, resolver)
  assert.equal(tentativa.length, 2)
  assert.deepEqual(final.rolagens, tentativa)
  assert.equal(JSON.parse(await pasta.ler(id)).contador, 2)
})

test('pedidos concorrentes só resolvem o vencedor e o diário conserva as faces de cada ação', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  let chamadas = 0
  function sortear(_, gerar) {
    chamadas++
    gerar(rolagem)
    return []
  }
  const concorrentes = await Promise.allSettled(['x', 'y'].map(operacao =>
    s.confirmar(id, { ...pedido, operacao }, sortear)))
  assert.equal(chamadas, 1)
  assert.equal(concorrentes.find(r => r.status === 'rejected').reason.status, 409)
  const primeira = concorrentes.find(r => r.status === 'fulfilled').value
  const segunda = await s.confirmar(id, { ...pedido, revisao: 2 }, resolver)
  const salvo = JSON.parse(await pasta.ler(id))
  assert.equal(salvo.contador, 3)
  assert.deepEqual(segunda.rolagens[0].faces, rolar(salvo.semente, 1, rolagem).faces)
  const repetida = await pasta.abrir().confirmar(id, { ...pedido, operacao: salvo.diario[1].operacao }, sortear)
  assert.equal(chamadas, 1)
  assert.deepEqual(repetida.rolagens, primeira.rolagens)
  assert.deepEqual(repetida.estado, segunda.estado)
})
