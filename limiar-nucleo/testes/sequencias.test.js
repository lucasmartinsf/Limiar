'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const estado = require('../nucleo/estado')
const { aplicar } = require('../nucleo/eventos')
const a = require('../dados/aventuras/fortaleza-fatia.json')
const ficha = require('../dados/personagens/lia.json')

// Cada passo válido traz o valor que deve ser observado, calculado antes da aplicação.
function passo(e, sortear) {
  const p = e.personagem
  const moedas = p.dinheiro.moedas
  const quantidade = s => s.personagem.inventario.find(i => i.id === 'tonico')?.quantidade ?? 0
  const locais = a.locais.filter(l => l.id !== p.local)
  switch (sortear(8)) {
    case 0: {
      const local = locais[sortear(locais.length)].id
      return [{ tipo: 'mover', local }, s => s.personagem.local, local]
    }
    case 1: {
      const delta = moedas && sortear(2) ? -1 - sortear(moedas) : 1 + sortear(10)
      return [{ tipo: 'moedas', delta }, s => s.personagem.dinheiro.moedas, moedas + delta]
    }
    case 2: {
      const pv = (p.pv.atuais + 1 + sortear(p.pv.maximo)) % (p.pv.maximo + 1)
      return [{ tipo: 'pv', delta: pv - p.pv.atuais }, s => s.personagem.pv.atuais, pv]
    }
    case 3: {
      const delta = quantidade(e) && sortear(2) ? -1 : 1
      return [{ tipo: 'inventario', item: 'tonico', delta }, quantidade, quantidade(e) + delta]
    }
    case 4: {
      const valor = !e.flags.autorizacao
      return [{ tipo: 'flag', id: 'autorizacao', valor }, s => s.flags.autorizacao, valor]
    }
    case 5: {
      const valor = !e.direitos.hospedagem
      return [{ tipo: 'direito', id: 'hospedagem', valor }, s => s.direitos.hospedagem, valor]
    }
    case 6: {
      const minutos = 1 + sortear(3000)
      const tempo = s => (s.relogio.dia - 1) * 1440 + s.relogio.minuto
      return [{ tipo: 'avancarRelogio', minutos }, tempo, tempo(e) + minutos]
    }
    default: {
      const atual = p.recursos.folego.atual
      const delta = atual ? -1 : 1
      return [{ tipo: 'recurso', recurso: 'folego', delta }, s => s.personagem.recursos.folego.atual, 1 - atual]
    }
  }
}

test('200 sementes fixas intercalam passos válidos e erros sem efeitos parciais', t => {
  let aceitos = 0
  let recusados = 0
  const tipos = new Set()
  for (let semente = 1; semente <= 200; semente++) {
    let x = semente
    function sortear(n) {
      x = (Math.imul(1664525, x) + 1013904223) >>> 0
      return Math.floor(x * n / 2 ** 32)
    }
    let e = estado.criar(a, ficha)
    let replica = estado.criar(a, ficha)
    for (let i = 0; i < 30; i++) {
      const contexto = 'semente ' + semente + ', passo ' + i
      const antes = JSON.stringify(e)
      if (i % 3 === 2) {
        const erros = [
          { tipo: 'moedas', delta: -e.personagem.dinheiro.moedas - 1 },
          { tipo: 'moverNpc', npc: 'nara', local: 'inexistente' },
          { tipo: 'pv', delta: -e.personagem.pv.atuais - 1 },
          { tipo: 'equipar', slot: 'arma', item: 'tonico' },
          { tipo: 'inventario', item: 'espada', delta: -1 },
          { tipo: 'recurso', recurso: 'folego', delta: 2 },
          { tipo: 'missao', id: 'vigilia', estado: 'concluida' },
          { tipo: 'mover', local: 'nada' }
        ]
        const erro = erros[sortear(erros.length)]
        assert.throws(() => aplicar(a, e, erro), Error, contexto)
        assert.equal(JSON.stringify(e), antes, contexto)
        recusados++
      } else {
        const [evento, observar, esperado] = passo(e, sortear)
        const novo = aplicar(a, e, evento)
        assert.equal(JSON.stringify(e), antes, contexto)
        assert.notEqual(observar(e), esperado, contexto)
        assert.equal(observar(novo), esperado, contexto)
        replica = aplicar(a, replica, evento)
        e = novo
        tipos.add(evento.tipo)
        aceitos++
      }
      estado.verificar(a, e)
      assert.deepEqual(e, replica, contexto)
    }
    const restaurado = estado.restaurar(a, JSON.stringify(e))
    assert.deepEqual(restaurado, e)
    assert.ok(Object.isFrozen(restaurado.personagem.pv))
  }
  assert.equal(tipos.size, 8)
  assert.equal(aceitos, 4000)
  assert.equal(recusados, 2000)
  t.diagnostic(aceitos + ' mudanças verificadas, ' + recusados + ' rejeições e 200 restaurações')
})
