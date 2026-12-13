'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { temporario, criar, compra, escritaParcial, rolagem } = require('./temporario')
const { aplicarConjunto } = require('../nucleo/eventos')
const estado = require('../nucleo/estado')
const a = require('../dados/aventuras/fortaleza-fatia.json')
const f = require('../dados/personagens/lia.json')

const comprar = { tipo: 'comprar', item: 'tonico' }
const fase = estado => ({ tipo: 'missao', id: 'vigilia', estado })
const vencer = { tipo: 'encontro', id: 'matilha', estado: 'vencido' }
const item = (p, id) => p.inventario.find(i => i.id === id)?.quantidade

test('compra atômica preserva o original se a entrega ou a validação de slot falhar', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id, estado: original } = await criar(s)
  const arquivo = await pasta.ler(id)
  for (const falha of [
    { ...compra[1], item: 'inexistente' },
    { tipo: 'equipar', slot: 'escudo', item: 'tonico' }
  ]) {
    const eventos = [compra[0], falha]
    assert.throws(() => aplicarConjunto(a, original, eventos))
    await assert.rejects(s.confirmar(id, { operacao: 'pagar', revisao: 1, acao: comprar }, () => eventos))
    assert.equal(await pasta.ler(id), arquivo)
    assert.deepEqual((await s.carregar(id)).estado, original)
  }
  const pedido = { operacao: 'pagar', revisao: 1, acao: comprar }
  const pago = await s.confirmar(id, pedido, () => compra)
  assert.equal(pago.estado.personagem.dinheiro.moedas, 6)
  assert.equal(item(pago.estado.personagem, 'tonico'), 2)
  assert.equal(original.personagem.dinheiro.moedas, 8)
  assert.equal(item(original.personagem, 'tonico'), 1)
  assert.deepEqual(pago.estado, aplicarConjunto(a, original, compra))
  assert.ok(Object.isFrozen(pago.estado.personagem.inventario))
  const salvo = JSON.parse(await pasta.ler(id))
  assert.equal(salvo.revisao, 2)
  assert.deepEqual(salvo.diario[1].eventos, compra)
  assert.deepEqual(salvo.historico[0].estado, original)
  assert.deepEqual(salvo.estado, pago.estado)
})

test('recompensa composta falha por inteiro e só é entregue uma vez após confirmação', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const eventos = [fase('oferecida'), fase('ativa'), vencer, fase('pronta')]
  await s.confirmar(id, { operacao: 'preparar', revisao: 1, acao: { tipo: 'preparar' } }, () => eventos)
  const arquivo = await pasta.ler(id)
  const premio = [fase('concluida'), { tipo: 'moedas', delta: 6 }]
  const pedido = { operacao: 'premio', revisao: 2, acao: { tipo: 'receber' } }
  await assert.rejects(s.confirmar(id, pedido, () => [...premio, { ...compra[1], item: 'erro' }]))
  assert.equal(await pasta.ler(id), arquivo)
  const pago = await s.confirmar(id, pedido, () => [...premio, compra[1]])
  assert.equal(pago.estado.missoes.vigilia, 'concluida')
  assert.equal(pago.estado.personagem.dinheiro.moedas, 14)
  assert.equal(item(pago.estado.personagem, 'tonico'), 2)
  const repetida = await pasta.abrir().confirmar(id, pedido, () => compra)
  assert.deepEqual(repetida, { ...pago, situacao: 'repetida' })
})

test('criação repetida, campanhas independentes e reabertura sem reaplicar a ficha inicial', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  assert.deepEqual(await s.listar(), [])
  const [um, dois] = await Promise.all([criar(s, 'um'), criar(s, 'dois')])
  assert.notEqual(um.id, dois.id)
  assert.deepEqual(await s.listar(), [um.id, dois.id].sort())
  const atual = await s.confirmar(um.id, { operacao: 'pedido', revisao: 1, acao: comprar }, () => compra)
  const ficha = structuredClone(f)
  ficha.atributos.destreza = { valor: 14, modificador: 2 }
  ficha.dinheiro.moedas = 77
  const novo = pasta.abrir({ ficha })
  assert.deepEqual((await novo.carregar(um.id)).estado, atual.estado)
  assert.deepEqual((await novo.carregar(dois.id)).estado, dois.estado)
  assert.deepEqual(await criar(novo, 'um'), { ...atual, situacao: 'repetida' })
  assert.equal((await criar(novo, 'tres')).estado.personagem.dinheiro.moedas, 77)
})

test('conteúdo incompatível ou arquivo danificado bloqueia leitura e recriação sem sobrescrita', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const original = await pasta.ler(id)
  const aventura = structuredClone(a)
  aventura.comercio.ofertas[0].preco++
  const outro = pasta.abrir({ aventura })
  await assert.rejects(outro.carregar(id), /aventura_incompativel/)
  await assert.rejects(criar(outro), /aventura_incompativel/)
  assert.equal(await pasta.ler(id), original)
  const reordenada = Object.fromEntries(Object.entries(a).reverse())
  assert.equal((await pasta.abrir({ aventura: reordenada }).carregar(id)).revisao, 1)
  const adulterado = JSON.parse(original)
  adulterado.estado.personagem.dinheiro.moedas++
  for (const arquivo of ['{"formato":', '{}', JSON.stringify(adulterado)]) {
    await fs.writeFile(pasta.caminho(id), arquivo)
    await assert.rejects(s.carregar(id))
    await assert.rejects(criar(s))
    await assert.rejects(s.confirmar(id, { operacao: 'tentativa', revisao: 1, acao: comprar }, () => compra))
    assert.equal(await pasta.ler(id), arquivo)
  }
})

test('falhas na gravação e na substituição preservam o arquivo, inclusive durante Desfazer', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const pago = await s.confirmar(id, { operacao: 'primeira', revisao: 1, acao: comprar }, () => compra)
  const original = await pasta.ler(id)
  const bloqueio = { ...fs, async rename() { throw Object.assign(new Error('Destino bloqueado'), { code: 'EPERM' }) } }
  const desfazer = { operacao: 'voltar', revisao: 2 }
  for (const io of [escritaParcial, bloqueio]) {
    const falho = pasta.abrir({ io })
    await assert.rejects(falho.confirmar(id, { operacao: 'segunda', revisao: 2, acao: comprar }, () => compra),
      /interrompida|bloqueado/)
    await assert.rejects(falho.desfazer(id, desfazer), /interrompida|bloqueado/)
    assert.equal(await pasta.ler(id), original)
    assert.deepEqual((await pasta.abrir().carregar(id)).estado, pago.estado)
    assert.deepEqual(await fs.readdir(pasta.diretorio), [id + '.json'])
  }
  assert.equal((await s.desfazer(id, desfazer)).revisao, 3)
})

test('a repetição vem antes da revisão e retorna o estado corrente sem gravar', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const pedido = { revisao: 1, operacao: 'pagar', acao: comprar }
  const primeira = await s.confirmar(id, pedido, () => compra)
  const depois = await s.confirmar(id, { revisao: 2, operacao: 'andar', acao: { tipo: 'andar' } },
    () => [{ tipo: 'mover', local: 'patio' }])
  const arquivo = await pasta.ler(id)
  let escritas = 0
  const novo = pasta.abrir({ io: { ...fs, async writeFile() { escritas++; throw new Error('Escrita indevida') } } })
  const repetida = await novo.confirmar(id, pedido, () => compra)
  assert.deepEqual(repetida, { ...depois, situacao: 'repetida' })
  assert.notDeepEqual(primeira.estado, repetida.estado)
  await assert.rejects(novo.confirmar(id, { ...pedido, acao: { ...comprar, item: 'outro' } }),
    /identificador_incompativel/)
  await assert.rejects(novo.desfazer(id, { operacao: 'pagar', revisao: 3 }), /identificador_incompativel/)
  await assert.rejects(novo.confirmar(id, { ...pedido, operacao: 'outro' }), /revisao_divergente/)
  assert.equal(escritas, 0)
  assert.equal(await pasta.ler(id), arquivo)
})

test('concorrentes no mesmo arquivo serializam, pedidos idênticos produzem só uma compra', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const pedido = { revisao: 1, operacao: 'pagar', acao: comprar }
  let resolucoes = 0
  const resolver = () => {
    resolucoes++
    return compra
  }
  const respostas = await Promise.all([
    s.confirmar(id, pedido, resolver), pasta.abrir().confirmar(id, pedido, resolver)
  ])
  assert.equal(resolucoes, 1)
  assert.deepEqual(respostas.map(r => r.situacao).sort(), ['confirmada', 'repetida'])
  const resultados = await Promise.allSettled(['um', 'dois'].map(operacao =>
    s.confirmar(id, { operacao, revisao: 2, acao: { tipo: 'tempo' } }, () => {
      resolucoes++
      return [{ tipo: 'avancarRelogio', minutos: 1 }]
    })))
  assert.equal(resolucoes, 2)
  assert.equal(resultados.filter(r => r.status === 'fulfilled').length, 1)
  assert.equal(resultados.find(r => r.status === 'rejected').reason.status, 409)
  const final = await s.carregar(id)
  assert.equal(final.revisao, 3)
  assert.equal(final.estado.relogio.minuto, 481)
  assert.equal(final.estado.personagem.dinheiro.moedas, 6)
  assert.equal(item(final.estado.personagem, 'tonico'), 2)
})

test('escrita suspensa mantém o estado anterior visível sem bloquear outra campanha', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const um = await criar(s, 'um')
  const dois = await criar(s, 'dois')
  const aguardando = Promise.withResolvers()
  const liberar = Promise.withResolvers()
  const io = {
    ...fs,
    async rename(origem, destino) {
      aguardando.resolve()
      await liberar.promise
      await fs.rename(origem, destino)
    }
  }
  const pedido = { operacao: 'pagar', revisao: 1, acao: comprar }
  const emCurso = pasta.abrir({ io }).confirmar(um.id, pedido, () => compra)
  try {
    await Promise.race([aguardando.promise, emCurso])
    assert.deepEqual((await s.carregar(um.id)).estado, um.estado)
    assert.equal((await s.listar()).length, 2)
    assert.equal((await s.confirmar(dois.id, pedido, () => compra)).revisao, 2)
  } finally {
    liberar.resolve()
    await emCurso
  }
  assert.equal((await s.carregar(um.id)).revisao, 2)
})

test('Desfazer restaura todos os grupos, preserva os IDs e não desfaz o anterior por repetição', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  await assert.rejects(s.desfazer(id, { operacao: 'vazio', revisao: 1 }), /historico_vazio/)
  const base = await s.confirmar(id, { operacao: 'base', revisao: 1, acao: comprar }, () => compra)
  const pedido = { operacao: 'todos', revisao: 2, acao: { tipo: 'todos' } }
  const antes = await s.confirmar(id, pedido, (_, rolar) => {
    rolar(rolagem)
    return [
      ...compra, { tipo: 'mover', local: 'patio' }, { tipo: 'descobrir', local: 'toca' },
      { tipo: 'moverNpc', npc: 'nara', local: 'patio' }, { tipo: 'atitudeNpc', npc: 'bram', atitude: 2 },
      { tipo: 'condicaoNpc', npc: 'rui', condicao: 'afastado' }, { tipo: 'equipar', slot: 'arma', item: null },
      { tipo: 'pv', delta: -3 }, { tipo: 'recurso', recurso: 'folego', delta: -1 },
      { tipo: 'flag', id: 'autorizacao', valor: true }, { tipo: 'direito', id: 'hospedagem', valor: true },
      fase('oferecida'), fase('ativa'), vencer, fase('pronta'), { tipo: 'avancarRelogio', minutos: 1440 }
    ]
  })
  assert.notDeepEqual(antes.estado, base.estado)
  const undo = { operacao: 'voltar', revisao: 3 }
  const volta = await pasta.abrir().desfazer(id, undo)
  assert.equal(volta.revisao, 4)
  assert.deepEqual(volta.estado, base.estado)
  assert.deepEqual(estado.presentes(volta.estado), estado.presentes(base.estado))
  const arquivo = await pasta.ler(id)
  assert.equal(JSON.parse(arquivo).contador, 0)
  assert.deepEqual(await s.desfazer(id, undo), { ...volta, situacao: 'repetida' })
  assert.deepEqual(await pasta.abrir().confirmar(id, pedido, () => compra), { ...volta, situacao: 'revertida' })
  await assert.rejects(s.confirmar(id, { ...pedido, acao: comprar }), /identificador_incompativel/)
  assert.equal(await pasta.ler(id), arquivo)
})

test('após 32 ações somente as 30 últimas podem ser desfeitas, sem liberar IDs antigos', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  const acao = i => ({ operacao: 'm' + i, revisao: i, acao: { tipo: 'ganhar' } })
  for (let i = 1; i <= 32; i++) await s.confirmar(id, acao(i), () => [{ tipo: 'moedas', delta: 1 }])
  assert.equal(JSON.parse(await pasta.ler(id)).historico.length, 30)
  for (let i = 33; i < 63; i++) await s.desfazer(id, { operacao: 'd' + i, revisao: i })
  await assert.rejects(s.desfazer(id, { operacao: 'fim', revisao: 63 }), /historico_vazio/)
  const final = await pasta.abrir().carregar(id)
  assert.equal(final.revisao, 63)
  assert.equal(final.estado.personagem.dinheiro.moedas, 10)
  assert.equal((await s.confirmar(id, acao(1))).situacao, 'repetida')
  assert.equal((await s.confirmar(id, acao(3))).situacao, 'revertida')
})
