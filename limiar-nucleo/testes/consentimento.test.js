'use strict'

// NÚCLEO.05.R3.A pelo servidor HTTP real: o intérprete só propõe; quem cobra é um aceite ligado à proposta exibida.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { once } = require('node:events')
const { criarServidor } = require('../servidor/http')
const { criarInterprete } = require('../servidor/interprete')
const disco = require('../servidor/arquivos')
const { temporario, escritaParcial } = require('./temporario')

const sem = { referencia: null }
const ir = (destino, referencia = null) => ({ tipo: 'mover', destino, referencia })
const comprar = (oferta, quantidade, total) => ({ tipo: 'comprar', oferta, quantidade, total, ...sem })
const cerveja = total => comprar('venda-cerveja', 1, total)
const diaria = total => comprar('diaria', 1, total)
const confirmar = { tipo: 'confirmar' }
const subornar = { tipo: 'subornar' }

const ate = { portao: [], patio: [subornar, { tipo: 'mover', destino: 'patio' }] }
ate.estalagem = [...ate.patio, { tipo: 'mover', destino: 'estalagem' }]

// O roteiro faz o papel do intérprete: cada frase devolve passos fixos do contrato R2, já validados pelo schema.
// Frase fora do roteiro derruba a requisição, então um aceite que chamasse o modelo falharia.
async function jogo(t, { local = 'portao', roteiro = {}, pasta, id, io } = {}) {
  pasta ??= await temporario(t)
  let chamadas = 0
  const interpretar = criarInterprete({
    observar() {}, mock: req => {
      chamadas++
      return { output: { passos: roteiro[JSON.parse(req.prompt).texto], excedente: false } }
    }
  })
  const servidor = criarServidor(pasta.abrir(io && { io }), interpretar)
  servidor.listen(0, '127.0.0.1')
  await once(servidor, 'listening')
  t.after(() => new Promise(resolve => servidor.close(resolve)))
  const base = 'http://127.0.0.1:' + servidor.address().port + '/campanhas'
  let c
  let n = 0
  async function enviar(rota, corpo) {
    const r = await fetch(base + (c ? '/' + c.id + rota : rota), corpo && {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo)
    })
    return { status: r.status, dados: await r.json() }
  }
  // Um pedido novo na revisão exibida, como faz uma aba que acabou de carregar a campanha.
  const pedir = extra => ({ operacao: 'op' + c.revisao + '-' + ++n, revisao: c.revisao, ...extra })
  async function mandar(rota, extra) {
    const pedido = pedir(extra)
    const r = await enviar(rota, pedido)
    assert.equal(r.status, 200, JSON.stringify([extra, r.dados]))
    c = r.dados
    return pedido
  }
  const j = {
    pasta, enviar, pedir,
    get c() { return c }, get ultima() { return c.chat.at(-1) }, get chamadas() { return chamadas },
    dizer: texto => mandar('/texto', { texto }), botao: acao => mandar('/acao', { acao }),
    desfazer: () => mandar('/desfazer', {}), aceitar: () => mandar('/acao', aceite(c.proposta.id)),
    async recarregar() {
      c = (await enviar('')).dados
    }
  }
  if (id) {
    const r = await enviar('/' + id)
    assert.equal(r.status, 200)
    c = r.dados
  } else {
    c = (await enviar('', { operacao: 'nova', revisao: 0 })).dados
    for (const acao of ate[local]) await j.botao(acao)
  }
  return j
}

const aceite = proposta => ({ acao: { tipo: 'confirmar', proposta } })
const posses = ({ personagem: p, hospedagem }) => ({ moedas: p.moedas, hospedagem, local: p.local,
  itens: Object.fromEntries(p.inventario.map(i => [i.id, i.quantidade])) })

test('F029 confirmação e compra na mesma resposta não cobram; o aceite da proposta cobra uma vez', async t => {
  const j = await jogo(t, { local: 'estalagem', roteiro: {
    'Uma cerveja, por favor?': [cerveja(null)], 'Confirmo a cerveja e pago uma moeda.': [confirmar, cerveja(1)]
  } })
  await j.dizer('Uma cerveja, por favor?')
  const antes = posses(j.c)
  assert.equal(antes.moedas, 6)
  await j.dizer('Confirmo a cerveja e pago uma moeda.')
  assert.deepEqual(posses(j.c), antes)
  assert.equal(j.ultima.resultado, 'confirmacao')
  assert.deepEqual([j.c.proposta.etapas, j.c.proposta.total], [['Cerveja × 1 por 1 moeda'], 1])
  const { id } = j.c.proposta
  await j.aceitar()
  assert.deepEqual([j.c.personagem.moedas, posses(j.c).itens.cerveja], [5, 1])
  assert.equal(j.c.proposta, undefined)
  const segundo = await j.enviar('/acao', j.pedir(aceite(id)))
  assert.deepEqual(segundo, { status: 409, dados: { erro: 'proposta_vencida' } })
  await j.recarregar()
  assert.equal(j.c.personagem.moedas, 5)
})

test('nenhuma resposta do intérprete cobra: suborno, preço exato, compra dupla, sequência e confirmação', async t => {
  const roteiros = {
    portao: [[subornar], [subornar, ir('patio')], [subornar, subornar], [confirmar, subornar], [confirmar]],
    patio: [[comprar('venda-tonico', 2, 4)], [comprar('venda-tonico', 1, 2), ir('estalagem')]],
    estalagem: [[cerveja(1)], [diaria(3), cerveja(1)], [diaria(3), { tipo: 'descansar' }], [confirmar],
      [confirmar, confirmar], [cerveja(1), confirmar], [confirmar, diaria(3)], [confirmar, cerveja(null)]]
  }
  for (const [local, respostas] of Object.entries(roteiros)) {
    const roteiro = Object.fromEntries(respostas.map((passos, i) => ['frase ' + i, passos]))
    const j = await jogo(t, { local, roteiro })
    const antes = posses(j.c)
    // Duas voltas: a segunda chega com a proposta da resposta anterior ainda em aberto.
    for (const frase of [...Object.keys(roteiro), ...Object.keys(roteiro)]) {
      await j.dizer(frase)
      assert.deepEqual(posses(j.c), antes, local + ' ' + JSON.stringify(roteiro[frase]))
    }
    const { diario } = JSON.parse(await j.pasta.ler(j.c.id))
    assert.ok(diario.filter(r => r.proposta).every(r => !r.eventos.length))
  }
})

test('a proposta mostra cada etapa; um aceite executa só o exibido, em uma operação que Desfazer reverte', async t => {
  const casos = [
    ['portao', [subornar, ir('patio')], ['Oferecer 2 moedas a Nara pela passagem', 'Ir para Pátio da fortaleza'], 2,
      { moedas: 6, local: 'patio' }, 'mover'],
    ['estalagem', [diaria(null), { tipo: 'descansar' }], ['Diária × 1 por 3 moedas', 'Descansar'], 3,
      { moedas: 3, hospedagem: false }, 'descansar'],
    ['estalagem', [diaria(3), cerveja(1)], ['Diária × 1 por 3 moedas', 'Cerveja × 1 por 1 moeda'], 4,
      { moedas: 2, hospedagem: true }, null],
    ['estalagem', [cerveja(1), { tipo: 'falar', npc: 'bram', ...sem }], ['Cerveja × 1 por 1 moeda', 'Falar com Bram'],
      1, { moedas: 5 }, 'falar']
  ]
  for (const [local, passos, etapas, total, esperado, posterior] of casos) {
    const j = await jogo(t, { local, roteiro: { pedido: passos } })
    const antes = posses(j.c)
    const missoes = j.c.missoes.length
    await j.dizer('pedido')
    assert.deepEqual([j.c.proposta.etapas, j.c.proposta.total], [etapas, total])
    assert.match(j.ultima.texto, /Confirma\? Nada foi cobrado\.$/)
    assert.deepEqual([posses(j.c), j.c.missoes.length], [antes, missoes])
    const { revisao } = j.c
    await j.aceitar()
    assert.equal(j.c.revisao, revisao + 1)
    const depois = posses(j.c)
    for (const [k, v] of Object.entries(esperado)) assert.equal(depois[k], v, k)
    assert.deepEqual(j.ultima.etapas.map(e => e.tipo), ['confirmar', ...(posterior ? [posterior] : [])])
    assert.ok(j.ultima.etapas.every(e => ['sucesso', 'interacao'].includes(e.resultado)))
    await j.desfazer()
    assert.deepEqual([posses(j.c), j.c.missoes.length], [antes, missoes])
  }
})

test('a frase da lista fechada aceita sem inferência; frase parecida vai ao intérprete e não cobra', async t => {
  const j = await jogo(t, { local: 'estalagem', roteiro: {
    quero: [cerveja(null)], 'Sim, mas por menos.': [confirmar], 'Não confirmo, uma moeda é caro.': [confirmar],
    'Confirmo?': [confirmar],
    'Confirmo se for por menos.': [{ tipo: 'informar', assunto: 'ofertas', sobre: null, ...sem }]
  } })
  await j.dizer('quero')
  for (const frase of ['Sim, mas por menos.', 'Não confirmo, uma moeda é caro.', 'Confirmo?']) {
    await j.dizer(frase)
    assert.deepEqual([j.c.personagem.moedas, j.ultima.resultado], [6, 'confirmacao'], frase)
  }
  await j.dizer('Confirmo se for por menos.')
  assert.deepEqual([j.c.personagem.moedas, j.c.proposta], [6, undefined])
  await j.dizer('quero')
  const antes = j.chamadas
  await j.dizer('Sim, confirmo!')
  assert.deepEqual([j.c.personagem.moedas, j.chamadas], [5, antes])
  assert.equal(j.ultima.pedido, 'Sim, confirmo!')
  const { diario } = JSON.parse(await j.pasta.ler(j.c.id))
  assert.deepEqual(diario.at(-1).proposta, { aceite: diario.at(-2).operacao })
})

test('clique duplo, duas abas, reenvio e "sim" depois do botão cobram uma vez', async t => {
  const j = await jogo(t, { local: 'estalagem', roteiro: { quero: [cerveja(null)], 'Sim.': [confirmar] } })
  await j.dizer('quero')
  const { id } = j.c.proposta
  const clique = j.pedir(aceite(id))
  const duplo = await Promise.all([j.enviar('/acao', clique), j.enviar('/acao', clique)])
  assert.deepEqual(duplo.map(r => r.dados.situacao).sort(), ['confirmada', 'repetida'])
  await j.recarregar()
  assert.equal(j.c.personagem.moedas, 5)
  // Reenvio após perder a resposta: mesmo identificador, mesmo resultado.
  assert.equal((await j.enviar('/acao', clique)).dados.situacao, 'repetida')
  await j.dizer('Sim.')
  assert.deepEqual([j.c.personagem.moedas, j.ultima.resultado], [5, 'esclarecimento'])

  await j.dizer('quero')
  const abas = [['/acao', aceite(j.c.proposta.id)], ['/acao', aceite(j.c.proposta.id)], ['/texto', { texto: 'Sim.' }]]
  const disputa = await Promise.all(abas.map(([rota, extra]) => j.enviar(rota, j.pedir(extra))))
  assert.deepEqual(disputa.map(r => r.status).sort(), [200, 409, 409])
  await j.recarregar()
  assert.equal(j.c.personagem.moedas, 4)
})

test('esclarecer mostra os termos vencidos, e nem "sim" nem o botão antigo cobram depois dele', async t => {
  const j = await jogo(t, { local: 'estalagem', roteiro: {
    quarto: [diaria(null)], 'Confirmo se você deixar por duas moedas.': [{ tipo: 'esclarecer', opcoes: [] }],
    'Sim.': [confirmar]
  } })
  await j.dizer('quarto')
  const { id } = j.c.proposta
  const antes = posses(j.c)
  await j.dizer('Confirmo se você deixar por duas moedas.')
  assert.equal(j.ultima.texto, 'A proposta era: Diária × 1 por 3 moedas. Ela não vale mais. Nada foi cobrado. ' +
    'Para ter esses termos, peça de novo.')
  assert.deepEqual([posses(j.c), j.c.proposta, j.ultima.resultado], [antes, undefined, 'esclarecimento'])
  const { diario } = JSON.parse(await j.pasta.ler(j.c.id))
  assert.deepEqual([diario.at(-1).eventos, diario.at(-1).rolagens, diario.at(-1).interacao.proposta],
    [[], [], undefined])
  assert.deepEqual(await j.enviar('/acao', j.pedir(aceite(id))), { status: 409, dados: { erro: 'proposta_vencida' } })
  await j.dizer('Sim.')
  assert.deepEqual([posses(j.c), j.c.proposta, j.ultima.resultado], [antes, undefined, 'esclarecimento'])
  // Pedir de novo abre uma proposta nova, e só o aceite dela cobra.
  await j.dizer('quarto')
  await j.aceitar()
  assert.deepEqual([j.c.personagem.moedas, j.c.hospedagem], [antes.moedas - 3, true])
})

test('um aceite antigo não vale após Desfazer, outra proposta, pergunta, ação por botão ou aba atrasada', async t => {
  const j = await jogo(t, { local: 'estalagem', roteiro: {
    cerveja: [cerveja(null)], quarto: [diaria(null)], 'Sim.': [confirmar],
    'Quem é você?': [{ tipo: 'informar', assunto: 'identidade', sobre: null, ...sem }]
  } })
  const recusado = async (id, extra) => {
    const antes = await j.pasta.ler(j.c.id)
    const r = await j.enviar('/acao', { ...j.pedir(aceite(id)), ...extra })
    assert.equal(r.status, 409)
    assert.equal(await j.pasta.ler(j.c.id), antes)
    return r.dados.erro
  }
  await j.dizer('cerveja')
  const primeira = j.c.proposta.id
  const aceito = await j.aceitar()
  await j.desfazer()
  // A última resposta visível volta a ser a proposta, mas ela já foi consumida.
  assert.deepEqual([j.c.personagem.moedas, j.ultima.resultado, j.c.proposta], [6, 'confirmacao', undefined])
  assert.equal(await recusado(primeira), 'proposta_vencida')
  assert.equal((await j.enviar('/acao', aceito)).dados.situacao, 'revertida')
  await j.dizer('Sim.')
  assert.deepEqual([j.c.personagem.moedas, j.ultima.resultado], [6, 'esclarecimento'])

  await j.dizer('cerveja')
  const { proposta: { id: segunda }, revisao: atrasada } = j.c
  await j.dizer('quarto')
  assert.equal(await recusado(segunda), 'proposta_vencida')
  assert.equal(await recusado(segunda, { revisao: atrasada }), 'revisao_divergente')
  await j.dizer('Quem é você?')
  assert.equal(j.c.proposta, undefined)

  await j.dizer('quarto')
  const terceira = j.c.proposta.id
  await j.botao({ tipo: 'falar', npc: 'bram' })
  assert.equal(await recusado(terceira), 'proposta_vencida')
  await j.dizer('quarto')
  await j.aceitar()
  assert.deepEqual([j.c.personagem.moedas, j.c.hospedagem], [3, true])
})

// R3.A-01: o ID valia na cena em que o intérprete respondeu; a primeira etapa pode tirar a entidade de cena.
test('etapa que aponta para algo que a anterior retirou é recusada, sem erro e sem perder a primeira', async t => {
  const usar = item => ({ tipo: 'usar', item, ...sem })
  const dois = 'Bebo o tônico e depois outro tônico.'
  const j = await jogo(t, { roteiro: { [dois]: [usar('tonico'), usar('tonico')] } })
  await j.pasta.abrir().confirmar(j.c.id, { operacao: 'ferida', revisao: j.c.revisao, acao: { tipo: 'experimento' } },
    () => [{ tipo: 'pv', delta: -8 }])
  await j.recarregar()
  const vida = () => [j.c.personagem.pv.atuais, posses(j.c).itens.tonico]
  assert.deepEqual(vida(), [4, 1])
  const { revisao } = j.c
  await j.dizer(dois)
  assert.deepEqual([vida(), j.c.revisao], [[8, undefined], revisao + 1])
  assert.deepEqual(j.ultima.etapas.map(e => [e.tipo, e.resultado]), [['usar', 'sucesso'], ['usar', 'falha']])
  // No portão, Lia ainda não conhece quem vende tônico.
  assert.equal(j.ultima.texto, 'Você recuperou 4 PV.\nVocê não tem esse item. Nada foi usado.')
  await j.desfazer()
  assert.deepEqual(vida(), [4, 1])

  const alvos = { 'Saio e bebo a cerveja.': usar('cerveja'), 'Saio e compro a cerveja.': cerveja(1),
    'Saio e falo com Bram.': { tipo: 'falar', npc: 'bram', ...sem } }
  for (const [frase, passo] of Object.entries(alvos)) {
    const k = await jogo(t, { local: 'estalagem', roteiro: { [frase]: [ir('patio'), passo] } })
    const antes = posses(k.c)
    await k.dizer(frase)
    assert.deepEqual([posses(k.c), k.c.proposta], [{ ...antes, local: 'patio' }, undefined], frase)
    assert.deepEqual(k.ultima.etapas.map(e => e.resultado), ['sucesso', 'falha'], frase)
  }
})

test('comando de aceite malformado é recusado sem gravação', async t => {
  const j = await jogo(t, { local: 'estalagem', roteiro: { quero: [cerveja(null)] } })
  await j.dizer('quero')
  const antes = await j.pasta.ler(j.c.id)
  const { id } = j.c.proposta
  for (const acao of [{ tipo: 'confirmar' }, { tipo: 'confirmar', proposta: '' }, { tipo: 'confirmar', proposta: 3 },
    { tipo: 'confirmar', proposta: id, total: 0 }]) {
    assert.equal((await j.enviar('/acao', j.pedir({ acao }))).status, 400)
  }
  assert.equal((await j.enviar('/pendencia', j.pedir(aceite(id)))).status, 400)
  assert.equal(await j.pasta.ler(j.c.id), antes)
})

test('proposta sobrevive à reabertura e à falha de gravação; formato antigo não vale e pede de novo', async t => {
  const roteiro = { quero: [subornar, ir('patio')], 'Sim.': [confirmar] }
  const j = await jogo(t, { roteiro })
  const { pasta, c: { id } } = j
  await j.dizer('quero')
  const salvo = await pasta.ler(id)
  let falhar = true
  const io = { ...escritaParcial, writeFile: (...args) => (falhar ? escritaParcial : fs).writeFile(...args) }
  const outro = await jogo(t, { pasta, id, roteiro, io })
  const pedido = outro.pedir({ texto: 'Sim.' })
  assert.equal((await outro.enviar('/texto', pedido)).status, 500)
  assert.equal(await pasta.ler(id), salvo)
  falhar = false
  assert.equal((await outro.enviar('/texto', pedido)).status, 200)
  assert.equal((await outro.enviar('/texto', pedido)).dados.situacao, 'repetida')
  await outro.recarregar()
  assert.deepEqual([outro.c.personagem.moedas, outro.c.personagem.local, outro.chamadas], [6, 'patio', 0])

  // Save anterior à R3.A com uma confirmação pendente: a resposta tem só o texto e os termos.
  const arquivos = disco.abrir(pasta.diretorio)
  await fs.writeFile(pasta.caminho(id), salvo)
  const antigo = await arquivos.ler(id)
  delete antigo.diario.at(-1).interacao.proposta
  await arquivos.gravar(antigo)
  const reaberto = await jogo(t, { pasta, id, roteiro })
  assert.equal(reaberto.c.proposta, undefined)
  await reaberto.dizer('Sim.')
  assert.deepEqual([reaberto.c.personagem.moedas, reaberto.ultima.resultado], [8, 'esclarecimento'])
  await reaberto.dizer('quero')
  await reaberto.aceitar()
  assert.deepEqual([reaberto.c.personagem.moedas, reaberto.c.personagem.local], [6, 'patio'])
})
