'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const estado = require('../nucleo/estado')
const { aplicar } = require('../nucleo/eventos')
const a = require('../dados/aventuras/fortaleza-fatia.json')
const ficha = require('../dados/personagens/lia.json')

const iniciar = () => estado.criar(a, ficha)
const presentes = (e, local) => estado.presentes(e, local).map(n => n.id)

function rejeitar(e, evento) {
  const antes = structuredClone(e)
  assert.throws(() => aplicar(a, e, evento))
  assert.deepEqual(e, antes)
  estado.verificar(a, e)
}

test('campanhas independentes, estado imutável e presença inicial derivada', () => {
  const uma = iniciar()
  const outra = iniciar()
  estado.verificar(a, uma)
  assert.notEqual(uma.personagem.atributos, outra.personagem.atributos)
  assert.notEqual(uma.personagem.atributos, ficha.atributos)
  assert.notEqual(uma.flags, a.inicio.flags)
  assert.equal(uma.personagem.local, 'portao')
  assert.deepEqual(uma.conhecidos, ['portao'])
  assert.deepEqual(uma.visitados, ['portao'])
  assert.deepEqual(presentes(uma), ['nara'])
  assert.equal(estado.entidade(uma, 'lia'), uma.personagem)
  assert.equal(estado.entidade(uma, 'bram').local, 'estalagem')
  assert.equal(estado.entidade(uma, 'ninguem'), undefined)
  assert.throws(() => { uma.personagem.pv.atuais = 1 }, TypeError)
  assert.throws(() => { estado.presentes(uma)[0].local = 'patio' }, TypeError)
  const nova = aplicar(a, uma, { tipo: 'pv', delta: -5 })
  assert.equal(nova.personagem.pv.atuais, 7)
  assert.deepEqual(uma, outra)
  assert.equal(outra.personagem.pv.atuais, 12)
  assert.equal(ficha.pv.atuais, 12)
})

test('nomes e descrições não identificam entidades nem determinam efeitos', () => {
  const outra = structuredClone(a)
  outra.npcs[0].nome = 'Bram'
  outra.locais[0].descricao = 'Lia está no pátio e recebeu oito moedas.'
  const e = estado.criar(outra, ficha)
  assert.deepEqual(e, iniciar())
  assert.deepEqual(presentes(e), ['nara'])
  rejeitar(e, { tipo: 'moverNpc', npc: 'Bram', local: 'patio' })
})

test('descoberta não implica visita, movimento registra ambas e não julga a passagem', () => {
  let e = iniciar()
  assert.deepEqual(estado.saidas(a, e), [{ para: 'patio', exige: { flag: 'autorizacao', valor: true } }])
  e = aplicar(a, e, { tipo: 'descobrir', local: 'estalagem' })
  assert.deepEqual(e.visitados, ['portao'])
  assert.deepEqual(e.conhecidos, ['portao', 'estalagem'])
  e = aplicar(a, e, { tipo: 'mover', local: 'patio' })
  assert.equal(e.flags.autorizacao, false)
  assert.deepEqual(presentes(e), ['rui'])
  assert.deepEqual(estado.saidas(a, e).map(s => s.para), ['portao', 'estalagem', 'toca'])
  e = aplicar(a, e, { tipo: 'mover', local: 'portao' })
  assert.deepEqual(e.visitados, ['portao', 'patio'])
  assert.deepEqual(e.conhecidos, ['portao', 'estalagem', 'patio'])
})

test('mover e afastar NPCs altera a consulta sem editar a aventura', () => {
  let e = aplicar(a, iniciar(), { tipo: 'moverNpc', npc: 'nara', local: 'patio' })
  assert.deepEqual(presentes(e), [])
  assert.deepEqual(presentes(e, 'patio'), ['nara', 'rui'])
  e = aplicar(a, e, { tipo: 'condicaoNpc', npc: 'nara', condicao: 'afastado' })
  assert.deepEqual(presentes(e, 'patio'), ['rui'])
  e = aplicar(a, e, { tipo: 'atitudeNpc', npc: 'nara', atitude: -3 })
  assert.equal(estado.entidade(e, 'nara').atitude, -3)
  assert.equal(estado.entidade(e, 'nara').local, 'patio')
  assert.equal(a.npcs[0].local, 'portao')
})

test('saldo e inventário variam separadamente, zero remove a pilha', () => {
  let e = aplicar(a, iniciar(), { tipo: 'moedas', delta: -8 })
  assert.equal(e.personagem.dinheiro.moedas, 0)
  assert.deepEqual(e.personagem.inventario, ficha.inventario)
  e = aplicar(a, e, { tipo: 'inventario', item: 'tonico', delta: 2 })
  assert.equal(e.personagem.inventario.find(i => i.id === 'tonico').quantidade, 3)
  e = aplicar(a, e, { tipo: 'inventario', item: 'tonico', delta: -3 })
  assert.ok(!e.personagem.inventario.some(i => i.id === 'tonico'))
  e = aplicar(a, e, { tipo: 'inventario', item: 'cerveja', delta: 1 })
  assert.deepEqual(e.personagem.inventario.at(-1), { id: 'cerveja', quantidade: 1 })
})

test('equipar exige posse e slot correto, CA acompanha equipamentos', () => {
  let e = iniciar()
  assert.equal(estado.ca(a, e), 16)
  const retirar = { tipo: 'inventario', item: 'escudo', delta: -1 }
  rejeitar(e, retirar)
  e = aplicar(a, e, { tipo: 'equipar', slot: 'escudo', item: null })
  assert.equal(estado.ca(a, e), 14)
  e = aplicar(a, e, retirar)
  const equipar = { tipo: 'equipar', slot: 'escudo', item: 'escudo' }
  rejeitar(e, equipar)
  e = aplicar(a, e, { tipo: 'inventario', item: 'escudo', delta: 1 })
  e = aplicar(a, e, equipar)
  assert.equal(estado.ca(a, e), 16)
  e = aplicar(a, e, { tipo: 'equipar', slot: 'armadura', item: null })
  assert.equal(estado.ca(a, e), null)
})

test('PV e recursos admitem limites, diária só pode ser consumida uma vez e não cura por si', () => {
  let e = aplicar(a, iniciar(), { tipo: 'pv', delta: -12 })
  e = aplicar(a, e, { tipo: 'recurso', recurso: 'folego', delta: -1 })
  const diaria = { tipo: 'direito', id: 'hospedagem', valor: true }
  e = aplicar(a, e, diaria)
  assert.equal(e.direitos.hospedagem, true)
  rejeitar(e, diaria)
  const consumir = { ...diaria, valor: false }
  e = aplicar(a, e, consumir)
  rejeitar(e, consumir)
  assert.equal(e.personagem.pv.atuais, 0)
  assert.equal(e.personagem.recursos.folego.atual, 0)
  e = aplicar(a, e, { tipo: 'recurso', recurso: 'folego', delta: 1 })
  e = aplicar(a, e, { tipo: 'pv', delta: 12 })
  assert.equal(e.personagem.pv.atuais, 12)
  assert.equal(e.personagem.recursos.folego.atual, 1)
})

test('missão avança sem saltos, conclusão de encontro e crédito são fatos distintos', () => {
  let e = iniciar()
  const fase = estado => ({ tipo: 'missao', id: 'vigilia', estado })
  rejeitar(e, fase('ativa'))
  e = aplicar(a, e, fase('oferecida'))
  e = aplicar(a, e, fase('ativa'))
  rejeitar(e, fase('oferecida'))
  rejeitar(e, fase('pronta'))
  e = aplicar(a, e, { tipo: 'encontro', id: 'matilha', estado: 'vencido' })
  assert.equal(e.encontros.matilha, 'vencido')
  assert.equal(e.missoes.vigilia, 'ativa')
  e = aplicar(a, e, fase('pronta'))
  e = aplicar(a, e, fase('concluida'))
  assert.equal(e.missoes.vigilia, 'concluida')
  assert.equal(e.personagem.dinheiro.moedas, 8)
  rejeitar(e, fase('concluida'))
  rejeitar(e, { tipo: 'encontro', id: 'matilha', estado: 'intacto' })
})

test('relógio atravessa meia-noite e vários dias, recusa estouro sem avanço parcial', () => {
  let e = aplicar(a, iniciar(), { tipo: 'avancarRelogio', minutos: 959 })
  assert.deepEqual(e.relogio, { dia: 1, minuto: 1439 })
  e = aplicar(a, e, { tipo: 'avancarRelogio', minutos: 2881 })
  assert.deepEqual(e.relogio, { dia: 4, minuto: 0 })
  const limite = structuredClone(e)
  limite.relogio.dia = Number.MAX_SAFE_INTEGER
  rejeitar(limite, { tipo: 'avancarRelogio', minutos: 1440 })
})

test('eventos malformados, referências inválidas e estouros preservam o estado integral', () => {
  const e = iniciar()
  for (const evento of [
    null, {}, { tipo: 'narrar' }, { tipo: 'moedas' }, { tipo: 'moedas', delta: -1, extra: true },
    { tipo: 'moedas', delta: '2' }, { tipo: 'moedas', delta: -9 }, { tipo: 'moedas', delta: NaN },
    { tipo: 'moedas', delta: Infinity }, { tipo: 'moedas', delta: Number.MAX_SAFE_INTEGER },
    { tipo: 'descobrir', local: 'nada' }, { tipo: 'mover', local: 'nada' },
    { tipo: 'moverNpc', npc: 'nara', local: 'nada' }, { tipo: 'moverNpc', npc: 'lia', local: 'patio' },
    { tipo: 'atitudeNpc', npc: 'rui', atitude: 4 }, { tipo: 'condicaoNpc', npc: 'rui', condicao: true },
    { tipo: 'inventario', item: 'tonico', delta: -2 }, { tipo: 'inventario', item: 'nada', delta: 1 },
    { tipo: 'inventario', item: 'tonico', delta: 0.1 }, { tipo: 'inventario', item: 'tonico', delta: 0 },
    { tipo: 'equipar', slot: 'arma', item: 'escudo' }, { tipo: 'equipar', slot: 'anel', item: null },
    { tipo: 'pv', delta: 1 }, { tipo: 'pv', delta: -13 }, { tipo: 'recurso', recurso: 'folego', delta: 1 },
    { tipo: 'recurso', recurso: 'mana', delta: 1 }, { tipo: 'flag', id: 'constructor', valor: true },
    { tipo: 'flag', id: 'autorizacao', valor: 1 }, { tipo: 'direito', id: 'outro', valor: true },
    { tipo: 'missao', id: 'outra', estado: 'oferecida' }, { tipo: 'encontro', id: 'matilha', estado: 'outro' },
    { tipo: 'avancarRelogio', minutos: -1 }, { tipo: 'avancarRelogio', minutos: 0.5 }
  ]) rejeitar(e, evento)
})

test('duas missões só podem avançar com a vitória do respectivo encontro', () => {
  const { aplicarConjunto } = require('../nucleo/eventos')
  const outra = structuredClone(a)
  outra.missoes.ronda = structuredClone(outra.missoes.vigilia)
  outra.missoes.ronda.objetivo.encontro = 'bando'
  outra.encontros.bando = structuredClone(outra.encontros.matilha)
  outra.encontros.bando.exige.missao = 'ronda'
  outra.encontros.bando.inimigos = [{ ...outra.encontros.bando.inimigos[0], id: 'outro-lobo' }]
  outra.inicio.missoes.ronda = 'disponivel'
  outra.inicio.encontros.bando = 'intacto'
  let e = estado.criar(outra, ficha)
  const fase = (id, estado) => ({ tipo: 'missao', id, estado })
  for (const id of ['vigilia', 'ronda']) {
    e = aplicarConjunto(outra, e, [fase(id, 'oferecida'), fase(id, 'ativa')])
  }
  const antes = structuredClone(e)
  const premio = [fase('ronda', 'pronta'), fase('ronda', 'concluida'), { tipo: 'moedas', delta: 6 }]
  const vitoria = { tipo: 'encontro', id: 'bando', estado: 'vencido' }
  assert.throws(() => aplicarConjunto(outra, e, [...premio, vitoria]), /Objetivo/)
  assert.deepEqual(e, antes)
  const concluida = aplicarConjunto(outra, e, [vitoria, ...premio])
  assert.deepEqual(concluida.missoes, { vigilia: 'ativa', ronda: 'concluida' })
  assert.deepEqual(concluida.encontros, { matilha: 'intacto', bando: 'vencido' })
  assert.equal(concluida.personagem.dinheiro.moedas, 14)
  assert.throws(() => aplicar(outra, concluida, fase('vigilia', 'pronta')), /Objetivo/)
  assert.throws(() => aplicar(outra, concluida, fase('ronda', 'concluida')), /Transição/)
  const quebrado = structuredClone(concluida)
  quebrado.encontros.bando = 'intacto'
  assert.throws(() => estado.restaurar(outra, JSON.stringify(quebrado)), /Objetivo/)
  outra.missoes.ronda.objetivo.encontro = 'matilha'
  assert.throws(() => estado.criar(outra, ficha), /Objetivo/)
})
