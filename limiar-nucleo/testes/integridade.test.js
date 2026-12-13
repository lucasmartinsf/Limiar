'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const estado = require('../nucleo/estado')
const { validar } = require('../nucleo/conteudo')
const aventura = require('../dados/aventuras/fortaleza-fatia.json')
const ficha = require('../dados/personagens/lia.json')

test('a validação autoral rejeita referências quebradas e valores mecânicos inválidos', () => {
  validar(aventura, ficha)
  for (const corromper of [
    a => { a.locais[1].id = 'portao' },
    a => { a.npcs[1].id = 'lia' },
    a => { a.npcs[0].local = 'ruinas' },
    a => { a.inicio.local = 'inexistente' },
    a => { a.locais[0].saidas[0].para = 'ruinas' },
    a => { a.locais[0].saidas[0].exige.flag = 'outra' },
    a => { a.locais[1].saidas[2].exige.missao = 'outra' },
    a => { a.locais[3].saidas[0].exige.encontro = 'outro' },
    a => { a.entrada.persuasao.tentativa.flag = 'outra' },
    a => { a.entrada.suborno.preco = 0 },
    a => { a.comercio.ofertas[0].npc = 'outro' },
    a => { a.comercio.ofertas[0].entrega.item = 'outro' },
    a => { a.comercio.ofertas[0].entrega.quantidade = 0 },
    a => { a.comercio.ofertas[1].preco = '1' },
    a => { a.comercio.ofertas[2].entrega.direito = 'outro' },
    a => { a.descanso.restaurarRecursos.push('mana') },
    a => { a.missoes.vigilia.objetivo.encontro = 'outro' },
    a => { a.missoes.vigilia.aceite.para = 'concluida' },
    a => { a.missoes.vigilia.recompensa.moedas = -1 },
    a => { a.encontros.matilha.exige.missao = 'outra' },
    a => { a.encontros.matilha.derrota.pvAposResgate = 13 },
    a => { a.encontros.matilha.derrota.destino = 'outro' },
    a => { a.encontros.matilha.inimigos[0].pv = 0 },
    a => { a.itens[0].danoFixo = -1 }
  ]) {
    const a = structuredClone(aventura)
    corromper(a)
    assert.throws(() => validar(a, ficha), Error, String(corromper))
  }
})

test('ficha inconsistente não inicializa campanha', () => {
  for (const corromper of [
    f => { f.id = 'outra' },
    f => { f.ca++ },
    f => { f.pv.maximo++ },
    f => { f.atributos.forca.valor = 5 },
    f => { f.pericias.persuasao.bonus++ },
    f => { f.proficiencias.equipamento.push('anel') },
    f => { f.inventario.pop() },
    f => { f.inventario[0].quantidade = 0 },
    f => { f.recursos.folego.atual = 2 },
    f => { f.dinheiro.moedas = 1.5 }
  ]) {
    const f = structuredClone(ficha)
    corromper(f)
    assert.throws(() => estado.criar(aventura, f), Error, String(corromper))
  }
})

test('restauração recusa presença persistida, identidades ambíguas e estados inconsistentes', () => {
  const inicial = estado.criar(aventura, ficha)
  for (const corromper of [
    e => { e.versao++ },
    e => { e.aventura = 'outra' },
    e => { e.presentes = ['bram'] },
    e => { e.personagem.posicao = 'toca' },
    e => { e.personagem.local = 'patio' },
    e => { e.visitados.push('toca') },
    e => { e.conhecidos.push('ruinas') },
    e => { e.npcs[1].id = 'nara' },
    e => { e.npcs[0].local = 'ruinas' },
    e => { e.npcs[0].presente = true },
    e => { e.npcs[0].atitude = -4 },
    e => { e.personagem.inventario.push(e.personagem.inventario[0]) },
    e => { e.personagem.inventario[0].quantidade = -1 },
    e => { e.personagem.equipamento.arma = 'machado' },
    e => { e.personagem.dinheiro.moedas = -1 },
    e => { e.personagem.pv.atuais = 13 },
    e => { e.personagem.recursos.folego.atual = -1 },
    e => { e.flags.outra = false },
    e => { e.direitos.hospedagem = 1 },
    e => { e.missoes.vigilia = 'outra' },
    e => { e.encontros.matilha = 'outro' },
    e => { e.relogio.minuto = 1440 },
    e => { e.relogio.dia = 0 },
    e => { e.pendencia = {} }
  ]) {
    const e = structuredClone(inicial)
    corromper(e)
    assert.throws(() => estado.restaurar(aventura, JSON.stringify(e)), Error, String(corromper))
  }
})

test('invariantes impedem perda silenciosa de dados na serialização', () => {
  for (const valor of [undefined, NaN, Infinity, -Infinity, -0, 1n, Symbol(), () => {}, new Date()]) {
    const e = structuredClone(estado.criar(aventura, ficha))
    e.personagem.dinheiro.moedas = valor
    assert.throws(() => estado.verificar(aventura, e))
  }
  const e = structuredClone(estado.criar(aventura, ficha))
  e.combate = e
  assert.throws(() => estado.verificar(aventura, e), /ciclo/)
})
