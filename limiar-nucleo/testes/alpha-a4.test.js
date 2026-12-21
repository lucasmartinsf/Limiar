'use strict'

// ALPHA.A4. No primeiro playtest (turnos 41 a 49), Lia comprou cerveja de Bram e não conseguiu bebê-la: o motor só
// aceitava itens com `uso` e respondia "Não pode usar esse item.". Item sem `slot` e sem `uso` passa a ser consumível
// narrativo: usar gasta 1, sem outro efeito. O conteúdo da aventura não muda, para não romper campanhas existentes.
// Só dados sintéticos do cenário público, mock, sem sessão real nem inferência paga.
const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const a = require('../dados/aventuras/fortaleza-fatia.json')
const ficha = require('../dados/personagens/lia.json')
const estado = require('../nucleo/estado')
const eventos = require('../nucleo/eventos')
const acoes = require('../nucleo/acoes')
const { projetar } = require('../servidor/http')
const { cenariosR2: casos } = require('../avaliacao/r2')
const { abrir } = require('../servidor/alpha/disco')
const { configurar } = require('../servidor/alpha/orcamento')
const { servico } = require('../servidor/alpha/sessoes')
const { temporario, criar } = require('./temporario')

const nunca = () => assert.fail('Nenhum dado deveria ser rolado')
const usar = item => acoes.resolver(a, e0, nunca, { tipo: 'usar', item })
const resolver = (e, item) => acoes.resolver(a, e, nunca, { tipo: 'usar', item })
const quantos = (e, id) => e.personagem.inventario.find(i => i.id === id)?.quantidade ?? 0
const aplicar = (e, r) => eventos.aplicarConjunto(a, e, r.eventos)

const e0 = estado.criar(a, ficha)
const comCerveja = eventos.aplicar(a, e0, { tipo: 'inventario', item: 'cerveja', delta: 2 })
const ferida = eventos.aplicar(a, comCerveja, { tipo: 'pv', delta: -5 })

test('cerveja é consumível narrativo: gasta 1 com PV completos ou não, sem outro efeito', () => {
  assert.equal(comCerveja.personagem.pv.atuais, comCerveja.personagem.pv.maximo)
  for (const e of [comCerveja, ferida]) {
    const r = resolver(e, 'cerveja')
    assert.deepEqual(r.eventos, [{ tipo: 'inventario', item: 'cerveja', delta: -1 }])
    assert.deepEqual(r.interacao, { pedido: 'Usar Cerveja', texto: 'Item consumido: Cerveja.', resultado: 'sucesso' })
    const depois = aplicar(e, r)
    assert.equal(quantos(depois, 'cerveja'), 1)
    assert.deepEqual(depois.personagem.pv, e.personagem.pv)
    assert.equal(quantos(depois, 'tonico'), quantos(e, 'tonico'))
  }
  const ultima = aplicar(aplicar(comCerveja, resolver(comCerveja, 'cerveja')), resolver(comCerveja, 'cerveja'))
  assert.equal(ultima.personagem.inventario.some(i => i.id === 'cerveja'), false)
})

test('sem a cerveja, a recusa nomeia o item, não cita tônico nem Rui e não gasta nada', () => {
  const r = usar('cerveja')
  assert.deepEqual(r.eventos, [])
  assert.equal(r.interacao.resultado, 'falha')
  assert.equal(r.interacao.texto, 'Você não tem Cerveja.')
  assert.doesNotMatch(r.interacao.texto, /tônico|Rui/i)
})

test('contraprovas: tônico, item com slot e item inexistente seguem a regra anterior', () => {
  // Caso F072 da avaliação: o texto da falta de tônico é literal.
  const gastar = { tipo: 'inventario', item: 'tonico', delta: -quantos(ferida, 'tonico') }
  const semTonico = eventos.aplicar(a, ferida, gastar)
  assert.deepEqual([resolver(semTonico, 'tonico').eventos, resolver(semTonico, 'tonico').interacao.texto],
    [[], 'Sem tônico. Procure Rui no pátio.'])
  // Com PV completos o tônico não é gasto; ferida, cura até o máximo e gasta 1.
  assert.deepEqual([resolver(comCerveja, 'tonico').eventos, resolver(comCerveja, 'tonico').interacao.texto],
    [[], 'Você já está com os PV completos.'])
  const cura = resolver(ferida, 'tonico')
  assert.deepEqual(cura.eventos, [{ tipo: 'inventario', item: 'tonico', delta: -1 }, { tipo: 'pv', delta: 4 }])
  for (const item of ['espada', 'cota', 'escudo', 'inexistente', null]) {
    const r = resolver(ferida, item)
    assert.deepEqual([r.eventos, r.interacao.texto], [[], 'Não pode usar esse item.'], String(item))
  }
})

test('botão Usar: consumível narrativo com qualquer PV, fora de combate; tônico só com PV incompletos', () => {
  const linhas = e => Object.fromEntries(projetar(a, { estado: e, chat: [] }).personagem.inventario
    .map(i => [i.id, i.usar]))
  assert.deepEqual(linhas(comCerveja), { tonico: false, espada: false, cota: false, escudo: false, cerveja: true })
  assert.deepEqual(linhas(ferida), { tonico: true, espada: false, cota: false, escudo: false, cerveja: true })
  const pendente = eventos.aplicar(a, ferida, { tipo: 'pendencia', valor: { tipo: 'persuasao' } })
  const luta = eventos.aplicar(a, casos[41].estado, { tipo: 'inventario', item: 'cerveja', delta: 1 })
  assert.ok(luta.combate)
  for (const e of [pendente, luta]) assert.equal(Object.values(linhas(e)).some(Boolean), false)
})

// O hash da aventura entra no arquivo da campanha; outro valor recusaria a reabertura com 409.
test('a aventura não mudou: campanha criada agora reabre em outro serviço e bebe a cerveja', async t => {
  const pasta = await temporario(t)
  const { id } = await criar(pasta.abrir())
  assert.equal(JSON.parse(await pasta.ler(id)).hashAventura,
    '85634b8ff5e426293bd2f82ee0a7073fad16970d5069c49e0dd7355b7657516d')
  const s = pasta.abrir()
  const aberta = await s.carregar(id)
  assert.equal(aberta.revisao, 1)
  const preparo = { operacao: 'preparo', revisao: 1, acao: { tipo: 'preparo' } }
  const pronta = await s.confirmar(id, preparo, () => [{ tipo: 'inventario', item: 'cerveja', delta: 1 }])
  const pedido = { operacao: 'beber', revisao: pronta.revisao, acao: { tipo: 'usar', item: 'cerveja' } }
  const bebeu = await s.confirmar(id, pedido, e => resolver(e, 'cerveja').eventos)
  assert.equal(quantos(bebeu.estado, 'cerveja'), 0)
})

// Fluxo do Alpha com mock: comprar e beber a cerveja passa pelo cartão, gasta 1 e Desfazer devolve.
async function alpha(t) {
  const pasta = await temporario()
  const d = abrir(pasta.diretorio)
  t.after(async () => {
    d.fechar()
    await pasta.remover()
  })
  const textos = []
  const etapa = (acao, alvo = null) => ({ acao, alvo, detalhe: null })
  const j = servico(d, configurar('mock'), req => {
    const { texto } = JSON.parse(req.prompt)
    textos.push(texto)
    const primeiro = /cerveja/i.test(texto) ? etapa('usar', 'cerveja') : etapa('esclarecer')
    return { output: { primeiro, segundo: null, excedente: false } }
  })
  const pedido = (c, dados) => ({ operacao: randomUUID(), revisao: c.revisao, versao: c.versao, ...dados })
  const enviar = (c, rota, dados) => j.executar(c.id, rota, pedido(c, dados))
  const aprovar = c => enviar(c, 'aprovar', { proposta: c.pendente.id })
  const botao = async (c, acao) => aprovar(await enviar(c, 'acao', { acao }))
  let c = await j.criar({ operacao: randomUUID(), perfil: 'nucleo-05r3', autorizar: true, revisao: 0, versao: 0 })
  c = await botao(c, { tipo: 'subornar' })
  c = await aprovar(await enviar(c, 'acao', { acao: { tipo: 'confirmar', proposta: c.proposta.id } }))
  c = await botao(c, { tipo: 'mover', destino: 'patio' })
  c = await botao(c, { tipo: 'mover', destino: 'estalagem' })
  c = await botao(c, { tipo: 'comprar', oferta: 'venda-cerveja', quantidade: 1 })
  c = await aprovar(await enviar(c, 'acao', { acao: { tipo: 'confirmar', proposta: c.proposta.id } }))
  return { c, enviar, aprovar, textos }
}

const cerveja = c => c.personagem.inventario.find(i => i.id === 'cerveja')

test('Alpha: "Bebo a cerveja" passa pelo cartão, gasta 1, registra no diário e Desfazer devolve', async t => {
  const { c, enviar, aprovar, textos } = await alpha(t)
  assert.equal(cerveja(c).quantidade, 1)
  assert.equal(cerveja(c).usar, true)
  assert.equal(c.personagem.pv.atuais, c.personagem.pv.maximo)
  const cartao = await enviar(c, 'texto', { texto: 'Bebo a cerveja' })
  assert.deepEqual(textos, ['Bebo a cerveja'])
  assert.equal(cartao.pendente.tipo, 'usar')
  assert.equal(cartao.pendente.alvo, 'Cerveja')
  // O cartão não promete PV para um item que não cura.
  assert.equal(cartao.pendente.efeito, 'Consumir 1 unidade do item, sem outro efeito no jogo.')
  assert.equal(cerveja(cartao).quantidade, 1)
  const bebeu = await aprovar(cartao)
  assert.equal(cerveja(bebeu), undefined)
  assert.deepEqual(bebeu.personagem.pv, c.personagem.pv)
  assert.equal(bebeu.personagem.moedas, c.personagem.moedas)
  const ultimo = bebeu.chat.at(-1)
  assert.deepEqual([ultimo.pedido, ultimo.resultado], ['Bebo a cerveja', 'sucesso'])
  assert.match(ultimo.texto, /Item consumido: Cerveja\./)
  const volta = await enviar(bebeu, 'desfazer', {})
  assert.equal(cerveja(volta).quantidade, 1)
  assert.deepEqual(volta.personagem, c.personagem)
})

test('Alpha: o cartão do tônico mantém o efeito de cura; o botão Usar da cerveja também passa pelo cartão', async t => {
  const { c, enviar, aprovar } = await alpha(t)
  const tonico = await enviar(c, 'acao', { acao: { tipo: 'usar', item: 'tonico' } })
  assert.equal(tonico.pendente.efeito, 'Consumir um item para tentar recuperar PV.')
  const cancelado = await enviar(tonico, 'cancelar', { proposta: tonico.pendente.id })
  const botao = await enviar(cancelado, 'acao', { acao: { tipo: 'usar', item: 'cerveja' } })
  assert.equal(botao.pendente.efeito, 'Consumir 1 unidade do item, sem outro efeito no jogo.')
  const bebeu = await aprovar(botao)
  assert.equal(cerveja(bebeu), undefined)
  assert.deepEqual(bebeu.chat.at(-1).texto, 'Item consumido: Cerveja.')
})
