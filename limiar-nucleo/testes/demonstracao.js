'use strict'

const assert = require('node:assert/strict')
const estado = require('../nucleo/estado')
const eventos = require('../nucleo/eventos')
const aventura = require('../dados/aventuras/fortaleza-fatia.json')
const lia = require('../dados/personagens/lia.json')

let e = estado.criar(aventura, lia)
function aplicar(evento) {
  e = eventos.aplicar(aventura, e, evento)
}

function conferir(local, npc) {
  assert.equal(e.personagem.local, local)
  assert.deepEqual(estado.presentes(e).map(n => n.id), [npc])
  console.log(local, 'com', npc)
}

conferir('portao', 'nara')
aplicar({ tipo: 'flag', id: 'autorizacao', valor: true })
aplicar({ tipo: 'mover', local: 'patio' })
conferir('patio', 'rui')

const oferta = aventura.comercio.ofertas.find(o => o.entrega.item === 'tonico')
aplicar({ tipo: 'moedas', delta: -oferta.preco })
aplicar({ tipo: 'inventario', item: oferta.entrega.item, delta: oferta.entrega.quantidade })
aplicar({ tipo: 'mover', local: 'estalagem' })
conferir('estalagem', 'bram')
aplicar({ tipo: 'missao', id: 'vigilia', estado: 'oferecida' })
assert.equal(e.missoes.vigilia, 'oferecida')
aplicar({ tipo: 'missao', id: 'vigilia', estado: 'ativa' })

const restaurado = estado.restaurar(aventura, JSON.stringify(e))
assert.deepEqual(restaurado, e)
estado.verificar(aventura, restaurado)
assert.equal(restaurado.flags.autorizacao, true)
assert.equal(restaurado.personagem.dinheiro.moedas, 6)
assert.equal(restaurado.personagem.inventario.find(i => i.id === 'tonico').quantidade, 2)
assert.equal(restaurado.missoes.vigilia, 'ativa')
assert.deepEqual(restaurado.visitados, ['portao', 'patio', 'estalagem'])
console.log('Restauração íntegra. Autorização ativa, 6 moedas, 2 tônicos e missão ativa.')
