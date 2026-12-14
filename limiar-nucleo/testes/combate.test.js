'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const a = require('../dados/aventuras/fortaleza-fatia.json')
const ficha = require('../dados/personagens/lia.json')
const estado = require('../nucleo/estado')
const eventos = require('../nucleo/eventos')
const acoes = require('../nucleo/acoes')
const combate = require('../nucleo/combate')

const entrada = eventos.aplicarConjunto(a, estado.criar(a, ficha), [
  { tipo: 'mover', local: 'patio' },
  { tipo: 'missao', id: 'vigilia', estado: 'oferecida' },
  { tipo: 'missao', id: 'vigilia', estado: 'ativa' }
])
const toca = { tipo: 'mover', destino: 'toca' }
const cinza = 'lobo-cinza'
const ruivo = 'lobo-ruivo'
const atacar = alvo => ({ tipo: 'atacar', alvo })
const aproximar = alvo => ({ tipo: 'aproximar', alvo })
const folego = { tipo: 'folego' }
const passar = { tipo: 'passar' }

function agir(e, acao, ...faces) {
  const rolar = () => {
    assert.ok(faces.length, 'Rolagem inesperada')
    return { total: faces.shift() }
  }
  const r = acoes.resolver(a, e, rolar, acao)
  assert.equal(faces.length, 0, 'Faltou rolagem')
  if (!r.eventos.length) return e
  const novo = eventos.aplicarConjunto(a, e, r.eventos)
  estado.verificarConfirmado(a, novo)
  return novo
}

test('iniciativa usa Destreza, desempate autoral e turnos automáticos antes e depois de Lia', () => {
  const empate = agir(entrada, toca, 10, 11, 11)
  assert.deepEqual(empate.combate.ordem.map(i => i.id), ['lia', cinza, ruivo])
  const e = agir(entrada, toca, 10, 9, 20, 14)
  assert.deepEqual(e.combate.ordem.map(i => i.id), [ruivo, 'lia', cinza])
  assert.equal(e.combate.turno, 1)
  assert.equal(e.personagem.pv.atuais, 10)
  assert.equal(e.combate.inimigos[ruivo].distancia, 5)
  assert.equal(e.combate.inimigos[cinza].distancia, 20)
  const r = agir(e, passar, 13, 14)
  assert.equal(r.combate.rodada, 2)
  assert.equal(r.combate.turno, 1)
  assert.equal(r.personagem.pv.atuais, 8)
  assert.equal(r.combate.inimigos[cinza].distancia, 5)
  assert.deepEqual(estado.restaurar(a, JSON.stringify(r)), r)
})

test('movimento por par, alcance, equipamento, economia e recusa de ações incompatíveis', () => {
  const e = agir(entrada, toca, 20, 10, 1)
  assert.deepEqual(acoes.caminhos(a, e), [])
  for (const acao of [atacar(cinza), atacar('lia'), atacar('outro'), aproximar('x'), folego,
    { tipo: 'mover', destino: 'patio' }, { tipo: 'usar', item: 'tonico' }, { tipo: 'descansar' }, toca]) {
    assert.equal(agir(e, acao), e)
  }
  const perto = agir(e, aproximar(cinza))
  assert.equal(perto.combate.movimento, 0)
  assert.equal(perto.combate.acao, true)
  assert.equal(agir(perto, aproximar(ruivo)), perto)
  assert.equal(agir(perto, atacar(ruivo)), perto)
  const semArma = eventos.aplicar(a, perto, { tipo: 'equipar', slot: 'arma', item: null })
  assert.equal(agir(semArma, atacar(cinza)), semArma)
  const gasto = eventos.aplicar(a, perto, { tipo: 'gastar', parte: 'acao' })
  assert.equal(agir(gasto, atacar(cinza)), gasto)
  assert.throws(() => eventos.aplicar(a, gasto, { tipo: 'gastar', parte: 'acao' }))
  const inimigo = eventos.aplicar(a, gasto, { tipo: 'proximoTurno' })
  assert.equal(agir(inimigo, passar), inimigo)
  assert.equal(agir(inimigo, atacar(cinza)), inimigo)
  assert.throws(() => estado.verificarConfirmado(a, inimigo))
})

test('erro, fôlego como bônus, acerto na CA, alvo derrotado sem turno e vitória sem pagamento', () => {
  const perto = agir(agir(entrada, toca, 20, 10, 1), aproximar(cinza))
  const ferida = agir(perto, atacar(cinza), 5, 14, 20)
  assert.equal(ferida.combate.inimigos[cinza].pv, 4)
  assert.equal(ferida.personagem.pv.atuais, 8)
  assert.equal(agir(ferida, { tipo: 'usar', item: 'tonico' }), ferida)
  assert.ok(combate.opcoes(a, ferida).folego)
  const recuperada = agir(ferida, folego)
  assert.equal(recuperada.personagem.pv.atuais, 12)
  assert.equal(recuperada.personagem.recursos.folego.atual, 0)
  assert.equal(recuperada.combate.bonus, false)
  assert.equal(recuperada.combate.acao, true)
  assert.equal(agir(recuperada, folego), recuperada)
  const um = agir(recuperada, atacar(cinza), 6, 14)
  assert.equal(um.personagem.pv.atuais, 10)
  assert.equal(um.combate.inimigos[cinza].pv, 0)
  assert.equal(um.combate.bonus, true)
  assert.equal(agir(um, folego), um)
  assert.equal(agir(um, atacar(cinza)), um)
  assert.equal(agir(um, aproximar(cinza)), um)
  const fim = agir(um, atacar(ruivo), 20)
  assert.equal(fim.combate, null)
  assert.equal(fim.missoes.vigilia, 'pronta')
  assert.equal(fim.encontros.matilha, 'vencido')
  assert.deepEqual(fim.personagem, um.personagem)
  const volta = agir(fim, { tipo: 'mover', destino: 'patio' })
  assert.equal(agir(volta, toca), volta)
  assert.equal(agir(volta, atacar(ruivo)), volta)
})

test('resgate com 1 PV durante iniciativa não gera dano excedente nem cobra recursos', () => {
  const fragil = eventos.aplicar(a, entrada, { tipo: 'pv', delta: -11 })
  const r = agir(fragil, toca, 1, 19, 20, 14)
  assert.equal(r.combate, null)
  assert.deepEqual(r.personagem, fragil.personagem)
  assert.equal(r.encontros.matilha, 'intacto')
  assert.equal(r.missoes.vigilia, 'ativa')
  const nova = agir(r, toca, 19, 2, 3)
  for (const i of Object.values(nova.combate.inimigos)) assert.deepEqual(i, { pv: 4, distancia: 20 })
  assert.equal(agir(nova, folego).personagem.pv.atuais, 6)
})

test('restauração rejeita combate inconsistente e comandos não aceitam dados, dano ou ator do cliente', () => {
  const e = agir(entrada, toca, 19, 12, 15)
  for (const adulterar of [
    c => { c.rodada = 0 }, c => { c.turno = 3 }, c => { c.ordem.reverse() },
    c => { c.inimigos[cinza].pv = 5 }, c => { c.inimigos[ruivo].distancia = -1 },
    c => { c.ordem[0].face = 40 }, c => { c.inimigos.lia = { pv: 1 } },
    c => { c.movimento = 16 }, c => { c.encontro = 'outro' }, c => { c.acao = false }
  ]) {
    const copia = structuredClone(e)
    adulterar(copia.combate)
    assert.throws(() => estado.restaurar(a, JSON.stringify(copia)))
  }
  for (const extras of [{ dano: 99 }, { face: 20 }, { ator: cinza }, { alvo: 0 }, { arma: 'espada' }]) {
    assert.throws(() => acoes.validar({ ...atacar(ruivo), ...extras }, false))
  }
})
