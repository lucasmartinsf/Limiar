'use strict'

// ALPHA.A7. No 1º playtest não deu para saber se uma frase falhou no modelo ou no motor: o cartão cancelado sumia. A
// sessão local agora guarda a leitura de cada chamada (frase, etapas validadas e o que quem joga fez com elas).
// Só dados sintéticos do cenário público, com mock e servidor em loopback; as leituras são conferidas no SQLite.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const { once } = require('node:events')
const { randomUUID } = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')
const { servidor } = require('../servidor/alpha/http')
const { abrir } = require('../servidor/alpha/disco')
const { configurar } = require('../servidor/alpha/orcamento')
const { servico } = require('../servidor/alpha/sessoes')
const { exportar, markdown } = require('../servidor/diagnostico')
const { temporario } = require('./temporario')

const etapa = (acao, alvo = null, extra = {}) => ({ acao, alvo, detalhe: null, ...extra })
const r3 = (primeiro, segundo = null, excedente = false) => ({ primeiro, segundo, excedente })
const cerveja = etapa('comprar', 'venda-cerveja', { quantidade: 1 })
const roteiro = {
  'Examino o portão': r3(etapa('examinar')),
  'Olho e falo com Nara': r3(etapa('examinar'), etapa('falar', 'nara')),
  'Olho, falo e aceno': r3(etapa('examinar'), etapa('falar', 'nara'), true),
  'O que carrego comigo?': r3(etapa('perguntar', null, { tema: 'recursos' })),
  'Compro uma cerveja e bebo': r3(cerveja, etapa('usar', 'cerveja')),
  'Posso ir lá fora?': r3(etapa('esclarecer', 'patio')),
  'Entro e falo com Rui': r3(etapa('mover', 'patio'), etapa('falar', 'rui'))
}
// Desfecho por etapa. Só `confirmada` e `direta` levam o resultado do motor.
const fim = (ordem, desfecho, resultado) => ({ ordem, desfecho, ...(resultado && { resultado }) })
const leitura = (operacao, texto, ...desfechos) => {
  const { primeiro, segundo, excedente } = roteiro[texto]
  return { operacao, texto, passos: [primeiro, segundo].filter(Boolean), excedente, desfechos }
}
const semResposta = (operacao, texto) => (
  { operacao, texto, passos: null, excedente: null, desfechos: [fim(1, 'falha')] }
)

// Servidor HTTP da Alpha em mock. Cada resposta e cada pedido ao intérprete ficam anotados para o critério 5.
async function mesa(t, aoConsultar = () => {}) {
  const pasta = await temporario()
  const banco = path.join(pasta.diretorio, 'mock')
  const respostas = []
  const prompts = []
  let app
  let origem
  const mock = async req => {
    prompts.push(req.prompt)
    const { texto } = JSON.parse(req.prompt)
    return await aoConsultar(texto) ?? { output: roteiro[texto] }
  }
  async function iniciar() {
    app = servidor({ modo: 'mock', diretorio: pasta.diretorio, mock })
    app.listen(0, '127.0.0.1')
    await once(app, 'listening')
    origem = 'http://127.0.0.1:' + app.address().port
  }
  const fechar = () => new Promise(resolve => {
    app.close(resolve)
    app.closeAllConnections()
  })
  t.after(async () => {
    await fechar()
    await pasta.remover()
  })
  async function http(rota, corpo, status = 200) {
    const r = await fetch(origem + '/campanhas' + rota, corpo && {
      method: 'POST', headers: { origin: origem, 'content-type': 'application/json' }, body: JSON.stringify(corpo)
    })
    const texto = await r.text()
    respostas.push(texto)
    assert.equal(r.status, status, texto)
    return JSON.parse(texto)
  }
  const pedido = (c, dados) => ({ operacao: randomUUID(), revisao: c.revisao, versao: c.versao, ...dados })
  const enviar = (c, rota, dados) => http('/' + c.id + '/' + rota, pedido(c, dados))
  const aprovar = c => enviar(c, 'aprovar', { proposta: c.pendente.id })
  const cancelar = c => enviar(c, 'cancelar', { proposta: c.pendente.id })
  const botao = async (c, acao) => aprovar(await enviar(c, 'acao', { acao }))
  // Devolve a visão e a operação do pedido, que é o vínculo da leitura.
  async function dizer(c, texto) {
    const p = pedido(c, { texto })
    return { p, v: await http('/' + c.id + '/texto', p) }
  }
  async function reiniciar() {
    await fechar()
    await iniciar()
  }
  // Leitura direta do arquivo, sem passar pelo código do servidor.
  function sessao(id) {
    const db = new DatabaseSync(path.join(banco, 'sessoes.sqlite'), { readOnly: true })
    try {
      return JSON.parse(db.prepare('SELECT dados FROM sessoes WHERE id = ?').get(id).dados)
    } finally {
      db.close()
    }
  }
  // Outra conexão com a mesma sessão, como outro processo.
  function mexer(id, mudar = () => {}) {
    const d = abrir(banco)
    try {
      const s = d.ler(id)
      mudar(s)
      d.gravar(s)
    } finally {
      d.fechar()
    }
  }
  await iniciar()
  const c = await http('', { operacao: randomUUID(), perfil: 'nucleo-05r3', autorizar: true, revisao: 0, versao: 0 })
  return { c, http, pedido, enviar, aprovar, cancelar, botao, dizer, reiniciar, sessao, mexer, respostas, prompts,
    diretorio: pasta.diretorio }
}

async function naEstalagem(m) {
  let c = await m.botao(m.c, { tipo: 'subornar' })
  c = await m.aprovar(await m.enviar(c, 'acao', { acao: { tipo: 'confirmar', proposta: c.proposta.id } }))
  c = await m.botao(c, { tipo: 'mover', destino: 'patio' })
  return m.botao(c, { tipo: 'mover', destino: 'estalagem' })
}

test('frase confirmada, cancelada e direta: a leitura e o desfecho ficam na sessão depois de reabrir', async t => {
  const m = await mesa(t)
  const a = await m.dizer(m.c, 'Examino o portão')
  assert.deepEqual(m.sessao(m.c.id).leituras, [leitura(a.p.operacao, 'Examino o portão')])
  const b = await m.dizer(await m.cancelar(a.v), 'Examino o portão')
  const d = await m.dizer(await m.aprovar(b.v), 'O que carrego comigo?')
  assert.equal(d.v.pendente, null)
  await m.reiniciar()
  const esperadas = [
    leitura(a.p.operacao, 'Examino o portão', fim(1, 'cancelada')),
    leitura(b.p.operacao, 'Examino o portão', fim(1, 'confirmada', 'sucesso')),
    leitura(d.p.operacao, 'O que carrego comigo?', fim(1, 'direta', 'informacao'))
  ]
  assert.deepEqual(m.sessao(m.c.id).leituras, esperadas)
  // Repetir qualquer operação não muda a sessão; Desfazer não toca nas leituras.
  const antes = m.sessao(m.c.id)
  for (const { p } of [a, b, d]) await m.http('/' + m.c.id + '/texto', p)
  assert.deepEqual(m.sessao(m.c.id), antes)
  const desfeito = await m.enviar(d.v, 'desfazer', {})
  assert.equal(desfeito.chat.length, 0)
  assert.deepEqual(m.sessao(m.c.id).leituras, esperadas)
})

test('pedido com duas etapas: cada cartão acrescenta o seu desfecho à mesma leitura, na ordem', async t => {
  const m = await mesa(t)
  const a = await m.dizer(m.c, 'Olho e falo com Nara')
  const p = m.pedido(a.v, { proposta: a.v.pendente.id })
  const segunda = await m.http('/' + m.c.id + '/aprovar', p)
  assert.equal(segunda.pendente.ordem, 2)
  // Aceite reenviado: um só desfecho.
  await m.http('/' + m.c.id + '/aprovar', p)
  const primeira = fim(1, 'confirmada', 'sucesso')
  assert.deepEqual(m.sessao(m.c.id).leituras, [leitura(a.p.operacao, 'Olho e falo com Nara', primeira)])
  const b = await m.dizer(await m.cancelar(segunda), 'Olho, falo e aceno')
  await m.aprovar(await m.aprovar(b.v))
  await m.reiniciar()
  assert.deepEqual(m.sessao(m.c.id).leituras, [
    leitura(a.p.operacao, 'Olho e falo com Nara', primeira, fim(2, 'cancelada')),
    // O portão já tinha sido examinado: o motor responde sem descoberta nova.
    leitura(b.p.operacao, 'Olho, falo e aceno', fim(1, 'confirmada', 'informacao'), fim(2, 'confirmada', 'interacao'))
  ])
})

test('etapa 2 que nunca vira cartão fica sem desfecho, e o resultado da etapa 1 diz que a regra recusou', async t => {
  const m = await mesa(t)
  const a = await m.dizer(m.c, 'Entro e falo com Rui')
  const recusado = await m.aprovar(a.v)
  assert.deepEqual([recusado.pendente, recusado.personagem.local], [null, 'portao'])
  await m.enviar(recusado, 'parar')
  await m.reiniciar()
  assert.deepEqual(m.sessao(m.c.id).leituras,
    [leitura(a.p.operacao, 'Entro e falo com Rui', fim(1, 'confirmada', 'falha'))])
})

test('retomada depois do pagamento segue a leitura original; aceite, "Sim" e botões não criam leitura', async t => {
  const m = await mesa(t)
  const antes = await naEstalagem(m)
  assert.equal(m.sessao(m.c.id).leituras, undefined)
  const a = await m.dizer(antes, 'Compro uma cerveja e bebo')
  const termos = await m.aprovar(a.v)
  // Cancelar e depois aceitar o pagamento: nenhum dos dois é desfecho da leitura.
  const recusado = await m.cancelar((await m.dizer(termos, 'sim')).v)
  const pago = await m.aprovar((await m.dizer(recusado, 'sim')).v)
  assert.deepEqual([pago.pendente.tipo, pago.pendente.ordem], ['usar', 2])
  const cotou = fim(1, 'confirmada', 'confirmacao')
  assert.deepEqual(m.sessao(m.c.id).leituras, [leitura(a.p.operacao, 'Compro uma cerveja e bebo', cotou)])
  const bebeu = await m.aprovar(pago)
  const compra = leitura(a.p.operacao, 'Compro uma cerveja e bebo', cotou, fim(2, 'confirmada', 'sucesso'))
  assert.deepEqual(m.sessao(m.c.id).leituras, [compra])
  const b = await m.dizer(bebeu, 'Posso ir lá fora?')
  const sim = await m.dizer(await m.aprovar(b.v), 'Sim')
  assert.equal(sim.v.pendente.tipo, 'mover')
  const parada = await m.enviar(await m.aprovar(sim.v), 'parar')
  assert.equal(parada.orcamento.usadas, 2)
  assert.deepEqual(m.sessao(m.c.id).leituras,
    [compra, leitura(b.p.operacao, 'Posso ir lá fora?', fim(1, 'confirmada', 'esclarecimento'))])
})

test('falha: guarda só a frase, nunca o erro nem a resposta recusada pelo contrato', async t => {
  const respostas = [() => { throw Error('segredo-do-provedor') }, () => ({ output: { lixo: 'segredo-do-modelo' } })]
  const m = await mesa(t, () => respostas.shift()())
  const a = await m.dizer(m.c, 'Examino o portão')
  assert.match(a.v.erroAlpha, /Nada mudou/)
  const b = await m.dizer(a.v, 'O que carrego comigo?')
  assert.equal(b.v.ultima.status, 'INVALID')
  await m.reiniciar()
  const s = m.sessao(m.c.id)
  assert.deepEqual(s.leituras, [semResposta(a.p.operacao, 'Examino o portão'),
    semResposta(b.p.operacao, 'O que carrego comigo?')])
  assert.doesNotMatch(JSON.stringify(s), /segredo/)
})

test('Parar com cartão aberto ou durante a espera preserva a leitura, a reserva e o recibo', async t => {
  const m = await mesa(t)
  const a = await m.dizer(m.c, 'Examino o portão')
  const parada = await m.enviar(a.v, 'parar')
  assert.equal(parada.resumo.recusadas, 0)
  assert.deepEqual(m.sessao(m.c.id).leituras, [leitura(a.p.operacao, 'Examino o portão', fim(1, 'parada'))])

  // A resposta chega depois da parada: válida, inválida ou de uma pergunta que seria respondida direto. A sessão já
  // tem uma leitura gravada, que não pode substituir a que chegou.
  for (const [texto, resposta] of [['Examino o portão'], ['O que carrego comigo?'], ['Examino o portão', {}]]) {
    const iniciou = Promise.withResolvers()
    const libera = Promise.withResolvers()
    let chamadas = 0
    const n = await mesa(t, async () => {
      if (!chamadas++) return
      iniciou.resolve()
      await libera.promise
      return resposta && { output: resposta }
    })
    const { p: q, v } = await n.dizer(n.c, 'O que carrego comigo?')
    const p = n.pedido(v, { texto })
    const espera = n.http('/' + n.c.id + '/texto', p)
    await iniciou.promise
    const durante = await n.http('/' + n.c.id)
    await n.enviar(durante, 'parar')
    libera.resolve()
    const r = await espera
    assert.deepEqual([r.parada, r.pendente, r.revisao], [true, null, v.revisao])
    assert.deepEqual([r.orcamento.usadas, r.orcamento.saldo, r.telemetria.retido], [2, 0.001, 0])
    assert.deepEqual([r.resumo.recusadas, r.resumo.diretas, r.resumo.bloqueios], [0, 1, 0])
    await n.reiniciar()
    assert.deepEqual(n.sessao(n.c.id).leituras, [
      leitura(q.operacao, 'O que carrego comigo?', fim(1, 'direta', 'informacao')),
      resposta ? semResposta(p.operacao, texto) : leitura(p.operacao, texto, fim(1, 'parada'))
    ])
  }
})

test('disputa da ALPHA.A3: a sessão muda durante a espera, a leitura fica e vale o cartão', async t => {
  let mudou = false
  const m = await mesa(t, () => {
    if (!mudou) m.mexer(m.c.id)
    mudou = true
  })
  const a = await m.dizer(m.c, 'O que carrego comigo?')
  assert.equal(a.v.pendente.tipo, 'informar')
  assert.deepEqual([a.v.orcamento.usadas, a.v.orcamento.saldo], [1, 0.002])
  assert.deepEqual(m.sessao(m.c.id).leituras, [leitura(a.p.operacao, 'O que carrego comigo?')])
  await m.aprovar(a.v)
  const s = m.sessao(m.c.id)
  assert.deepEqual(s.leituras, [leitura(a.p.operacao, 'O que carrego comigo?', fim(1, 'confirmada', 'informacao'))])
  assert.equal(s.playtest.diretas, 0)
})

test('parada de outro processo já na entrada da trava da resposta direta também preserva a leitura', async t => {
  const pasta = await temporario()
  const [d, outro] = [abrir(pasta.diretorio), abrir(pasta.diretorio)]
  t.after(async () => {
    d.fechar()
    outro.fechar()
    await pasta.remover()
  })
  const texto = 'O que carrego comigo?'
  const j = servico(d, configurar('mock'), () => ({ output: roteiro[texto] }))
  const nova = await j.criar({ operacao: randomUUID(), perfil: 'nucleo-05r3', autorizar: true, revisao: 0, versao: 0 })
  const pedido = c => ({ operacao: randomUUID(), revisao: c.revisao, versao: c.versao, texto })
  const q = pedido(nova)
  const c = await j.executar(nova.id, 'texto', q)
  // Leituras do disco: o pedido, a volta do intérprete e a entrada da trava.
  const ler = d.ler
  let vezes = 0
  d.ler = id => {
    if (++vezes === 3) outro.gravar({ ...outro.ler(id), parada: true })
    return ler(id)
  }
  const p = pedido(c)
  const r = await j.executar(c.id, 'texto', p)
  assert.deepEqual([r.parada, r.pendente, r.revisao, r.orcamento.saldo], [true, null, c.revisao, 0.001])
  assert.deepEqual(outro.ler(c.id).leituras,
    [leitura(q.operacao, texto, fim(1, 'direta', 'informacao')), leitura(p.operacao, texto, fim(1, 'parada'))])
})

test('sessão anterior, sem o campo e com cartão aberto: confirma, joga, desfaz e encerra', async t => {
  const m = await mesa(t)
  const a = await m.dizer(m.c, 'Olho e falo com Nara')
  m.mexer(m.c.id, s => { delete s.leituras })
  await m.reiniciar()
  let c = await m.http('/' + m.c.id)
  assert.equal(c.pendente.id, a.v.pendente.id)
  c = await m.cancelar(await m.aprovar(c))
  assert.equal(m.sessao(m.c.id).leituras, undefined)
  const b = await m.dizer(c, 'Examino o portão')
  c = await m.enviar(await m.aprovar(b.v), 'desfazer')
  c = await m.enviar(c, 'parar')
  assert.equal(c.parada, true)
  assert.deepEqual(m.sessao(m.c.id).leituras,
    [leitura(b.p.operacao, 'Examino o portão', fim(1, 'confirmada', 'informacao'))])
})

test('a leitura não sai da sessão: nem HTTP, resumo, diagnóstico, contexto do intérprete ou save', async t => {
  const marca = 'Frase marcadora zxq'
  const detalhe = 'detalhe marcador wvk'
  roteiro[marca] = r3(etapa('falar', 'alvo marcador qjy', { detalhe }))
  t.after(() => { delete roteiro[marca] })
  const m = await mesa(t)
  const a = await m.dizer(m.c, marca)
  const cancelada = await m.cancelar(a.v)
  // Com o cartão fechado, a frase só existe na leitura. O cartão aberto já mostrava a frase antes da A7.
  const [doCartao, consulta] = [m.respostas.length - 1, m.prompts.length]
  const b = await m.dizer(cancelada, 'Examino o portão')
  await m.enviar(await m.aprovar(b.v), 'parar')
  await m.reiniciar()
  const resumo = await m.http('/' + m.c.id)
  assert.ok(resumo.resumo)
  await m.http('')
  for (const r of m.respostas.slice(doCartao)) assert.doesNotMatch(r, /zxq|qjy|wvk/)
  for (const r of m.respostas) assert.doesNotMatch(r, /leituras|desfechos/)
  assert.equal(m.prompts.length, consulta + 1)
  assert.doesNotMatch(m.prompts.at(-1), /zxq|qjy|wvk|leituras|desfechos/)

  const s = m.sessao(m.c.id)
  assert.match(JSON.stringify(s.leituras), /zxq.*qjy.*wvk/)
  const { leituras, ...resto } = s
  assert.equal(leituras.length, 2)
  // As tentativas, que alimentam orçamento e telemetria, continuam sem conteúdo.
  assert.doesNotMatch(JSON.stringify(resto), /zxq|qjy|wvk/)
  await fs.writeFile(path.join(m.diretorio, m.c.id + '.json'), s.save)
  const relatorio = await exportar({ diretorio: m.diretorio, id: m.c.id, comTexto: true })
  assert.doesNotMatch(JSON.stringify(relatorio) + markdown(relatorio), /zxq|qjy|wvk|leituras|desfechos/)
})
