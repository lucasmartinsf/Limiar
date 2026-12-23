'use strict'

// ALPHA.A8. Depois da vitória, Bram, Rui e o texto da missão ainda tratavam os lobos como ameaça presente. O conteúdo
// da aventura não muda, para não romper campanhas existentes. Só dados sintéticos, sem intérprete nem inferência paga.
const test = require('node:test')
const assert = require('node:assert/strict')
const a = require('../dados/aventuras/fortaleza-fatia.json')
const ficha = require('../dados/personagens/lia.json')
const estado = require('../nucleo/estado')
const eventos = require('../nucleo/eventos')
const acoes = require('../nucleo/acoes')
const intencoes = require('../nucleo/intencoes')

const nunca = () => assert.fail('Nenhum dado deveria ser rolado')
const sorte = ({ chave, quantidade, lados }) =>
  ({ quantidade, lados, total: chave.startsWith('ataque.lobo') ? 1 : lados })
const agir = (e, acao, rolar = nunca) => {
  const r = acoes.resolver(a, e, rolar, acao)
  return [r.eventos.length ? eventos.aplicarConjunto(a, e, r.eventos) : e, r]
}
const seguir = (e, ...lista) => lista.reduce((x, acao) => agir(x, acao, sorte)[0], e)
const ir = destino => ({ tipo: 'mover', destino })
const falar = (e, npc) => {
  const [depois, r] = agir(e, { tipo: 'falar', npc })
  return [r.interacao.texto, r.eventos, depois]
}
const perguntar = (e, assunto) => {
  const passo = { tipo: 'informar', assunto, sobre: null, referencia: null }
  return intencoes.resolver(a, e, nunca, { passos: [passo], excedente: false }).interacao.texto
}

const patio = seguir(estado.criar(a, ficha), { tipo: 'subornar' }, ir('patio'))
const ativa = seguir(patio, ir('estalagem'), { tipo: 'falar', npc: 'bram' }, { tipo: 'aceitar', missao: 'vigilia' },
  ir('patio'))
let vencida = seguir(ativa, ir('toca'))
while (vencida.combate) {
  const alvo = a.encontros.matilha.inimigos.find(i => vencida.combate.inimigos[i.id].pv).id
  vencida = seguir(vencida, { tipo: 'aproximar', alvo }, { tipo: 'atacar', alvo })
}
const pronta = seguir(vencida, ir('patio'))
const paga = seguir(pronta, ir('estalagem'), { tipo: 'entregar', missao: 'vigilia' })

test('a aventura jogada passa pelas fases esperadas', () => {
  assert.deepEqual([ativa, pronta, paga].map(e => e.missoes.vigilia), ['ativa', 'pronta', 'concluida'])
})

test('Rui deixa de alertar sobre os lobos assim que Lia vence, sem efeito no estado', () => {
  for (const e of [pronta, seguir(paga, ir('patio'))]) {
    assert.deepEqual(falar(e, 'rui').slice(0, 2), ['Rui — “Sem uivos, a feira volta a respirar.”', []])
  }
})

test('Bram reconhece a vitória depois de pagar, sem efeito no estado', () => {
  const fala = 'Bram — “Entre, aqueça as mãos. A trilha está calma, graças a você.”'
  assert.deepEqual(falar(paga, 'bram').slice(0, 2), [fala, []])
})

test('perguntar pela missão não repete o pedido já cumprido', () => {
  for (const assunto of ['missao', 'trabalho']) {
    assert.equal(perguntar(pronta, assunto),
      'Silêncio para o sino · pronta para entrega. Volte a Bram para receber 6 moedas.')
    assert.equal(perguntar(paga, assunto), 'Silêncio para o sino · concluída. Bram já pagou 6 moedas.')
  }
})

test('contraprovas: antes da vitória e na entrega, as falas continuam as mesmas', () => {
  const alerta = 'Rui — “Essas pegadas na neve são recentes. Bram sabe mais sobre os lobos. Procure a lamparina azul.”'
  for (const e of [patio, ativa]) assert.equal(falar(e, 'rui')[0], alerta)
  assert.match(perguntar(ativa, 'missao'), /^Silêncio para o sino · ativa\. Afaste os dois lobos/)
  assert.equal(falar(seguir(pronta, ir('estalagem')), 'bram')[0], 'Bram — “Ouvi o sino se calar. Como foi a jornada?”')
})
