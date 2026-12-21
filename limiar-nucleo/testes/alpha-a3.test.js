'use strict'

// ALPHA.A3. No primeiro playtest, todos os 55 pedidos passaram pelo cartão, inclusive "O que carrego comigo?".
// A mesa só dispensa o cartão quando a etapa é de um tipo que só responde e a prévia do motor confirma que nada muda.
// Só dados sintéticos do cenário público, mock, sem sessão real nem inferência paga.
const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { a } = require('../avaliacao/cenarios')
const { cenariosR2: casos } = require('../avaliacao/r2')
const { resolver } = require('../nucleo/jogada')
const { traduzir } = require('../nucleo/etapas')
const { aplicarConjunto } = require('../nucleo/eventos')
const { abrir } = require('../servidor/alpha/disco')
const { configurar } = require('../servidor/alpha/orcamento')
const { servico } = require('../servidor/alpha/sessoes')
const { semEfeito } = require('../servidor/alpha/revisao')
const { temporario } = require('./temporario')

const nunca = () => assert.fail('Nenhum dado deveria ser rolado')
const etapa = (acao, alvo = null, extra = {}) => ({ acao, alvo, detalhe: null, ...extra })
const perguntar = (tema, alvo = null) => etapa('perguntar', alvo, { tema })
const r3 = (primeiro, segundo = null, excedente = false) => ({ primeiro, segundo, excedente })
const unico = (e, primeiro, texto = 'pedido') => ({ operacao: 'x', ordem: 1, texto, passos: [primeiro] })
const vista = (estado, extra = {}) => ({ estado, proposta: null, pergunta: null, ...extra })

const portao = casos[0].estado
const estalagem = casos[2].estado
const pendente = casos[37].estado
const combate = casos[41].estado
const voltou = aplicarConjunto(a, estalagem, [{ tipo: 'mover', local: 'patio' }])

// Os pedidos do playtest e os demais tipos que só respondem, com a linha de leitura montada pelo servidor.
const diretos = [
  ['O que carrego comigo?', perguntar('recursos'), 'responder à pergunta'],
  ['Quanto custa a cerveja?', perguntar('ofertas', 'venda-cerveja'), 'responder à pergunta'],
  ['Aceno para Bram', etapa('interagir'), 'interagir'],
  ['Hmm', etapa('esclarecer'), 'esclarecer'],
  ['Voo até a lua', etapa('naoSuportada'), 'ação indisponível'],
  ['Vou até Bram', etapa('mover', 'Bram'), 'ir até Bram']
]

test('semEfeito: consultas sem efeito respondem direto; a leitura nunca usa palavras do modelo', () => {
  assert.equal(estalagem.personagem.local, 'estalagem')
  for (const [texto, passo, leitura] of diretos) {
    assert.equal(semEfeito(a, vista(estalagem), unico(estalagem, passo, texto)),
      'Entendido como: ' + leitura + ' · nada mudou no jogo.', texto)
  }
  // A referência do modelo não aparece: só o nome que Lia conhece.
  const gordo = unico(estalagem, etapa('mover', 'o taverneiro gordo'), 'Vou até Bram')
  const inventado = semEfeito(a, vista(estalagem), gordo)
  assert.equal(inventado, 'Entendido como: ir até Bram · nada mudou no jogo.')
  // Com Bram ainda desconhecido, a proteção também não sai do lugar, sem nome que Lia não conhece.
  assert.equal(semEfeito(a, vista(casos[3].estado), unico(casos[3].estado, etapa('mover', 'Bram'), 'Vou até Bram')),
    'Entendido como: ir até alguém · nada mudou no jogo.')
  // "Vou até Bram" não sugere deslocamento.
  for (const [, , leitura] of diretos) assert.doesNotMatch(leitura, /^ir para/)
})

test('semEfeito: tipos mutáveis seguem com cartão, mesmo quando falham sem efeito', () => {
  const cartao = [
    ['mover', portao, etapa('mover', 'patio')],
    ['mover bloqueado', portao, etapa('mover', 'toca')],
    ['mover sem alvo', estalagem, etapa('mover', 'quarto')],
    ['usar sem o item', estalagem, etapa('usar', 'cerveja')],
    ['usar', estalagem, etapa('usar', 'tonico')],
    ['examinar', portao, etapa('examinar')],
    ['falar', estalagem, etapa('falar', 'bram')],
    ['atacar fora de combate', portao, etapa('atacar', 'nara')],
    ['persuadir', portao, etapa('persuadir', 'nara')],
    ['subornar', portao, etapa('subornar', 'nara')],
    ['comprar', estalagem, etapa('comprar', 'venda-cerveja', { quantidade: 1 })],
    ['descansar', estalagem, etapa('descansar')],
    ['aceitar missão', estalagem, etapa('aceitar', 'vigilia')],
    ['entregar missão', estalagem, etapa('entregar', 'vigilia')],
    ['fôlego', portao, etapa('folego')],
    // Proteção da A1 com Bram em outro lugar: o motor leva até ele, então é movimento.
    ['ir até Bram no pátio', voltou, etapa('mover', 'Bram'), 'Vou até Bram']
  ]
  for (const [nome, e, passo, texto] of cartao) {
    assert.equal(semEfeito(a, vista(e), unico(e, passo, texto)), null, nome)
  }
  // Pergunta de sim ou não da A2: o esclarecimento cria pendência e passa pelo cartão.
  assert.equal(semEfeito(a, vista(estalagem), unico(estalagem, etapa('esclarecer', 'patio'))), null)
  // Pergunta de preço que vira proposta de compra também.
  assert.equal(semEfeito(a, vista(estalagem), unico(estalagem, etapa('esclarecer', 'venda-cerveja'))), null)
})

test('semEfeito: duas etapas, excedente, botão, aceite, resposta da A2 e estado aberto seguem com cartão', () => {
  const inventario = perguntar('recursos')
  const plano = unico(estalagem, inventario)
  assert.ok(semEfeito(a, vista(estalagem), plano))
  const casosCartao = [
    ['duas etapas', vista(estalagem), { ...plano, passos: [inventario, traduzir(a, estalagem, etapa('interagir'))] }],
    ['continuação', vista(estalagem), { ...plano, ordem: 2 }],
    ['excedente', vista(estalagem), { ...plano, excedente: true }],
    ['botão', vista(estalagem), { ...plano, manual: true }],
    ['aceite', vista(estalagem), { ...plano, aceite: 'p' }],
    ['resposta da A2', vista(estalagem), { ...plano, resposta: 'p' }],
    ['proposta aberta', vista(estalagem, { proposta: { id: 'p', cobrancas: [], etapas: [], total: 1 } }), plano],
    ['pergunta aberta', vista(estalagem, { pergunta: { id: 'p', etapa: { tipo: 'descansar' } } }), plano],
    ['teste pendente', vista(pendente), unico(pendente, inventario)],
    ['combate', vista(combate), unico(combate, inventario)]
  ]
  for (const [nome, c, p] of casosCartao) assert.equal(semEfeito(a, c, p), null, nome)
})

// Fluxo do Alpha com mock.
async function alpha(t, roteiro, aoConsultar = () => {}) {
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
    aoConsultar(texto)
    return { output: roteiro[texto] ?? r3(etapa('esclarecer')) }
  })
  const pedido = (c, dados) => ({ operacao: randomUUID(), revisao: c.revisao, versao: c.versao, ...dados })
  const enviar = (c, rota, dados) => j.executar(c.id, rota, pedido(c, dados))
  const aprovar = c => enviar(c, 'aprovar', { proposta: c.pendente.id })
  const botao = async (c, acao) => aprovar(await enviar(c, 'acao', { acao }))
  const c = await j.criar({ operacao: randomUUID(), perfil: 'nucleo-05r3', autorizar: true, revisao: 0, versao: 0 })
  const save = c => JSON.parse(d.ler(c.id).save)
  return { c, j, d, enviar, aprovar, botao, textos, pedido, save }
}

async function naEstalagem(m) {
  let c = await m.botao(m.c, { tipo: 'subornar' })
  c = await m.aprovar(await m.enviar(c, 'acao', { acao: { tipo: 'confirmar', proposta: c.proposta.id } }))
  c = await m.botao(c, { tipo: 'mover', destino: 'patio' })
  return m.botao(c, { tipo: 'mover', destino: 'estalagem' })
}

const roteiro = Object.fromEntries(diretos.map(([texto, passo]) => [texto, r3(passo)]))
Object.assign(roteiro, {
  'Vou ao pátio': r3(etapa('mover', 'patio')),
  'Vou à toca': r3(etapa('mover', 'toca')),
  'Bebo a cerveja': r3(etapa('usar', 'cerveja')),
  'Falo com Bram': r3(etapa('falar', 'bram')),
  'Examino a sala': r3(etapa('examinar')),
  'Quero uma cerveja': r3(etapa('comprar', 'venda-cerveja', { quantidade: 1 })),
  'Olho e aceno': r3(perguntar('recursos'), etapa('interagir')),
  'Posso ir lá fora?': r3(etapa('esclarecer', 'patio'))
})

// O mock da Alpha permite três chamadas por sessão; cada caso usa uma sessão nova.
test('Alpha: perguntas do playtest respondem sem cartão, com uma chamada e o registro da confirmação', async t => {
  for (const [texto, passo, leitura] of diretos) {
    const m = await alpha(t, roteiro)
    const antes = await naEstalagem(m)
    const estado = m.save(antes).estado
    const c = await m.enviar(antes, 'texto', { texto })
    assert.equal(c.pendente, null, texto)
    assert.equal(c.orcamento.usadas, antes.orcamento.usadas + 1, texto)
    assert.deepEqual(m.textos, [texto])
    assert.equal(c.revisao, antes.revisao + 1, texto)
    assert.deepEqual([c.personagem, c.relogio, c.hospedagem], [antes.personagem, antes.relogio, antes.hospedagem])
    const ultima = c.chat.at(-1)
    assert.equal(ultima.entendidoAlpha, 'Entendido como: ' + leitura + ' · nada mudou no jogo.', texto)
    // Equivalência: o diário é o da confirmação, sem a linha de leitura, que fica só na tela Alpha.
    const registro = m.save(c).diario.at(-1)
    assert.equal(registro.acao.tipo, 'revisada')
    assert.deepEqual([registro.eventos, registro.rolagens], [[], []])
    const plano = { passos: [traduzir(a, estado, passo)], sozinha: true, seguinte: null }
    assert.deepEqual(registro.interacao, resolver(a, estado, nunca, plano, texto).interacao, texto)
    assert.ok(!JSON.stringify(registro).includes('Entendido como'))
    const { entendidoAlpha, revisaoAlpha, ...entrada } = ultima
    const confirmada = await cartaoConfirmado(t, texto)
    assert.deepEqual(entrada, confirmada, texto)
    assert.equal(m.d.ler(c.id).playtest.diretas, 1)
  }
})

// O mesmo pedido confirmado por cartão, como antes da A3. Uma gravação concorrente durante a espera devolve o
// cartão no mesmo estado (critério 3), e a confirmação dele dá a entrada de referência.
async function cartaoConfirmado(t, texto) {
  let m
  m = await alpha(t, roteiro, () => m.d.gravar(m.d.ler(m.c.id)))
  const c = await naEstalagem(m)
  const cartao = await m.enviar(c, 'texto', { texto })
  assert.ok(cartao.pendente, texto)
  const { revisaoAlpha, ...entrada } = (await m.aprovar(cartao)).chat.at(-1)
  return entrada
}

test('Alpha: ações, falhas de tipos mutáveis e duas etapas seguem com cartão', async t => {
  for (const texto of ['Bebo a cerveja', 'Falo com Bram', 'Examino a sala', 'Olho e aceno', 'Vou à toca']) {
    const m = await alpha(t, roteiro)
    const c = await naEstalagem(m)
    const cartao = await m.enviar(c, 'texto', { texto })
    assert.ok(cartao.pendente, texto)
    assert.equal(cartao.revisao, c.revisao, texto)
    assert.equal(cartao.chat.at(-1)?.entendidoAlpha, undefined, texto)
    assert.equal(m.d.ler(c.id).playtest.diretas, 0)
  }
  // Movimento válido: cartão, e só a confirmação muda o lugar.
  const m = await alpha(t, roteiro)
  const ida = await m.enviar(await naEstalagem(m), 'texto', { texto: 'Vou ao pátio' })
  assert.equal(ida.pendente.tipo, 'mover')
  assert.equal(ida.personagem.local, 'estalagem')
})

test('Alpha: com oferta ou pergunta de sim ou não abertas, a consulta passa pelo cartão', async t => {
  const m = await alpha(t, roteiro)
  const c = await naEstalagem(m)
  const oferta = await m.aprovar(await m.enviar(c, 'texto', { texto: 'Quero uma cerveja' }))
  assert.ok(oferta.proposta)
  const comOferta = await m.enviar(oferta, 'texto', { texto: 'O que carrego comigo?' })
  assert.equal(comOferta.pendente.encerraOferta, true)
  const n = await alpha(t, roteiro)
  const pergunta = await n.aprovar(await n.enviar(await naEstalagem(n), 'texto', { texto: 'Posso ir lá fora?' }))
  assert.equal(pergunta.chat.at(-1).texto, 'Você quer ir para Pátio da fortaleza?')
  const comPergunta = await n.enviar(pergunta, 'texto', { texto: 'Quanto custa a cerveja?' })
  assert.equal(comPergunta.pendente.tipo, 'informar')
})

test('Alpha: a pergunta da A2 aceita e os botões manuais passam pelo cartão', async t => {
  const m = await alpha(t, roteiro)
  let c = await naEstalagem(m)
  const pergunta = await m.aprovar(await m.enviar(c, 'texto', { texto: 'Posso ir lá fora?' }))
  const sim = await m.enviar(pergunta, 'texto', { texto: 'Sim' })
  assert.equal(sim.pendente.tipo, 'mover')
  assert.equal(sim.pendente.texto, 'Sim')
  c = await m.enviar(sim, 'cancelar', { proposta: sim.pendente.id })
  const botao = await m.enviar(c, 'acao', { acao: { tipo: 'examinar' } })
  assert.equal(botao.pendente.tipo, 'examinar')
})

test('Alpha: repetir o pedido direto não duplica registro nem chama o intérprete de novo', async t => {
  const m = await alpha(t, roteiro)
  const c = m.c
  const pedido = m.pedido(c, { texto: 'O que carrego comigo?' })
  const primeiro = await m.j.executar(c.id, 'texto', pedido)
  const repetido = await m.j.executar(c.id, 'texto', pedido)
  assert.deepEqual(repetido, primeiro)
  assert.equal(m.textos.length, 1)
  assert.equal(m.save(c).diario.length, primeiro.revisao)
  assert.equal(primeiro.revisao, c.revisao + 1)
})

test('Alpha: se a sessão mudou durante a espera, volta ao cartão sem nova inferência nem nova reserva', async t => {
  let m
  const mexer = () => {
    // Outra aba ou outro processo grava a mesma sessão enquanto o intérprete responde.
    const s = m.d.ler(m.c.id)
    m.d.gravar(s)
  }
  m = await alpha(t, roteiro, mexer)
  const c = await m.enviar(m.c, 'texto', { texto: 'O que carrego comigo?' })
  assert.ok(c.pendente)
  assert.equal(c.pendente.tipo, 'informar')
  assert.equal(c.revisao, m.c.revisao)
  assert.equal(c.orcamento.usadas, 1)
  assert.equal(m.textos.length, 1)
  assert.equal(m.d.ler(c.id).playtest.diretas, 0)
  // O cartão de volta continua confirmável, e a confirmação grava o mesmo registro.
  const confirmado = await m.aprovar(c)
  assert.equal(confirmado.revisao, m.c.revisao + 1)
  assert.equal(confirmado.chat.at(-1).entendidoAlpha, undefined)
  assert.equal(confirmado.orcamento.usadas, 1)
})

test('Alpha: Desfazer oculta a resposta direta junto com a ação anterior, como hoje', async t => {
  const m = await alpha(t, roteiro)
  let c = await m.botao(m.c, { tipo: 'examinar' })
  const examinado = c
  c = await m.enviar(c, 'texto', { texto: 'O que carrego comigo?' })
  assert.equal(c.pendente, null)
  assert.equal(c.chat.length, examinado.chat.length + 1)
  const desfeito = await m.enviar(c, 'desfazer', {})
  assert.equal(desfeito.chat.length, examinado.chat.length - 1)
  assert.ok(desfeito.chat.every(x => !x.entendidoAlpha))
})

test('Alpha: parar com a revisão vista antes de uma resposta direta encerra; antes de uma ação, não', async t => {
  const m = await alpha(t, roteiro)
  const visto = m.c
  const direta = await m.enviar(visto, 'texto', { texto: 'O que carrego comigo?' })
  assert.equal(direta.pendente, null)
  // O cliente pediu a parada durante a espera, com a revisão anterior à resposta direta.
  const parada = await m.j.executar(visto.id, 'parar', m.pedido(visto, {}))
  assert.equal(parada.parada, true)
  assert.equal(parada.resumo.diretas, 1)

  // Contraprova: uma ação confirmada depois da revisão vista continua exigindo a revisão atual.
  const n = await alpha(t, roteiro)
  const antes = n.c
  await n.botao(antes, { tipo: 'examinar' })
  await assert.rejects(n.j.executar(antes.id, 'parar', n.pedido(antes, {})), { status: 409 })
})
