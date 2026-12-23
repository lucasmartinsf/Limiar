'use strict'

// ALPHA.A1. Primeiro playtest: na Estalagem Azul, com Bram presente, "Vou até Bram" levou Lia ao pátio. Só dados
// sintéticos do cenário público; nenhuma sessão real, nenhuma inferência. As etapas imitam respostas R3 possíveis.
// `dizer` chama o motor sem cartão, como a rota de texto do núcleo; `cartao` passa pela revisão do Alpha. A ALPHA.A6
// trocou, só no cartão, a recusa pelo aviso quando o intérprete dá um lugar visível.
const test = require('node:test')
const assert = require('node:assert/strict')
const { a } = require('../avaliacao/cenarios')
const { cenariosR2: casos } = require('../avaliacao/r2')
const { resolver } = require('../nucleo/jogada')
const { aplicarConjunto } = require('../nucleo/eventos')
const { propor } = require('../servidor/alpha/revisao')

const cena = n => casos[n - 1].estado
const mudar = (e, ...eventos) => aplicarConjunto(a, e, eventos)
const nunca = () => assert.fail('Nenhum dado deveria ser rolado')
const mover = alvo => ({ acao: 'mover', alvo })

// Estalagem depois de descansar, como no turno do playtest; pátio depois de conhecer Bram e a trilha.
const estalagem = cena(3)
const patio = mudar(estalagem, { tipo: 'mover', local: 'patio' })
const trilha = cena(15)

function dizer(e, frase, etapa) {
  const { eventos, interacao } = resolver(a, e, nunca, { passos: [etapa] }, frase)
  return { ...interacao, eventos }
}

function cartao(e, frase, etapa) {
  const c = { id: 'sintetica', revisao: 1, estado: e, proposta: null }
  return propor(a, c, { operacao: 'op', texto: frase, passos: [etapa], ordem: 1 }).resumo
}

test('Vou até Bram, com Bram na estalagem, não tira Lia do lugar com nenhum alvo', () => {
  assert.equal(estalagem.personagem.local, 'estalagem')
  for (const alvo of [null, 'bram', 'Bram', 'patio', 'Pátio da fortaleza']) {
    const r = dizer(estalagem, 'Vou até Bram', mover(alvo))
    assert.deepEqual(r.eventos, [], 'alvo ' + alvo)
    assert.equal(r.resultado, 'esclarecimento', 'alvo ' + alvo)
    assert.match(r.texto, /^Bram está aqui\. Você não saiu do lugar\./, 'alvo ' + alvo)
    assert.equal(r.proposta, undefined)
    assert.equal(r.termos, undefined)
  }
})

test('o cartão de revisão não oferece um destino que nem a frase nem o intérprete deram', () => {
  for (const alvo of [null, 'bram']) {
    const resumo = cartao(estalagem, 'Vou até Bram', mover(alvo))
    assert.equal(resumo.alvo, '', 'alvo ' + alvo)
    assert.equal(resumo.efeito, 'Nenhum deslocamento. Nada muda no jogo.')
    assert.match(resumo.aviso, /^Bram está aqui/)
  }
  // ALPHA.A6: com o lugar dado pelo intérprete, o cartão propõe sair e avisa que Bram está ali.
  const resumo = cartao(estalagem, 'Vou até Bram', mover('patio'))
  assert.equal(resumo.alvo, 'Pátio da fortaleza')
  assert.equal(resumo.aviso, 'Você citou Bram, que está aqui. Se confirmar, Lia sai daqui.')
})

test('contraprovas: sair e voltar continuam levando ao pátio; a estalagem citada continua valendo', () => {
  const ida = (e, frase, alvo) => dizer(e, frase, mover(alvo)).eventos
  assert.deepEqual(ida(estalagem, 'Saio da estalagem', null), [{ tipo: 'mover', local: 'patio' }])
  assert.deepEqual(ida(estalagem, 'Volto até a fortaleza', null), [{ tipo: 'mover', local: 'patio' }])
  assert.deepEqual(ida(estalagem, 'Volto até a fortaleza', 'patio'), [{ tipo: 'mover', local: 'patio' }])
  for (const alvo of ['estalagem', 'Estalagem Azul']) {
    assert.deepEqual(ida(patio, 'Vou à estalagem procurar Bram', alvo), [{ tipo: 'mover', local: 'estalagem' }])
  }
  assert.equal(cartao(estalagem, 'Saio da estalagem', mover(null)).alvo, 'Pátio da fortaleza')
})

test('Vou até Bram a partir do pátio entra na estalagem ou pergunta, nunca outro destino', () => {
  for (const e of [patio, trilha]) {
    for (const alvo of [null, 'bram', 'estalagem']) {
      const r = dizer(e, 'Vou até Bram', mover(alvo))
      assert.deepEqual(r.eventos, [{ tipo: 'mover', local: 'estalagem' }], 'alvo ' + alvo)
      assert.equal(cartao(e, 'Vou até Bram', mover(alvo)).alvo, 'Estalagem Azul')
    }
    for (const alvo of ['portao', 'toca']) {
      const r = dizer(e, 'Vou até Bram', mover(alvo))
      assert.deepEqual(r.eventos, [], 'alvo ' + alvo)
      assert.equal(r.resultado, 'esclarecimento')
      assert.match(r.texto, /^Bram não está aqui\./)
    }
  }
  // Sem ter visto Bram, o nome não indica lugar nem revela quem ele é.
  const antes = cena(8)
  for (const alvo of [null, 'bram', 'estalagem', 'portao']) {
    const r = dizer(antes, 'Vou até Bram', mover(alvo))
    assert.deepEqual(r.eventos, [], 'alvo ' + alvo)
    assert.equal(r.resultado, 'esclarecimento')
    assert.doesNotMatch(r.texto, /Bram/)
  }
})

test('a citação compara palavras inteiras', () => {
  // "Brama" não é Bram; a proteção não se aplica e o comportamento anterior continua.
  const r = dizer(estalagem, 'Vou até Brama', mover(null))
  assert.deepEqual(r.eventos, [{ tipo: 'mover', local: 'patio' }])
  const papel = dizer(estalagem, 'Vou até o estalajadeiro', mover(null))
  assert.deepEqual(papel.eventos, [])
  assert.match(papel.texto, /^Bram está aqui/)
})

test('com outra etapa no pedido, a citação pode ser dela e o deslocamento segue como antes', () => {
  const falar = { acao: 'falar', alvo: 'bram' }
  const { eventos } = resolver(a, estalagem, nunca, { passos: [mover(null), falar] }, 'Saio e falo com Bram.')
  assert.deepEqual(eventos, [{ tipo: 'mover', local: 'patio' }])
  // No Alpha, a segunda etapa chega sozinha, com ordem 2, e também não é barrada.
  const c = { id: 'sintetica', revisao: 1, estado: estalagem, proposta: null }
  const segunda = propor(a, c, { operacao: 'op', texto: 'Falo com Bram e saio.', passos: [mover(null)], ordem: 2 })
  assert.equal(segunda.resumo.alvo, 'Pátio da fortaleza')
  assert.equal(segunda.resumo.aviso, '')
})
