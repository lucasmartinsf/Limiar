'use strict'

const { test, mock } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { join } = require('node:path')
const { once } = require('node:events')
const { DatabaseSync } = require('node:sqlite')

// Mesma semente de derrota de alpha.test.js. Só campanhas.js captura a fonte sintética no carregamento.
// Não alteramos o save para preparar combate, ferimentos, inventário ou missão.
const fonte = mock.method(crypto, 'randomBytes', n => Buffer.from('05'.padStart(n * 2, '0'), 'hex'))
try {
  require('../servidor/campanhas')
} finally {
  fonte.mock.restore()
}
const { servidor } = require('../servidor/alpha/http')
const { abrir } = require('../servidor/alpha/disco')
const { temporario } = require('./temporario')
const local = globalThis.fetch
const etapa = (acao, alvo = null) => ({ acao, alvo, detalhe: null })
const plano = (primeiro, segundo = null) => ({ primeiro, segundo, excedente: false })
const mover = destino => ({ tipo: 'mover', destino })
const comprar = oferta => ({ tipo: 'comprar', oferta, quantidade: 1 })
const pedido = (v, dados) => ({ operacao: crypto.randomUUID(), revisao: v.revisao, versao: v.versao, ...dados })
const pagamento = v => ({ tipo: 'confirmar', proposta: v.proposta.id })

// Exercita a contabilidade do adaptador R3. Só o cliente de loopback abaixo conserva o fetch de rede.
async function abrirAlpha(t, ...roteiro) {
  const pasta = await temporario()
  const env = process.env
  process.env = { ...env, LIMIAR_OPENROUTER_KEY: 'simulada', LIMIAR_OPENROUTER_URL: '' }
  t.after(() => { process.env = env })
  const ordem = {
    id: 'regressao-01', versao: 'simulada', emitida: Date.now() - 1000, expira: Date.now() + 120000,
    modelo: 'openai/gpt-6-luna', tetoUSD: 1, chamadas: 10, endpoint: {
      tag: 'openai/flex', context_length: 8192, supported_parameters: ['structured_outputs', 'reasoning'],
      pricing: { prompt: 1e-6, completion: 2e-6, request: 0, input_cache_read: 1e-6,
        input_cache_write: 1e-6, internal_reasoning: 2e-6 }
    }
  }
  let app, banco, origem, id
  const envios = []
  t.mock.method(globalThis, 'fetch', async (url, opcoes) => {
    envios.push(url)
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions')
    const corpo = JSON.parse(opcoes.body)
    assert.equal(corpo.model, ordem.modelo)
    const proxima = roteiro.shift()
    const resposta = typeof proxima === 'function' ? await proxima() : proxima
    assert.ok(resposta, 'Envio fora do roteiro')
    if (resposta === 'rede') throw new TypeError('sem retorno')
    if (resposta === 429) return Response.json({ error: { code: 429, message: 'limite' } }, { status: 429 })
    return Response.json({
      model: corpo.model, usage: { prompt_tokens: 1000, completion_tokens: 50, total_tokens: 1050, cost: 0.0011 },
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(resposta) } }]
    })
  })
  async function iniciar() {
    app = servidor({ modo: 'openrouter', ordem, diretorio: pasta.diretorio })
    app.listen(0, '127.0.0.1')
    await once(app, 'listening')
    origem = 'http://127.0.0.1:' + app.address().port
    banco = abrir(join(pasta.diretorio, 'openrouter'))
  }
  async function fechar() {
    banco?.fechar()
    if (app?.listening) await new Promise(resolve => app.close(resolve))
  }
  t.after(async () => {
    await fechar()
    await pasta.remover()
  })
  async function http(rota = '', dados, status = 200) {
    const caminho = '/campanhas' + (id ? '/' + id : '') + (rota ? '/' + rota : '')
    const r = await local(origem + caminho, dados && {
      method: 'POST', headers: { origin: origem, 'content-type': 'application/json' }, body: JSON.stringify(dados)
    })
    const v = await r.json()
    assert.equal(r.status, status, caminho + ' ' + (v.erro ?? ''))
    return v
  }
  await iniciar()
  const inicio = await http('', pedido({ revisao: 0, versao: 0 }, { perfil: 'nucleo-05r3', autorizar: true }))
  id = inicio.id
  const ler = () => banco.ler(id)
  const save = () => JSON.parse(ler().save)
  async function previa(v, entrada) {
    const antes = ler().save
    const texto = typeof entrada === 'string'
    const p = pedido(v, texto ? { texto: entrada } : { acao: entrada })
    const r = await http(texto ? 'texto' : 'acao', p)
    assert.equal(ler().save, antes)
    assert.equal(r.revisao, v.revisao)
    assert.ok(r.pendente, r.erroAlpha)
    return r
  }
  async function aprovar(v) {
    const p = pedido(v, { proposta: v.pendente.id })
    const r = await http('aprovar', p)
    const s = save()
    assert.equal(r.revisao, v.revisao + 1)
    assert.equal(s.revisao, r.revisao)
    assert.equal(s.diario.length, r.revisao)
    assert.equal(s.diario.at(-1).operacao, p.operacao)
    return r
  }
  const agir = async (v, entrada) => aprovar(await previa(v, entrada))
  async function reiniciar() {
    await fechar()
    await iniciar()
    return http()
  }
  const arquivo = join(pasta.diretorio, 'openrouter', 'sessoes.sqlite')
  return { inicio, ler, save, previa, aprovar, agir, http, reiniciar, envios, arquivo }
}

async function patio(j) {
  const termos = await j.agir(j.inicio, { tipo: 'subornar' })
  const pago = await j.agir(termos, pagamento(termos))
  return j.agir(pago, mover('patio'))
}

function semEfeito(j, antes, resultado) {
  const salvo = j.save()
  const ultimo = salvo.diario.at(-1)
  assert.equal(ultimo.interacao.resultado, resultado)
  assert.deepEqual(ultimo.eventos, [])
  assert.deepEqual(ultimo.rolagens, [])
  assert.deepEqual(salvo.estado, antes.estado)
  assert.equal(salvo.contador, antes.contador)
  assert.deepEqual(salvo.historico, antes.historico)
}

test('recusa lida como compra e contraproposta lida como aceite só reapresentam termos', async t => {
  const compra = { ...etapa('comprar', 'venda-tonico'), quantidade: 1 }
  const j = await abrirAlpha(t, plano(compra), plano(etapa('confirmar')))
  const v = await patio(j)
  const antes = j.save()
  const recusa = await j.previa(v, 'Não quero comprar o tônico.')
  assert.equal(recusa.pendente.tipo, 'comprar')
  assert.equal(recusa.pendente.pagamento, false)
  assert.equal(recusa.pendente.termos.total, 2)
  const termos = await j.aprovar(recusa)
  semEfeito(j, antes, 'confirmacao')
  assert.equal(termos.proposta.total, 2)
  const condicao = await j.previa(termos, 'Sim, mas só se baixar para uma moeda.')
  assert.equal(condicao.pendente.tipo, 'confirmar')
  assert.equal(condicao.pendente.pagamento, false)
  assert.equal(condicao.pendente.termos.total, 2)
  const renovada = await j.aprovar(condicao)
  semEfeito(j, antes, 'confirmacao')
  assert.notEqual(renovada.proposta.id, termos.proposta.id)
  assert.equal(renovada.personagem.moedas, 6)
  assert.equal(renovada.pendente, null)
  const erro = await j.http('acao', pedido(renovada, { acao: pagamento(termos) }), 409)
  assert.equal(erro.erro, 'proposta_vencida')
  assert.deepEqual(await j.reiniciar(), renovada)
  const aceite = await j.previa(renovada, 'sim')
  assert.equal(aceite.pendente.pagamento, true)
  const pago = await j.aprovar(aceite)
  assert.equal(pago.personagem.moedas, 4)
  assert.deepEqual(j.save().diario.at(-1).eventos, [
    { tipo: 'moedas', delta: -2 }, { tipo: 'inventario', item: 'tonico', delta: 1 }
  ])
  assert.equal(j.envios.length, 2)
})

test('dois lobos vivos e duas bebidas impedem que o modelo escolha por Lia', async t => {
  const j = await abrirAlpha(t, plano(etapa('atacar')), plano(etapa('atacar', 'lobo-cinza')),
    plano(etapa('usar', 'tonico')), plano(etapa('usar', 'tonico')))
  let v = await j.agir(await patio(j), mover('estalagem'))
  v = await j.agir(v, comprar('venda-cerveja'))
  v = await j.agir(v, pagamento(v))
  v = await j.agir(v, { tipo: 'falar', npc: 'bram' })
  v = await j.agir(v, { tipo: 'aceitar', missao: 'vigilia' })
  v = await j.agir(v, mover('patio'))
  v = await j.agir(v, { tipo: 'examinar' })
  v = await j.agir(v, mover('toca'))
  const cinza = () => v.combate.ordem.find(i => i.id === 'lobo-cinza')
  if (cinza().aproximar) v = await j.agir(v, { tipo: 'aproximar', alvo: 'lobo-cinza' })
  assert.ok(cinza().atacar)
  assert.equal(v.combate.ordem.filter(i => i.derrotado === false).length, 2)
  for (const alvo of ['alvo não identificado', 'Lobo cinza']) {
    const antes = j.save()
    const ataque = await j.previa(v, 'Ataco ele.')
    assert.equal(ataque.pendente.tipo, 'atacar')
    assert.equal(ataque.pendente.alvo, alvo)
    v = await j.aprovar(ataque)
    semEfeito(j, antes, 'esclarecimento')
    assert.equal(v.combate.acao, true)
    assert.equal(v.pendente, null)
  }

  // A derrota deixa Lia ferida fora de combate. Um uso indevido aqui realmente gastaria o tônico.
  for (let i = 0; i < 6 && v.combate; i++) v = await j.agir(v, { tipo: 'passar' })
  assert.equal(v.combate, null)
  assert.equal(v.personagem.pv.atuais, 1)
  const item = id => v.personagem.inventario.find(i => i.id === id)
  assert.equal(item('cerveja').quantidade, 1)
  assert.equal(item('tonico').usar, true)
  const antes = j.save()
  const bebida = await j.previa(v, 'Bebo.')
  assert.equal(bebida.pendente.alvo, 'Tônico')
  v = await j.aprovar(bebida)
  semEfeito(j, antes, 'esclarecimento')
  assert.equal(v.personagem.pv.atuais, 1)
  assert.equal(item('tonico').quantidade, 1)
  v = await j.agir(v, 'Bebo o tônico.')
  assert.equal(v.personagem.pv.atuais, 5)
  assert.equal(item('tonico'), undefined)
  assert.equal(item('cerveja').quantidade, 1)
  assert.equal(j.envios.length, 4)
})

test('a falha do primeiro passo ou a pendência de teste interrompe a travessia', async t => {
  const j = await abrirAlpha(t, plano(etapa('mover', 'patio'), etapa('persuadir', 'nara')),
    plano(etapa('persuadir', 'nara'), etapa('mover', 'patio')))
  const antes = j.save()
  const ida = await j.previa(j.inicio, 'Entro e tento convencer a guarda.')
  assert.equal(ida.pendente.seguinte.tipo, 'persuadir')
  const bloqueada = await j.aprovar(ida)
  semEfeito(j, antes, 'falha')
  assert.equal(bloqueada.pendente, null)
  assert.equal(bloqueada.pendencia, null)
  const teste = await j.previa(bloqueada, 'Convenço Nara e entro.')
  assert.equal(teste.pendente.seguinte.tipo, 'mover')
  const abriu = await j.aprovar(teste)
  assert.equal(abriu.pendente, null)
  assert.ok(abriu.pendencia)
  const s = j.save()
  assert.deepEqual(s.diario.at(-1).eventos, [{ tipo: 'pendencia', valor: { tipo: 'persuasao' } }])
  assert.deepEqual(s.diario.at(-1).rolagens, [])
  assert.deepEqual(s.estado, { ...antes.estado, pendencia: { tipo: 'persuasao' } })
  assert.equal(j.ler().depois, null)
  assert.deepEqual(await j.reiniciar(), abriu)
  assert.equal(j.envios.length, 2)
})

test('pagamento confirmado persiste se o segundo passo falha, com revisão e deduplicação próprias', async t => {
  const compra = { ...etapa('comprar', 'venda-tonico'), quantidade: 1 }
  const j = await abrirAlpha(t, plano(compra, etapa('descansar')))
  const v = await patio(j)
  const antes = j.save()
  const termos = await j.agir(v, 'Compro um tônico e descanso aqui.')
  semEfeito(j, antes, 'confirmacao')
  assert.equal(termos.pendente, null)
  assert.equal(termos.proposta.total, 2)
  const aceite = await j.previa(termos, pagamento(termos))
  const p = pedido(aceite, { proposta: aceite.pendente.id })
  const pago = await j.http('aprovar', p)
  assert.equal(pago.revisao, v.revisao + 2)
  assert.equal(pago.personagem.moedas, 4)
  assert.equal(pago.personagem.inventario.find(i => i.id === 'tonico').quantidade, 2)
  assert.equal(pago.pendente.ordem, 2)
  assert.equal(pago.pendente.tipo, 'descansar')
  assert.equal(pago.proposta, undefined)
  const apos = j.save()
  assert.deepEqual(apos.diario.at(-1).eventos, [
    { tipo: 'moedas', delta: -2 }, { tipo: 'inventario', item: 'tonico', delta: 1 }
  ])
  assert.deepEqual(await j.reiniciar(), pago)
  assert.deepEqual(await j.http('aprovar', p), pago)
  const fim = await j.aprovar(pago)
  semEfeito(j, apos, 'falha')
  assert.equal(fim.pendente, null)
  assert.equal(fim.revisao, v.revisao + 3)
  assert.deepEqual(fim.relogio, v.relogio)
  assert.deepEqual(await j.http('aprovar', p), fim)
  assert.equal(j.envios.length, 1)
  const volta = await j.http('desfazer', pedido(fim, {}))
  assert.equal(volta.revisao, fim.revisao + 1)
  assert.deepEqual(j.save().estado, antes.estado)
  assert.deepEqual(await j.http('aprovar', p), volta)
  assert.equal(volta.telemetria.chamadas, 1)
})

test('cancelar a segunda revisão mantém só o deslocamento e invalida o aceite tardio', async t => {
  const j = await abrirAlpha(t, plano(etapa('mover', 'estalagem'), etapa('falar', 'bram')))
  const v = await patio(j)
  const ida = await j.agir(v, 'Vou à estalagem e falo com Bram.')
  assert.equal(ida.pendente.ordem, 2)
  assert.equal(ida.pendente.alvo, 'Bram')
  const salvo = j.ler().save
  assert.deepEqual(j.save().diario.at(-1).eventos, [{ tipo: 'mover', local: 'estalagem' }])
  const dados = { proposta: ida.pendente.id }
  const fim = await j.http('cancelar', pedido(ida, dados))
  assert.equal(fim.pendente, null)
  assert.equal(fim.personagem.local, 'estalagem')
  assert.deepEqual(fim.missoes, [])
  assert.equal(fim.revisao, v.revisao + 1)
  assert.deepEqual(await j.reiniciar(), fim)
  assert.equal((await j.http('aprovar', pedido(fim, dados), 409)).erro, 'proposta_vencida')
  assert.equal(j.ler().save, salvo)
  assert.equal(j.envios.length, 1)
})

test('429 retém uma reserva, reenvio deliberado liquida só a nova operação, mesmo após reinício', async t => {
  const entrega = Promise.withResolvers()
  const enviou = Promise.withResolvers()
  const j = await abrirAlpha(t, 429, () => {
    enviou.resolve()
    return entrega.promise
  })
  const v = j.inicio
  const { teto, reserva } = v.orcamento
  const saldo = (n, custo = 0) => Number((teto - n * reserva - custo).toFixed(9))
  const texto = { texto: 'Tento persuadir Nara.' }
  const p = pedido(v, texto)
  const salvo = j.ler().save
  const falha = await j.http('texto', p)
  assert.equal(falha.ultima.status, 'RATE_LIMIT')
  assert.equal(falha.orcamento.saldo, saldo(1))
  assert.equal(falha.orcamento.bloqueio, null)
  assert.equal(falha.telemetria.retido, reserva)
  assert.equal(falha.telemetria.custo, 0)
  assert.equal(falha.pendente, null)
  assert.equal(falha.revisao, v.revisao)
  assert.equal(j.ler().save, salvo)
  assert.deepEqual(await j.http('texto', p), falha)
  assert.deepEqual(await j.reiniciar(), falha)
  assert.deepEqual(await j.http('texto', p), falha)
  const conflito = await j.http('texto', { ...p, texto: 'Outro pedido' }, 409)
  assert.equal(conflito.erro, 'identificador_incompativel')
  assert.equal((await j.http('texto', pedido(v, texto), 409)).erro, 'revisao_divergente')
  assert.equal(j.envios.length, 1)

  // Uma operação nova é a única que pode chamar novamente. Observe o commit anterior ao recibo.
  const novo = pedido(falha, texto)
  const consulta = j.http('texto', novo)
  try {
    await Promise.race([enviou.promise, consulta.then(() => assert.fail('Resposta antes do envio'))])
    const durante = await j.http('texto', novo)
    assert.equal(durante.ultima.status, 'RESERVADA')
    assert.equal(durante.orcamento.saldo, saldo(2))
    assert.equal(durante.telemetria.retido, Number((2 * reserva).toFixed(9)))
    assert.equal(durante.telemetria.custo, 0)
    assert.equal(durante.pendente, null)
    assert.equal(j.ler().save, salvo)
    assert.equal((await j.http('texto', pedido(durante, texto), 409)).erro, 'reserva_pendente')
  } finally {
    entrega.resolve(plano(etapa('persuadir', 'nara')))
  }
  const previa = await consulta
  assert.equal(previa.ultima.status, 'OK')
  assert.equal(previa.pendente.tipo, 'persuadir')
  assert.equal(previa.pendencia, null)
  assert.equal(previa.orcamento.saldo, saldo(1, 0.0011))
  assert.equal(previa.telemetria.custo, 0.0011)
  assert.equal(previa.telemetria.retido, reserva)
  assert.equal(previa.telemetria.chamadas, 2)
  assert.equal(j.ler().save, salvo)
  assert.deepEqual(await j.reiniciar(), previa)
  assert.deepEqual(await j.http('texto', novo), previa)
  const ok = await j.aprovar(previa)
  assert.equal(ok.revisao, v.revisao + 1)
  assert.ok(ok.pendencia)
  assert.equal(ok.pendente, null)
  const confirmado = j.ler()
  assert.deepEqual(await j.reiniciar(), ok)
  for (const operacao of [p, novo]) assert.deepEqual(await j.http('texto', operacao), ok)
  assert.deepEqual(j.ler(), confirmado)
  assert.deepEqual(confirmado.tentativas.map(x => [x.operacao, x.custo]), [
    [p.operacao, null], [novo.operacao, 1100000]
  ])
  assert.equal(j.envios.length, 2)
})

test('resposta inválida com recibo e perda de rede sem recibo preservam uma oferta vigente', async t => {
  const j = await abrirAlpha(t, { primeiro: 'inválido' }, 'rede')
  const v = await j.agir(j.inicio, { tipo: 'subornar' })
  const salvo = j.ler().save
  const p = pedido(v, { texto: 'Se for por uma moeda, aceito.' })
  const invalida = await j.http('texto', p)
  assert.equal(invalida.ultima.status, 'INVALID')
  assert.equal(invalida.telemetria.custo, 0.0011)
  assert.equal(invalida.telemetria.retido, 0)
  assert.equal(invalida.orcamento.bloqueio, null)
  assert.deepEqual(invalida.proposta, v.proposta)
  assert.equal(invalida.pendente, null)
  assert.equal(j.ler().save, salvo)
  assert.deepEqual(await j.reiniciar(), invalida)
  assert.deepEqual(await j.http('texto', p), invalida)
  assert.equal(j.envios.length, 1)
  const novo = pedido(invalida, { texto: p.texto })
  const semRecibo = await j.http('texto', novo)
  assert.equal(semRecibo.ultima.custo, null)
  assert.equal(semRecibo.orcamento.bloqueio, 'Reserva sem recibo')
  assert.equal(semRecibo.telemetria.retido, v.orcamento.reserva)
  assert.equal(semRecibo.telemetria.custo, 0.0011)
  assert.equal(semRecibo.orcamento.saldo, Number((v.orcamento.teto - v.orcamento.reserva - 0.0011).toFixed(9)))
  assert.deepEqual(await j.reiniciar(), semRecibo)
  assert.deepEqual(await j.http('texto', novo), semRecibo)
  const bloqueada = await j.http('texto', pedido(semRecibo, { texto: p.texto }))
  assert.equal(bloqueada.erroAlpha, 'Reserva sem recibo')
  assert.deepEqual(bloqueada.orcamento, semRecibo.orcamento)
  assert.deepEqual(bloqueada.telemetria, semRecibo.telemetria)
  assert.equal(bloqueada.pendente, null)
  assert.equal(bloqueada.revisao, v.revisao)
  assert.deepEqual(bloqueada.proposta, v.proposta)
  assert.equal(j.ler().save, salvo)
  assert.equal(j.envios.length, 2)
})

test('interrupção ao gravar o recibo preserva a reserva e impede novo envio após reinício', async t => {
  let reservada
  const j = await abrirAlpha(t, () => {
    reservada = j.ler()
    // O envio já ocorreu. Abortar a próxima escrita SQLite entre o recibo e a resposta HTTP.
    db.exec("CREATE TRIGGER interromper BEFORE UPDATE ON sessoes BEGIN SELECT RAISE(ABORT, 'disco'); END")
    return plano(etapa('persuadir', 'nara'))
  })
  const p = pedido(j.inicio, { texto: 'Peço autorização a Nara.' })
  const antes = j.ler().save
  const db = new DatabaseSync(j.arquivo)
  try {
    assert.equal((await j.http('texto', p, 500)).erro, 'falha_interna')
    db.exec('DROP TRIGGER interromper')
  } finally {
    db.close()
  }
  assert.deepEqual(j.ler(), reservada)
  assert.equal(reservada.save, antes)
  assert.equal(reservada.tentativas.length, 1)
  assert.equal(reservada.tentativas[0].operacao, p.operacao)
  const v = await j.reiniciar()
  assert.equal(v.revisao, j.inicio.revisao)
  assert.equal(v.pendente, null)
  assert.equal(v.pendencia, null)
  assert.equal(v.ultima.status, 'RESERVADA')
  assert.equal(v.telemetria.custo, 0)
  assert.equal(v.telemetria.retido, v.orcamento.reserva)
  assert.equal(v.orcamento.bloqueio, 'Reserva sem recibo')
  assert.deepEqual(await j.http('texto', p), v)
  const erro = await j.http('texto', pedido(v, { texto: p.texto }), 409)
  assert.equal(erro.erro, 'reserva_pendente')
  assert.deepEqual(j.ler(), reservada)
  assert.equal(j.envios.length, 1)
})
