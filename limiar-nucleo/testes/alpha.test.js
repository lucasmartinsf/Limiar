'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { temporario, criar } = require('./temporario')
const { abrir } = require('../servidor/alpha/disco')
const { configurar } = require('../servidor/alpha/orcamento')
const { servico } = require('../servidor/alpha/sessoes')
const { servidor } = require('../servidor/alpha/http')
const { adapter } = require('../../ai/openrouter')

const novo = (perfil = 'nucleo-05r2') => ({ operacao: randomUUID(), perfil, autorizar: true, revisao: 0, versao: 0 })
const pedido = (c, dados) => ({ operacao: randomUUID(), revisao: c.revisao, versao: c.versao, ...dados })
const enviar = (j, c, rota, dados) => j.executar(c.id, rota, pedido(c, dados))
const texto = (j, c, texto) => enviar(j, c, 'texto', { texto })
const aprovar = (j, c) => enviar(j, c, 'aprovar', { proposta: c.pendente.id })
const cancelar = (j, c) => enviar(j, c, 'cancelar', { proposta: c.pendente.id })
const botao = (j, c, acao) => enviar(j, c, 'acao', { acao })
const mover = destino => ({ tipo: 'mover', destino })
const pagar = (j, c) => botao(j, c, { tipo: 'confirmar', proposta: c.proposta.id })

async function preparar(t, mock, politica = configurar('mock')) {
  const pasta = await temporario()
  const conexoes = new Set()
  t.after(async () => {
    for (const d of conexoes) d.fechar()
    await pasta.remover()
  })
  const conectar = () => {
    const d = abrir(pasta.diretorio)
    conexoes.add(d)
    return { d, j: servico(d, politica, mock) }
  }
  const { d, j } = conectar()
  function reiniciar() {
    d.fechar()
    conexoes.delete(d)
    return conectar().j
  }
  const perfil = politica.opcoes[0].provider === 'mock' ? 'nucleo-05r2' : 'nucleo-05r3'
  return { pasta, d, j, conectar, reiniciar, c: await j.criar(novo(perfil)) }
}

test('desativada por padrão, sem rede, sem segredo, teto ou URL no pedido, campanhas segregadas', async t => {
  assert.throws(() => servidor(), /desativada/)
  const rede = t.mock.method(globalThis, 'fetch', () => { throw Error() })
  const { j, c, pasta, d } = await preparar(t, req => {
    assert.doesNotMatch(req.prompt, /semente|contador|diario|cd"|hashAventura|historico|pricing|autorizacao/)
    return { output: req.fixture }
  })
  const oficial = await criar(pasta.abrir())
  const antes = await pasta.ler(oficial.id)
  await assert.rejects(j.carregar(oficial.id), /inexistente/)
  await assert.rejects(pasta.abrir().carregar(c.id), /inexistente/)
  for (const extra of [{ tetoUSD: 1 }, { url: 'local' }, { autorizar: false }, { saida: 1 }, { perfil: 'x' }]) {
    await assert.rejects(j.criar({ ...novo(), ...extra }))
  }
  const r = await texto(j, c, 'Oi, Nara!')
  assert.equal(r.pendente.tipo, 'falar')
  assert.equal(rede.mock.callCount(), 0)
  assert.equal(await pasta.ler(oficial.id), antes)
  assert.doesNotMatch(JSON.stringify(r), /semente|pricing|assinatura|api.key/i)
  assert.doesNotMatch(JSON.stringify(d.ler(c.id).tentativas), /Nara|prompt|raw|texto/)
})

test('concorrência entre conexões, reserva já persistida, retry, parada durante a espera', async t => {
  const iniciou = Promise.withResolvers()
  const fim = Promise.withResolvers()
  let chamadas = 0
  const { j, c, conectar } = await preparar(t, async req => {
    chamadas++
    iniciou.resolve()
    await fim.promise
    return { output: req.fixture }
  })
  const outro = conectar().j
  const p = pedido(c, { texto: 'Oi, Nara!' })
  const primeira = j.executar(c.id, 'texto', p)
  await iniciou.promise
  const durante = await outro.executar(c.id, 'texto', p)
  assert.equal(durante.orcamento.saldo, 0.002)
  assert.match(durante.orcamento.bloqueio, /sem recibo/)
  await assert.rejects(texto(outro, c, 'Oi, Nara!'), /divergente/)
  await assert.rejects(texto(outro, durante, 'Oi, Nara!'), /reserva_pendente/)
  await enviar(outro, durante, 'parar')
  fim.resolve()
  const r = await primeira
  assert.ok(r.parada && !r.pendente)
  assert.equal(r.ultima.status, 'OK')
  assert.equal(chamadas, 1)
  await assert.rejects(texto(j, r, 'Oi, Nara!'), /encerrada/)
})

test('interrupção antes e depois do envio, reinício e tentativa duplicada', async t => {
  let n = 0
  const { j, d, c, reiniciar } = await preparar(t, req => {
    n++
    return { output: req.fixture }
  })
  const gravar = d.gravar
  const falhar = () => { throw Error('disco') }
  const p = pedido(c, { texto: 'Tento persuadir Nara.' })
  d.gravar = falhar
  await assert.rejects(j.executar(c.id, 'texto', p), /disco/)
  assert.equal(n, 0)
  d.gravar = s => s.tentativas.at(-1)?.status === 'RESERVADA' ? gravar(s) : falhar()
  await assert.rejects(j.executar(c.id, 'texto', p), /disco/)
  const outro = reiniciar()
  const r = await outro.executar(c.id, 'texto', p)
  assert.equal(r.revisao, 1)
  assert.equal(r.orcamento.saldo, 0.002)
  assert.match(r.orcamento.bloqueio, /sem recibo/)
  await assert.rejects(outro.executar(c.id, 'texto', { ...p, texto: 'outro' }), /incompativel/)
  assert.equal(n, 1)
})

test('cancelamento, vínculo, disputa de confirmação, Desfazer e teste pendente sem inferência extra', async t => {
  const { j, c, conectar, reiniciar } = await preparar(t)
  const p = await texto(j, c, 'Convenço Nara e entro.')
  assert.equal(p.revisao, 1)
  assert.equal(p.pendencia, null)
  const segunda = await j.criar(novo())
  await assert.rejects(enviar(j, segunda, 'aprovar', { proposta: p.pendente.id }), /vencida/)
  await assert.rejects(botao(j, p, { tipo: 'persuadir' }), /vencida/)
  const cancelada = await cancelar(j, p)
  const r = await texto(j, cancelada, 'Convenço Nara e entro.')
  await assert.rejects(enviar(j, r, 'aprovar', { proposta: p.pendente.id }), /vencida/)
  const outra = conectar().j
  const disputa = await Promise.allSettled([aprovar(j, r), aprovar(outra, r)])
  assert.equal(disputa.filter(x => x.status === 'fulfilled').length, 1)
  const salvo = await outra.carregar(c.id)
  assert.ok(salvo.pendencia && !salvo.pendente)
  await assert.rejects(aprovar(j, r), /divergente/)
  const dado = await texto(j, salvo, 'Rolo o dado.')
  assert.ok(dado.pendencia && !dado.chat.at(-1).teste)
  const novoJogo = reiniciar()
  const reaberto = await novoJogo.carregar(c.id)
  assert.equal(reaberto.pendente.id, dado.pendente.id)
  const confirmar = pedido(dado, { proposta: dado.pendente.id })
  const fim = await novoJogo.executar(c.id, 'aprovar', confirmar)
  assert.ok(fim.chat.at(-1).teste)
  assert.deepEqual(await novoJogo.executar(c.id, 'aprovar', confirmar), fim)
  const volta = await enviar(novoJogo, fim, 'desfazer')
  assert.ok(volta.pendencia)
  assert.equal(volta.orcamento.saldo, 0)
  assert.equal((await texto(novoJogo, volta, 'Oi, Nara!')).erroAlpha, 'Saldo insuficiente')
})

test('R3.A separa suborno, aceite literal, movimento, compra e descanso', async t => {
  const { j, c } = await preparar(t)
  const oferta = await aprovar(j, await texto(j, c, 'Pago a Nara e atravesso.'))
  assert.equal(oferta.personagem.moedas, 8)
  assert.equal(oferta.proposta.total, 2)
  const aceite = await texto(j, oferta, 'sim')
  assert.equal(aceite.orcamento.usadas, 1)
  assert.equal(aceite.personagem.moedas, 8)
  const pago = await aprovar(j, aceite)
  assert.equal(pago.personagem.moedas, 6)
  assert.equal(pago.personagem.local, 'portao')
  assert.equal(pago.pendente.ordem, 2)
  const patio = await aprovar(j, pago)
  assert.equal(patio.personagem.local, 'patio')
  const ida = await texto(j, patio, 'Vou à estalagem e falo com Bram.')
  const chegou = await aprovar(j, ida)
  assert.equal(chegou.pendente.tipo, 'falar')
  assert.equal(chegou.pendente.alvo, 'Bram')
  assert.equal(chegou.missoes.length, 0)
  const conversa = await aprovar(j, chegou)
  assert.ok(conversa.missoes[0].aceitar)
  const pousada = await texto(j, conversa, 'Pago um quarto e durmo até amanhã.')
  const termos = await aprovar(j, pousada)
  const diaria = await aprovar(j, await pagar(j, termos))
  assert.equal(diaria.pendente.tipo, 'descansar')
  assert.ok(diaria.hospedagem)
  assert.deepEqual(diaria.relogio, c.relogio)
  const descansou = await aprovar(j, diaria)
  assert.notDeepEqual(descansou.relogio, c.relogio)
  assert.equal(descansou.orcamento.usadas, 3)
})

test('modelos não pagam por aceite inventado e condição R3 permanece sem efeito', async t => {
  const { j, c } = await preparar(t, req => ({
    output: req.prompt.includes('condicional')
      ? { primeiro: { acao: 'persuadir', alvo: null, detalhe: 'se possível' }, segundo: null, excedente: false }
      : { passos: [{ tipo: 'confirmar' }], excedente: false }
  }))
  const oferta = await aprovar(j, await botao(j, c, { tipo: 'subornar' }))
  const r = await aprovar(j, await texto(j, oferta, 'não quero'))
  assert.equal(r.personagem.moedas, c.personagem.moedas)
  assert.notEqual(r.proposta.id, oferta.proposta.id)
  await assert.rejects(pagar(j, { ...r, proposta: oferta.proposta }), /vencida/)
  const r3 = await j.criar(novo('nucleo-05r3'))
  const condicional = await texto(j, r3, 'condicional')
  assert.equal(condicional.pendente.detalhe, 'se possível')
  assert.equal((await aprovar(j, condicional)).pendencia, null)
})

test('botões e comandos de combate, turno, missão, item e tempo sempre passam pela revisão', async t => {
  const { j, c, d } = await preparar(t)
  for (const acao of [
    mover('patio'), { tipo: 'falar', npc: 'nara' }, { tipo: 'examinar' }, { tipo: 'subornar' },
    { tipo: 'comprar', oferta: 'diaria', quantidade: 1 }, { tipo: 'descansar' }, { tipo: 'usar', item: 'tonico' },
    { tipo: 'aceitar', missao: 'vigilia' }, { tipo: 'entregar', missao: 'vigilia' },
    { tipo: 'aproximar', alvo: 'lobo-cinza' }, { tipo: 'atacar', alvo: 'lobo-ruivo' },
    { tipo: 'folego' }, { tipo: 'passar' }
  ]) {
    const antes = d.ler(c.id).save
    const r = await botao(j, await j.carregar(c.id), acao)
    assert.equal(r.pendente.tipo, acao.tipo)
    assert.ok(r.pendente.efeito)
    await cancelar(j, r)
    assert.equal(d.ler(c.id).save, antes)
  }
  const r = await j.carregar(c.id)
  assert.equal(r.orcamento.usadas, 0)
  await assert.rejects(botao(j, r, { tipo: 'rolar' }), /invalido/)
  await assert.rejects(botao(j, r, { tipo: 'confirmar', proposta: 'falsa' }), /vencida/)
})

test('aventura sintética, iniciativa, combate, confirmação interrompida, recurso e recompensa', async t => {
  const { j, d, c } = await preparar(t)
  const s = d.ler(c.id)
  const { integridade, ...save } = JSON.parse(s.save)
  save.semente = '76d'.padStart(64, '0')
  const { hash } = require('../servidor/arquivos')
  s.save = JSON.stringify({ ...save, integridade: hash(JSON.stringify(save)) })
  d.gravar(s)
  let v = await j.carregar(c.id)
  async function agir(acao) {
    const antes = d.ler(v.id).save
    const previa = typeof acao === 'string' ? await texto(j, v, acao) : await botao(j, v, acao)
    assert.equal(d.ler(v.id).save, antes)
    v = await aprovar(j, previa)
    if (v.proposta) v = await aprovar(j, await pagar(j, v))
  }
  await agir({ tipo: 'subornar' })
  await agir(mover('patio'))
  await agir({ tipo: 'comprar', oferta: 'venda-tonico', quantidade: 1 })
  await agir(mover('estalagem'))
  await agir({ tipo: 'falar', npc: 'bram' })
  await agir({ tipo: 'aceitar', missao: 'vigilia' })
  await agir(mover('patio'))
  await agir({ tipo: 'examinar' })
  await agir('Entro na toca.')
  assert.equal(v.combate.rodada, 1)
  await agir('Me aproximo do cinza.')
  assert.equal(v.combate.movimento, 0)
  const ataque = await texto(j, v, 'Ataco o cinza.')
  assert.equal(ataque.combate.rodada, 1)
  assert.match(ataque.pendente.alvo, /cinza/i)
  const gravar = d.gravar
  d.gravar = () => { throw Error('disco') }
  await assert.rejects(aprovar(j, ataque), /disco/)
  d.gravar = gravar
  assert.equal((await j.carregar(c.id)).pendente.id, ataque.pendente.id)
  v = await aprovar(j, ataque)
  assert.equal(v.combate.rodada, 2)
  await agir({ tipo: 'atacar', alvo: 'lobo-cinza' })
  await agir({ tipo: 'atacar', alvo: 'lobo-ruivo' })
  await agir({ tipo: 'atacar', alvo: 'lobo-ruivo' })
  assert.equal(v.combate, null)
  assert.equal(v.missoes[0].fase, 'pronta')
  await agir(mover('patio'))
  await agir({ tipo: 'usar', item: 'tonico' })
  // Vitória sem ferimento. O motor recusa consumir um tônico com PV máximos.
  assert.equal(v.personagem.inventario.find(i => i.id === 'tonico').quantidade, 2)
  await agir(mover('estalagem'))
  await agir({ tipo: 'entregar', missao: 'vigilia' })
  assert.equal(v.personagem.moedas, 10)
  assert.equal(v.missoes[0].fase, 'concluida')
  // Outra sessão, com a semente sintética do percurso de derrota de http.test.js.
  const outra = await j.criar(novo())
  const b = d.ler(outra.id)
  const { integridade: anterior, ...inicio } = JSON.parse(b.save)
  inicio.semente = '05'.padStart(64, '0')
  b.save = JSON.stringify({ ...inicio, integridade: hash(JSON.stringify(inicio)) })
  d.gravar(b)
  v = await j.carregar(b.id)
  await agir({ tipo: 'subornar' })
  await agir(mover('patio'))
  await agir(mover('estalagem'))
  await agir({ tipo: 'falar', npc: 'bram' })
  await agir({ tipo: 'aceitar', missao: 'vigilia' })
  await agir(mover('patio'))
  await agir({ tipo: 'examinar' })
  await agir(mover('toca'))
  await agir({ tipo: 'passar' })
  const folego = v.personagem.folego.atual
  await agir('Uso meu fôlego.')
  assert.ok(v.personagem.folego.atual < folego)
  v = await enviar(j, v, 'desfazer')
  for (let i = 0; i < 5; i++) await agir({ tipo: 'passar' })
  assert.equal(v.personagem.pv.atuais, 1)
  await agir('Bebo o tônico.')
  assert.equal(v.personagem.pv.atuais, 5)
})

// Tarifa sintética. O adaptador é substituído antes de qualquer operação e a rede é proibida.
function ordem() {
  return {
    id: 'sintetica', versao: 'teste.1', emitida: Date.now() - 100, expira: Date.now() + 60000,
    modelo: 'openai/gpt-5.1', tetoUSD: 1, chamadas: 2, endpoint: {
      tag: 'openai/flex', context_length: 8192, supported_parameters: ['structured_outputs', 'reasoning'],
      pricing: { prompt: 1e-6, completion: 2e-6, request: 0.001,
        input_cache_read: 1e-6, input_cache_write: 2e-6, internal_reasoning: 3e-6 }
    }
  }
}

test('preços completos, atuais, por capacidade e com raciocínio, limites independentes', async t => {
  const o = ordem()
  delete o.endpoint.pricing.request
  assert.throws(() => configurar('openrouter', o))
  assert.throws(() => configurar('openrouter', { ...ordem(), modelo: 'inventado' }))
  const velha = configurar('openrouter', { ...ordem(), emitida: 1, expira: 2 })
  assert.equal(velha.vigente(), false)
  for (const limite of [{ tetoUSD: 0 }, { chamadas: 0 }, { tetoUSD: 0.001 }]) {
    const politica = configurar('openrouter', { ...ordem(), ...limite })
    politica.vigente = () => true
    assert.equal(politica.opcoes.length, 1)
    assert.ok(politica.opcoes[0].reserva > 1e9 * (8192 * 2e-6 + 2048 * 3e-6 + 0.001))
    const { j, c } = await preparar(t, null, politica)
    await assert.rejects(j.criar(novo('nucleo-05r3')), /divergente/)
    const r = await texto(j, c, 'Oi, Nara!')
    assert.equal(r.orcamento.usadas, 0)
    assert.match(r.erroAlpha, /Limite|Saldo/)
  }
})

for (const modo of ['timeout', 'ausente', 'excesso', 'normal']) {
  test('recibo e reserva após reinício · ' + modo, async t => {
    const politica = configurar('openrouter', ordem())
    politica.vigente = () => true
    const rede = t.mock.method(globalThis, 'fetch', () => { throw Error() })
    const iniciou = Promise.withResolvers()
    const stub = t.mock.method(adapter, 'generate', async req => {
      iniciou.resolve()
      if (modo === 'timeout') return new Promise(() => {})
      const usage = { input_tokens: 12, output_tokens: 4 }
      const cost = { normal: 0.001, excesso: 0.5 }[modo] ?? null
      req.inspect({ usage, cost, raw: 'segredo' })
      return { usage, cost, output: { primeiro: { acao: 'examinar', alvo: null, detalhe: null }, segundo: null,
        excedente: false } }
    })
    const { j, c, reiniciar, d } = await preparar(t, null, politica)
    if (modo === 'timeout') t.mock.timers.enable({ apis: ['setTimeout'] })
    const p = pedido(c, { texto: 'Examino' })
    const aguarda = j.executar(c.id, 'texto', p)
    await iniciou.promise
    if (modo === 'timeout') t.mock.timers.tick(45000)
    const r = await aguarda
    const registro = d.ler(c.id).tentativas[0]
    assert.doesNotMatch(JSON.stringify(registro), /segredo/)
    if (modo === 'timeout') assert.equal(registro.status, 'TIMEOUT')
    else assert.equal(registro.tokens.input_tokens, 12)
    const outro = reiniciar()
    const repetida = await outro.executar(c.id, 'texto', p)
    assert.deepEqual(repetida.orcamento, r.orcamento)
    if (modo === 'normal') assert.equal(r.orcamento.saldo, 0.999)
    else if (modo === 'timeout') {
      // Falha operacional: a reserva continua gasta, a campanha não muda e a sessão aceita um novo pedido.
      assert.equal(registro.operacional, true)
      assert.equal(r.orcamento.bloqueio, null)
      assert.equal(r.orcamento.saldo, 1 - r.orcamento.reserva)
      assert.equal(r.revisao, c.revisao)
      assert.equal(r.pendente, null)
      assert.match(r.erroAlpha, /não respondeu/)
    } else {
      assert.match(r.orcamento.bloqueio, /sem recibo|acima da reserva/)
      const livre = r.pendente ? await cancelar(outro, r) : r
      assert.ok((await texto(outro, livre, 'outro')).erroAlpha)
    }
    assert.equal(stub.mock.callCount(), 1)
    assert.equal(rede.mock.callCount(), 0)
  })
}
