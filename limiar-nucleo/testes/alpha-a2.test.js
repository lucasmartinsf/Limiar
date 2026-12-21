'use strict'

// ALPHA.A2. Primeiro playtest (diário 44 a 46): "Vou até o meu quarto para descansar" → esclarecimento; "Sim" →
// esclarecimento; "Descansar" → sucesso. Só dados sintéticos do cenário público, sem sessão real nem inferência.
const test = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { randomUUID } = require('node:crypto')
const { a } = require('../avaliacao/cenarios')
const { cenariosR2: casos } = require('../avaliacao/r2')
const { resolver, responder } = require('../nucleo/jogada')
const { aplicarConjunto } = require('../nucleo/eventos')
const { criarServidor } = require('../servidor/http')
const { abrir } = require('../servidor/alpha/disco')
const { configurar } = require('../servidor/alpha/orcamento')
const { servico } = require('../servidor/alpha/sessoes')
const { temporario, criar } = require('./temporario')

const nunca = () => assert.fail('Nenhum dado deveria ser rolado')
const etapa = (acao, alvo = null, detalhe = null) => ({ acao, alvo, detalhe })
const r3 = (primeiro, segundo = null) => ({ primeiro, segundo, excedente: false })
const quarto = r3(etapa('mover', 'quarto'), etapa('descansar'))
const frase = 'Vou até o meu quarto para descansar'

// Cena 3 é a estalagem com Bram presente e sem diária. Com a diária paga, descansar é possível.
const semDiaria = casos[2].estado
const comDiaria = aplicarConjunto(a, semDiaria, [{ tipo: 'direito', id: 'hospedagem', valor: true }])

function dizer(e, texto, proposta) {
  const { eventos, interacao } = resolver(a, e, nunca, proposta, texto)
  return { ...interacao, eventos }
}

test('quarto → pergunta visível que cita a etapa → "Sim" descansa', () => {
  assert.equal(comDiaria.personagem.local, 'estalagem')
  const r = dizer(comDiaria, frase, quarto)
  assert.deepEqual(r.eventos, [])
  assert.equal(r.resultado, 'esclarecimento')
  assert.match(r.texto, /\nNão executado: descansar\.\nQuer descansar\?$/)
  assert.deepEqual(r.pergunta, { etapa: { tipo: 'descansar' } })
  const sim = responder(a, comDiaria, nunca, r.pergunta, 'Sim')
  assert.equal(sim.interacao.pedido, 'Sim')
  assert.equal(sim.interacao.resultado, 'sucesso')
  assert.deepEqual(sim.interacao.etapas.map(x => x.tipo), ['descansar'])
  assert.ok(sim.eventos.some(x => x.tipo === 'direito' && x.id === 'hospedagem' && x.valor === false))
  assert.equal(sim.interacao.pergunta, undefined)
})

test('perguntas de sim ou não com um único alvo deixam a etapa citada pendente', () => {
  const patio = dizer(comDiaria, 'Posso ir lá fora?', r3(etapa('esclarecer', 'patio')))
  assert.equal(patio.texto, 'Você quer ir para Pátio da fortaleza?')
  assert.deepEqual(patio.pergunta, { etapa: { tipo: 'mover', destino: 'patio' } })
  const condicao = dizer(comDiaria, 'Saio se não chover', r3(etapa('mover', 'patio', 'se não chover')))
  assert.match(condicao.texto, /^Ir para Pátio da fortaleza: .* Quer fazer assim mesmo\?$/)
  assert.deepEqual(condicao.pergunta, { etapa: { tipo: 'mover', destino: 'patio' } })
})

test('sem pergunta de sim ou não, com várias opções ou com etapa impossível não há pendência', () => {
  // Contraprova do critério 5: sem diária, a mesma frase não pergunta nada.
  const sem = dizer(semDiaria, frase, quarto)
  assert.match(sem.texto, /Não executado: descansar\.$/)
  assert.equal(sem.pergunta, undefined)
  const descansar = dizer(semDiaria, 'Descansar', r3(etapa('descansar')))
  assert.equal(descansar.texto, 'Você precisa de uma diária e da presença de Bram na estalagem.')
  assert.equal(descansar.pergunta, undefined)
  for (const [texto, proposta] of [
    ['Sim', r3(etapa('esclarecer'))],
    ['Sim', r3(etapa('interagir'))],
    ['Vou lá e depois aqui', r3(etapa('esclarecer', 'patio'), etapa('descansar'))],
    ['Vou e descanso e saio', { ...quarto, excedente: true }],
    ['Saio se não chover e descanso', r3(etapa('mover', 'patio', 'se não chover'), etapa('descansar'))]
  ]) {
    const r = dizer(comDiaria, texto, proposta)
    assert.equal(r.resultado === 'esclarecimento' || r.resultado === 'interacao', true, texto)
    assert.equal(r.pergunta, undefined, texto)
    assert.deepEqual(r.eventos, [], texto)
  }
})

test('pergunta sobre compra devolve a proposta comercial, que pede o próprio aceite', () => {
  const r = dizer(comDiaria, 'Cerveja?', r3(etapa('esclarecer', 'venda-cerveja')))
  assert.equal(r.texto, 'Você quer Cerveja por 1 moeda? Nada foi cobrado.')
  assert.equal(r.pergunta.etapa.tipo, 'comprar')
  const sim = responder(a, comDiaria, nunca, r.pergunta, 'Sim')
  assert.deepEqual(sim.eventos, [])
  assert.equal(sim.interacao.resultado, 'confirmacao')
  assert.ok(sim.interacao.proposta)
  assert.equal(sim.interacao.pergunta, undefined)
})

// Fluxo HTTP do núcleo: o aceite literal é decidido pelo servidor, antes do intérprete.
async function mesa(t) {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const chamadas = []
  const interpretar = async (_, texto) => {
    chamadas.push(texto)
    const ida = { tipo: 'mover', destino: null, referencia: 'quarto' }
    if (texto === frase) return { passos: [ida, { tipo: 'descansar' }] }
    return { passos: [{ tipo: 'esclarecer', opcoes: [] }] }
  }
  const servidor = criarServidor(s, interpretar)
  servidor.listen(0, '127.0.0.1')
  await once(servidor, 'listening')
  t.after(() => new Promise(resolve => servidor.close(resolve)))
  const base = 'http://127.0.0.1:' + servidor.address().port + '/campanhas/'
  let c = await criar(s)
  c = await s.confirmar(c.id, { operacao: 'chegada', revisao: c.revisao, acao: { tipo: 'preparo' } }, () => [
    { tipo: 'mover', local: 'patio' }, { tipo: 'mover', local: 'estalagem' },
    { tipo: 'direito', id: 'hospedagem', valor: true }])
  const dizerHttp = async texto => {
    const r = await fetch(base + c.id + '/texto', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ operacao: randomUUID(), revisao: c.revisao, texto })
    })
    assert.equal(r.status, 200)
    c = await r.json()
    return c
  }
  const postar = async (rota, dados) => {
    const r = await fetch(base + c.id + rota, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ operacao: randomUUID(), revisao: c.revisao, ...dados })
    })
    assert.equal(r.status, 200)
    c = await r.json()
    return c
  }
  return { dizer: dizerHttp, postar, chamadas }
}

test('HTTP: quarto → "Sim" descansa sem consultar o intérprete', async t => {
  const m = await mesa(t)
  const pergunta = await m.dizer(frase)
  assert.match(pergunta.chat.at(-1).texto, /Quer descansar\?$/)
  assert.equal(pergunta.hospedagem, true)
  const sim = await m.dizer('Sim')
  assert.deepEqual(m.chamadas, [frase])
  assert.equal(sim.chat.at(-1).pedido, 'Sim')
  assert.equal(sim.chat.at(-1).resultado, 'sucesso')
  assert.equal(sim.hospedagem, false)
  // Respondida, a pergunta acabou: outro "Sim" não descansa de novo e vai ao intérprete.
  const outro = await m.dizer('Sim')
  assert.deepEqual(m.chamadas, [frase, 'Sim'])
  assert.equal(outro.chat.at(-1).resultado, 'esclarecimento')
})

test('HTTP: "Não", frase qualquer, outra ação ou Desfazer expiram a pergunta', async t => {
  for (const antes of ['Não', 'Vou pensar', 'outra ação', 'desfazer']) {
    const m = await mesa(t)
    assert.match((await m.dizer(frase)).chat.at(-1).texto, /Quer descansar\?$/)
    // Desfazer volta antes da preparação da cena; o que importa é que "Sim" não muda nada.
    const c = antes === 'outra ação' ? await m.postar('/acao', { acao: { tipo: 'examinar' } })
      : antes === 'desfazer' ? await m.postar('/desfazer', {}) : await m.dizer(antes)
    const sim = await m.dizer('Sim')
    assert.deepEqual([sim.hospedagem, sim.relogio, sim.personagem], [c.hospedagem, c.relogio, c.personagem], antes)
    assert.notEqual(sim.chat.at(-1).resultado, 'sucesso', antes)
    assert.equal(m.chamadas.at(-1), 'Sim', antes)
  }
})

// Fluxo do Alpha com mock: a etapa respondida passa pela revisão como qualquer ação.
async function alpha(t) {
  const pasta = await temporario()
  const d = abrir(pasta.diretorio)
  t.after(async () => {
    d.fechar()
    await pasta.remover()
  })
  const textos = []
  const j = servico(d, configurar('mock'), req => {
    const { texto } = JSON.parse(req.prompt)
    textos.push(texto)
    return { output: texto === frase ? quarto : r3(etapa('esclarecer')) }
  })
  const pedido = (c, dados) => ({ operacao: randomUUID(), revisao: c.revisao, versao: c.versao, ...dados })
  const enviar = (c, rota, dados) => j.executar(c.id, rota, pedido(c, dados))
  const aprovar = c => enviar(c, 'aprovar', { proposta: c.pendente.id })
  const botao = async (c, acao) => aprovar(await enviar(c, 'acao', { acao }))
  let c = await j.criar({ operacao: randomUUID(), perfil: 'nucleo-05r3', autorizar: true, revisao: 0, versao: 0 })
  c = await botao(c, { tipo: 'subornar' })
  c = await enviar(c, 'acao', { acao: { tipo: 'confirmar', proposta: c.proposta.id } })
  c = await aprovar(c)
  c = await botao(c, { tipo: 'mover', destino: 'patio' })
  c = await botao(c, { tipo: 'mover', destino: 'estalagem' })
  c = await botao(c, { tipo: 'comprar', oferta: 'diaria', quantidade: 1 })
  c = await aprovar(await enviar(c, 'acao', { acao: { tipo: 'confirmar', proposta: c.proposta.id } }))
  assert.equal(c.hospedagem, true)
  return { c, enviar, aprovar, textos, d }
}

test('Alpha: quarto → pergunta → "Sim" vira cartão de descanso, sem inferência, e descansa', async t => {
  const { c, enviar, aprovar, textos } = await alpha(t)
  const pedidoQuarto = await enviar(c, 'texto', { texto: frase })
  assert.equal(pedidoQuarto.pendente.tipo, 'mover')
  const pergunta = await aprovar(pedidoQuarto)
  assert.match(pergunta.chat.at(-1).texto, /Não executado: descansar\.\nQuer descansar\?$/)
  assert.equal(pergunta.pendente, null)
  const usadas = pergunta.orcamento.usadas
  const cartao = await enviar(pergunta, 'texto', { texto: 'Sim' })
  assert.equal(cartao.orcamento.usadas, usadas)
  assert.deepEqual(textos, [frase])
  assert.equal(cartao.pendente.tipo, 'descansar')
  assert.equal(cartao.pendente.texto, 'Sim')
  assert.equal(cartao.hospedagem, true)
  const descansou = await aprovar(cartao)
  assert.equal(descansou.hospedagem, false)
  assert.notDeepEqual(descansou.relogio, pergunta.relogio)
  assert.equal(descansou.chat.at(-1).pedido, 'Sim')
})

test('Alpha: "Sim" depois de outra ação não executa nada', async t => {
  const { c, enviar, aprovar, textos } = await alpha(t)
  const pergunta = await aprovar(await enviar(c, 'texto', { texto: frase }))
  assert.match(pergunta.chat.at(-1).texto, /Quer descansar\?$/)
  const outra = await aprovar(await enviar(pergunta, 'acao', { acao: { tipo: 'examinar' } }))
  const sim = await enviar(outra, 'texto', { texto: 'Sim' })
  assert.deepEqual(textos, [frase, 'Sim'])
  // ALPHA.A3: o esclarecimento sem efeito responde sem cartão.
  assert.equal(sim.pendente, null)
  assert.equal(sim.chat.at(-1).pedido, 'Sim')
  const depois = sim
  assert.equal(depois.hospedagem, true)
  assert.deepEqual(depois.relogio, outra.relogio)
})
