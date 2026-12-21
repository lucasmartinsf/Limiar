'use strict'

// ALPHA.A5. Bateria de regressão do diário pelo fluxo do Alpha: pedidos com mais de um efeito, aceites repetidos,
// Desfazer, retomada depois de falha do intérprete e resposta direta repetida. Nenhuma falha do 1º playtest foi
// preservada nesses caminhos; cada teste confere o diário e o personagem antes e depois.
// Só dados sintéticos do cenário público, mock ou fetch falso, sem chave real nem inferência paga.
const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { abrir, motor } = require('../servidor/alpha/disco')
const { configurar } = require('../servidor/alpha/orcamento')
const { servico } = require('../servidor/alpha/sessoes')
const { montar } = require('../servidor/alpha/ordem')
const exemplos = require('../servidor/exemplos')
const { temporario } = require('./temporario')

const etapa = (acao, alvo = null, extra = {}) => ({ acao, alvo, detalhe: null, ...extra })
const r3 = (primeiro, segundo = null) => ({ primeiro, segundo, excedente: false })
const roteiro = {
  'Compro uma cerveja e bebo': r3(etapa('comprar', 'venda-cerveja', { quantidade: 1 }), etapa('usar', 'cerveja')),
  'Vou ao pátio e falo com Rui': r3(etapa('mover', 'patio'), etapa('falar', 'rui')),
  'Vou ao pátio e falo com Bram': r3(etapa('mover', 'patio'), etapa('falar', 'bram')),
  'O que carrego comigo?': r3(etapa('perguntar', null, { tema: 'recursos' }))
}

// Uma sessão nova por cenário: o mock da Alpha permite três chamadas.
async function alpha(t, politica = configurar('mock'), mock) {
  const pasta = await temporario()
  const d = abrir(pasta.diretorio)
  t.after(async () => {
    d.fechar()
    await pasta.remover()
  })
  const textos = []
  const j = servico(d, politica, mock ?? (req => {
    const { texto } = JSON.parse(req.prompt)
    textos.push(texto)
    return { output: roteiro[texto] ?? r3(etapa('esclarecer')) }
  }))
  const pedido = (c, dados) => ({ operacao: randomUUID(), revisao: c.revisao, versao: c.versao, ...dados })
  const enviar = (c, rota, dados) => j.executar(c.id, rota, pedido(c, dados))
  const aprovar = c => enviar(c, 'aprovar', { proposta: c.pendente.id })
  const botao = async (c, acao) => aprovar(await enviar(c, 'acao', { acao }))
  const c = await j.criar({ operacao: randomUUID(), perfil: 'nucleo-05r3', autorizar: true, revisao: 0, versao: 0 })
  const diario = c => JSON.parse(d.ler(c.id).save).diario
  // Lugares por onde Lia passou, que a mesa envia ao intérprete como origem.
  const percurso = async c => (await motor(d.ler(c.id)).carregar(c.id)).percurso
  return { c, j, d, enviar, aprovar, botao, textos, pedido, diario, percurso }
}

// Na estalagem, com o pátio já visitado: o movimento do cenário 3 não carrega resíduo do caminho de ida.
async function naEstalagem(m) {
  let c = await m.botao(m.c, { tipo: 'subornar' })
  c = await m.aprovar(await m.enviar(c, 'acao', { acao: { tipo: 'confirmar', proposta: c.proposta.id } }))
  c = await m.botao(c, { tipo: 'mover', destino: 'patio' })
  return m.botao(c, { tipo: 'mover', destino: 'estalagem' })
}

const quantos = (c, id) => c.personagem.inventario.find(i => i.id === id)?.quantidade ?? 0
const ficha = c => ({ moedas: c.personagem.moedas, cerveja: quantos(c, 'cerveja'), pv: c.personagem.pv.atuais,
  local: c.personagem.local })
const aberto = c => [c.pendente, c.proposta ?? null, c.pergunta ?? null]

// Cenário 1 até a etapa pedida. Devolve cada passo para os cenários 2 e 4.
async function compraComposta(m, ate = 'pago') {
  const passos = { antes: await naEstalagem(m) }
  passos.cartao = await m.enviar(passos.antes, 'texto', { texto: 'Compro uma cerveja e bebo' })
  passos.termos = await m.aprovar(passos.cartao)
  if (ate === 'termos') return passos
  passos.aceite = await m.enviar(passos.termos, 'texto', { texto: 'sim' })
  if (ate === 'aceite') return passos
  passos.pago = await m.aprovar(passos.aceite)
  return passos
}

test('cenário 1: "Compro uma cerveja e bebo" lista as duas etapas, nada cobra antes do aceite e bebe uma vez',
  async t => {
    const m = await alpha(t)
    const { antes, cartao, termos, aceite, pago } = await compraComposta(m)
    assert.deepEqual(ficha(antes), { moedas: 6, cerveja: 0, pv: antes.personagem.pv.maximo, local: 'estalagem' })
    assert.deepEqual([cartao.pendente.tipo, cartao.pendente.alvo], ['comprar', 'Cerveja'])
    assert.deepEqual([cartao.pendente.seguinte.tipo, cartao.pendente.seguinte.alvo], ['usar', 'Cerveja'])
    assert.equal(cartao.pendente.seguinte.efeito, 'Consumir 1 unidade do item, sem outro efeito no jogo.')
    // Os termos e o cartão do pagamento não cobram nem entregam nada.
    for (const c of [cartao, termos, aceite]) assert.deepEqual(ficha(c), ficha(antes))
    assert.match(termos.chat.at(-1).texto, /Nada foi cobrado/)
    assert.deepEqual([aceite.pendente.pagamento, aceite.pendente.seguinte.tipo], [true, 'usar'])
    assert.deepEqual(ficha(pago), { ...ficha(antes), moedas: 5, cerveja: 1 })
    // A segunda etapa é um cartão próprio, sob nova revisão; só a confirmação dele consome a cerveja.
    assert.deepEqual([pago.pendente.tipo, pago.pendente.ordem, pago.pendente.alvo], ['usar', 2, 'Cerveja'])
    const bebeu = await m.aprovar(pago)
    assert.deepEqual(ficha(bebeu), { ...ficha(antes), moedas: 5 })
    assert.deepEqual(aberto(bebeu), [null, null, null])
    assert.deepEqual(m.textos, ['Compro uma cerveja e bebo'])
    // Um débito e um consumo no diário, nada além do pedido.
    const eventos = m.diario(bebeu).slice(antes.revisao).flatMap(r => r.eventos)
    assert.deepEqual(eventos.filter(e => e.tipo === 'moedas'), [{ tipo: 'moedas', delta: -1 }])
    assert.deepEqual(eventos.filter(e => e.tipo === 'inventario'),
      [{ tipo: 'inventario', item: 'cerveja', delta: 1 }, { tipo: 'inventario', item: 'cerveja', delta: -1 }])
    assert.equal(eventos.length, 3)
    assert.deepEqual(bebeu.chat.slice(antes.chat.length).map(x => x.texto), [
      'Cerveja × 1 por 1 moeda. Confirma? Nada foi cobrado.', 'Você pagou 1 moeda.', 'Item consumido: Cerveja.'])
  })

test('cenário 2: reenviar o mesmo aceite ou aceitar de novo após recarregar não cobra nem consome outra vez',
  async t => {
    const m = await alpha(t)
    const { antes, aceite } = await compraComposta(m, 'aceite')
    const autorizar = m.pedido(aceite, { proposta: aceite.pendente.id })
    const pago = await m.j.executar(aceite.id, 'aprovar', autorizar)
    // A mesma operação devolve o mesmo resultado, sem nova revisão.
    assert.deepEqual(await m.j.executar(aceite.id, 'aprovar', autorizar), pago)
    const recarregada = await m.j.carregar(aceite.id)
    assert.deepEqual([recarregada.revisao, ficha(recarregada)], [pago.revisao, ficha(pago)])
    // A página antiga aceita de novo com operação nova: a revisão antiga diverge; a atual, o cartão venceu.
    const novo = { ...autorizar, operacao: randomUUID() }
    await assert.rejects(m.j.executar(aceite.id, 'aprovar', novo), { message: 'revisao_divergente' })
    const atual = { ...novo, revisao: recarregada.revisao, versao: recarregada.versao }
    await assert.rejects(m.j.executar(aceite.id, 'aprovar', atual), { message: 'proposta_vencida' })
    // O "sim" e o confirmar da oferta encerrada também vencem, com a continuação aberta ou depois de beber.
    const confirmar = { acao: { tipo: 'confirmar', proposta: aceite.proposta.id } }
    await assert.rejects(m.enviar(recarregada, 'texto', { texto: 'sim' }), { message: 'proposta_vencida' })
    await assert.rejects(m.enviar(recarregada, 'acao', confirmar), { message: 'proposta_vencida' })
    const bebeu = await m.aprovar(recarregada)
    await assert.rejects(m.enviar(bebeu, 'acao', confirmar), { message: 'proposta_vencida' })
    // Sem oferta aberta, "sim" vira um pedido novo ao intérprete e não cobra nada.
    const sim = await m.enviar(bebeu, 'texto', { texto: 'sim' })
    assert.notEqual(sim.pendente?.pagamento, true)
    const fim = await m.j.carregar(aceite.id)
    assert.deepEqual(ficha(fim), { ...ficha(pago), cerveja: 0 })
    const debitos = m.diario(fim).slice(antes.revisao).flatMap(r => r.eventos ?? []).filter(e => e.tipo === 'moedas')
    assert.deepEqual(debitos, [{ tipo: 'moedas', delta: -1 }])
  })

test('cenário 2: dois aceites simultâneos do mesmo cartão executam um só', async t => {
  const m = await alpha(t)
  const { aceite } = await compraComposta(m, 'aceite')
  const tentativas = [m.aprovar(aceite), m.aprovar(aceite)]
  const [a, b] = await Promise.allSettled(tentativas)
  const ok = [a, b].filter(r => r.status === 'fulfilled')
  assert.equal(ok.length, 1)
  // O segundo espera a trava e encontra a revisão nova: 409, sem tocar no jogo.
  assert.equal([a, b].find(r => r.status === 'rejected').reason.status, 409)
  assert.deepEqual(ficha(await m.j.carregar(aceite.id)), { ...ficha(aceite), moedas: 5, cerveja: 1 })
})

test('cenário 3: ir ao pátio e falar com Rui confirma as etapas na ordem, cada uma uma vez', async t => {
  const m = await alpha(t)
  const antes = await naEstalagem(m)
  assert.deepEqual(await m.percurso(antes), ['patio', 'estalagem'])
  const cartao = await m.enviar(antes, 'texto', { texto: 'Vou ao pátio e falo com Rui' })
  assert.deepEqual([cartao.pendente.tipo, cartao.pendente.seguinte.tipo, cartao.revisao],
    ['mover', 'falar', antes.revisao])
  const foi = await m.aprovar(cartao)
  assert.deepEqual([foi.personagem.local, foi.revisao, foi.pendente.tipo, foi.pendente.ordem],
    ['patio', antes.revisao + 1, 'falar', 2])
  const falou = await m.aprovar(foi)
  assert.deepEqual([falou.personagem.local, falou.revisao, falou.pendente], ['patio', antes.revisao + 2, null])
  // Um registro por etapa confirmada, na ordem do pedido; o movimento não se repete.
  const novos = m.diario(falou).slice(antes.revisao)
  assert.deepEqual(novos.map(r => r.interacao.etapas.map(e => e.tipo)), [['mover'], ['falar']])
  assert.deepEqual(novos.flatMap(r => r.eventos).filter(e => e.tipo === 'mover'), [{ tipo: 'mover', local: 'patio' }])
  assert.match(falou.chat.at(-1).texto, /^Rui — /)
  assert.deepEqual(m.textos, ['Vou ao pátio e falo com Rui'])
})

test('cenário 3: a falha da segunda etapa não desfaz nem repete a primeira e diz o que não aconteceu', async t => {
  const m = await alpha(t)
  const antes = await naEstalagem(m)
  const foi = await m.aprovar(await m.enviar(antes, 'texto', { texto: 'Vou ao pátio e falo com Bram' }))
  assert.equal(foi.personagem.local, 'patio')
  // O cartão avisa antes da confirmação que não há com quem falar.
  assert.equal(foi.pendente.aviso, 'Não há ninguém aqui a quem dirigir essa pergunta.')
  const falhou = await m.aprovar(foi)
  assert.deepEqual([falhou.chat.at(-1).resultado, falhou.chat.at(-1).texto],
    ['falha', 'Não há ninguém aqui a quem dirigir essa pergunta.'])
  assert.deepEqual([ficha(falhou), falhou.revisao, falhou.pendente], [{ ...ficha(antes), local: 'patio' },
    antes.revisao + 2, null])
  assert.equal(m.diario(falhou).slice(antes.revisao).flatMap(r => r.eventos).filter(e => e.tipo === 'mover').length, 1)
})

test('cenário 4: Desfazer do pedido de duas etapas sem segundo efeito reverte o local e some do chat', async t => {
  const m = await alpha(t)
  const antes = await naEstalagem(m)
  const cartao = await m.enviar(antes, 'texto', { texto: 'Vou ao pátio e falo com Rui' })
  const falou = await m.aprovar(await m.aprovar(cartao))
  assert.deepEqual(await m.percurso(falou), ['estalagem', 'patio'])
  const desfeito = await m.enviar(falou, 'desfazer', {})
  assert.deepEqual(ficha(desfeito), ficha(antes))
  assert.deepEqual([desfeito.chat, await m.percurso(desfeito)], [antes.chat, ['patio', 'estalagem']])
  assert.deepEqual(aberto(desfeito), [null, null, null])
})

// Cada Desfazer reverte um registro mecânico confirmado, inteiro. A compra e o consumo são dois registros: o primeiro
// Desfazer devolve a cerveja; o segundo, a moeda. Nunca sobra cobrança sem item nem proposta ou pergunta abertas.
test('cenário 4: Desfazer da compra composta reverte etapa por etapa até o estado anterior', async t => {
  const m = await alpha(t)
  const { antes, pago } = await compraComposta(m)
  const bebeu = await m.aprovar(pago)
  const primeiro = await m.enviar(bebeu, 'desfazer', {})
  assert.deepEqual(ficha(primeiro), ficha(pago))
  assert.deepEqual(aberto(primeiro), [null, null, null])
  assert.equal(primeiro.chat.at(-1).texto, 'Você pagou 1 moeda.')
  const segundo = await m.enviar(primeiro, 'desfazer', {})
  assert.deepEqual(ficha(segundo), ficha(antes))
  assert.deepEqual(aberto(segundo), [null, null, null])
  // Os termos, sem efeito, ficam no chat como registro da oferta; a oferta não reabre.
  assert.deepEqual(segundo.chat.slice(antes.chat.length).map(x => x.texto),
    ['Cerveja × 1 por 1 moeda. Confirma? Nada foi cobrado.'])
  const sim = await m.enviar(segundo, 'texto', { texto: 'sim' })
  assert.notEqual(sim.pendente?.pagamento, true)
  assert.deepEqual(ficha(sim), ficha(antes))
})

test('cenário 4: Desfazer com a oferta aberta encerra a oferta e a continuação pendente', async t => {
  const m = await alpha(t)
  const { antes, termos } = await compraComposta(m, 'termos')
  assert.ok(termos.proposta)
  const desfeito = await m.enviar(termos, 'desfazer', {})
  // O último registro mecânico era a chegada à estalagem: Desfazer volta ao pátio e oculta os termos.
  assert.deepEqual(ficha(desfeito), { ...ficha(antes), local: 'patio' })
  assert.deepEqual(aberto(desfeito), [null, null, null])
  assert.equal(m.d.ler(desfeito.id).depois, null)
  await assert.rejects(m.enviar(desfeito, 'acao', { acao: { tipo: 'confirmar', proposta: termos.proposta.id } }),
    { message: 'proposta_vencida' })
})

// Fetch falso no formato do OpenRouter, como em alpha-int01: nenhuma rede, nenhuma chave real.
function provedor(t, modos) {
  const anterior = process.env.LIMIAR_OPENROUTER_KEY
  process.env.LIMIAR_OPENROUTER_KEY = 'sk-falsa-de-teste'
  t.after(() => {
    if (anterior === undefined) delete process.env.LIMIAR_OPENROUTER_KEY
    else process.env.LIMIAR_OPENROUTER_KEY = anterior
  })
  const resposta = (status, corpo) => new Response(JSON.stringify(corpo), { status })
  return t.mock.method(globalThis, 'fetch', async (_, opcoes) => {
    const corpo = JSON.parse(opcoes.body)
    const { contexto, texto } = JSON.parse(corpo.messages[1].content)
    const modo = modos.shift() ?? 'certo'
    if (modo === 'lento') {
      return new Promise((_, rejeitar) => opcoes.signal.addEventListener('abort', () => rejeitar(Error('abortado'))))
    }
    if (modo !== 'certo') return resposta(Number(modo), { error: { code: Number(modo), message: 'simulado' } })
    const uso = { prompt_tokens: 1800, completion_tokens: 90, total_tokens: 1890, cost: 0.00011 }
    const conteudo = JSON.stringify(exemplos(texto, 'nucleo-05r3', contexto))
    return resposta(200, { model: corpo.model, usage: uso,
      choices: [{ finish_reason: 'stop', message: { content: conteudo } }] })
  })
}

function politica() {
  const endpoint = { tag: 'openai/flex', status: 0, context_length: 1050000, max_prompt_tokens: 922000,
    max_completion_tokens: 128000, supported_reasoning_efforts: ['low'],
    supported_parameters: ['structured_outputs', 'response_format', 'max_tokens', 'reasoning', 'reasoning_effort'],
    pricing: { prompt: '0.00000005', completion: '0.00000025' } }
  const { ordem } = montar({ catalogo: { data: { id: 'openai/gpt-6-luna', endpoints: [endpoint] } },
    modelo: 'openai/gpt-6-luna', tetoUSD: 1, chamadas: 20, id: 'teste-' + randomUUID().slice(0, 8) })
  const p = configurar('openrouter', ordem)
  p.vigente = () => true
  return p
}

for (const [modo, falha] of [['429', 'RATE_LIMIT'], ['503', 'PROVIDER_5XX'], ['lento', 'TIMEOUT']]) {
  test('cenário 5: depois de ' + falha + ' com a reserva retida, o mesmo pedido não chama o intérprete de novo',
    async t => {
      const fetch = provedor(t, [modo])
      const m = await alpha(t, politica(), null)
      const c = m.c
      const antes = m.d.ler(c.id)
      const pedido = m.pedido(c, { texto: 'Pago a Nara e atravesso.' })
      if (modo === 'lento') t.mock.timers.enable({ apis: ['setTimeout'] })
      const espera = m.j.executar(c.id, 'texto', pedido)
      if (modo === 'lento') {
        while (!fetch.mock.callCount()) await new Promise(setImmediate)
        t.mock.timers.tick(45000)
      }
      const falhou = await espera
      t.mock.timers.reset()
      const registro = m.d.ler(c.id).tentativas.at(-1)
      assert.deepEqual([registro.falha, registro.operacional, registro.custo], [falha, true, null])
      assert.deepEqual([falhou.revisao, falhou.pendente, falhou.orcamento.bloqueio], [c.revisao, null, null])
      assert.match(falhou.erroAlpha, /Nada mudou na campanha\. A reserva fica retida\./)
      assert.equal(m.d.ler(c.id).save, antes.save)
      // O mesmo pedido, com a mesma operação: nenhuma chamada, tentativa ou registro novos.
      assert.deepEqual(await m.j.executar(c.id, 'texto', pedido), falhou)
      assert.deepEqual([fetch.mock.callCount(), m.d.ler(c.id).tentativas.length], [1, 1])
      assert.equal(m.d.ler(c.id).save, antes.save)
      // Um pedido novo funciona e não carrega nada da tentativa anterior.
      const novo = await m.enviar(falhou, 'texto', { texto: 'Oi, Nara!' })
      assert.deepEqual([novo.pendente.tipo, novo.pendente.alvo, novo.pendente.seguinte], ['falar', 'Nara', null])
      assert.deepEqual([novo.revisao, novo.erroAlpha, fetch.mock.callCount()], [c.revisao, null, 2])
      // Recarregar com o cartão aberto e aprovar executa uma vez, também com o aceite reenviado.
      const recarregada = await m.j.carregar(c.id)
      assert.equal(recarregada.pendente.id, novo.pendente.id)
      const aprovar = m.pedido(recarregada, { proposta: recarregada.pendente.id })
      const falou = await m.j.executar(c.id, 'aprovar', aprovar)
      assert.deepEqual(await m.j.executar(c.id, 'aprovar', aprovar), falou)
      await assert.rejects(m.j.executar(c.id, 'aprovar', { ...aprovar, operacao: randomUUID() }),
        { message: 'revisao_divergente' })
      assert.equal(falou.revisao, c.revisao + 1)
      assert.deepEqual(m.diario(falou).slice(c.revisao).map(r => r.interacao.etapas.map(e => e.tipo)), [['falar']])
      assert.deepEqual([falou.personagem.moedas, falou.personagem.local], [c.personagem.moedas, c.personagem.local])
      assert.equal(fetch.mock.callCount(), 2)
    })
}

test('cenário 6: repetir a operação de uma resposta direta não duplica o registro nem o contador', async t => {
  const m = await alpha(t)
  const antes = await naEstalagem(m)
  const pedido = m.pedido(antes, { texto: 'O que carrego comigo?' })
  const direta = await m.j.executar(antes.id, 'texto', pedido)
  assert.deepEqual([direta.pendente, direta.revisao], [null, antes.revisao + 1])
  assert.match(direta.chat.at(-1).entendidoAlpha, /^Entendido como: /)
  const contar = () => {
    const s = m.d.ler(antes.id)
    return [JSON.parse(s.save).diario.length, s.diretas.length, s.playtest.diretas, s.tentativas.length]
  }
  assert.deepEqual(contar(), [direta.revisao, 1, 1, 1])
  assert.deepEqual(await m.j.executar(antes.id, 'texto', pedido), direta)
  // Depois de recarregar, a mesma operação também não grava de novo.
  await m.j.carregar(antes.id)
  assert.deepEqual(await m.j.executar(antes.id, 'texto', pedido), direta)
  assert.deepEqual(contar(), [direta.revisao, 1, 1, 1])
  assert.deepEqual([m.textos, ficha(direta)], [['O que carrego comigo?'], ficha(antes)])
  // Contraprova: a mesma pergunta com operação nova é outro pedido, com outro registro e outra chamada.
  const outra = await m.enviar(direta, 'texto', { texto: 'O que carrego comigo?' })
  assert.equal(outra.revisao, direta.revisao + 1)
  assert.deepEqual(contar(), [outra.revisao, 2, 2, 2])
})
