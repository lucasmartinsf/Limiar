'use strict'

// ALPHA.INT.01. O caminho real do OpenRouter (adaptador, gateway, reserva e recibo) com um fetch falso: nenhuma rede,
// nenhuma chave real, nenhuma inferência. As respostas vêm do roteiro fechado do MockProvider no formato R3.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { temporario } = require('./temporario')
const { abrir } = require('../servidor/alpha/disco')
const { configurar, consultar } = require('../servidor/alpha/orcamento')
const { servico } = require('../servidor/alpha/sessoes')
const { montar, entradaMaxima } = require('../servidor/alpha/ordem')
const { classificar } = require('../servidor/alpha/falhas')
const { classificarFalha } = require('../avaliacao/bench01-executor')
const exemplos = require('../servidor/exemplos')

const novo = (perfil = 'nucleo-05r3') => ({ operacao: randomUUID(), perfil, autorizar: true, revisao: 0, versao: 0 })
const pedido = (c, dados) => ({ operacao: randomUUID(), revisao: c.revisao, versao: c.versao, ...dados })
const texto = (j, c, t) => j.executar(c.id, 'texto', pedido(c, { texto: t }))
const aprovar = (j, c) => j.executar(c.id, 'aprovar', pedido(c, { proposta: c.pendente.id }))

// Catálogo sintético no formato de /models/<id>/endpoints, com a tarifa de c05 cotada em 18/12/2026.
function catalogo(modelo = 'openai/gpt-6-luna', ajuste = {}) {
  return {
    data: {
      id: modelo, endpoints: [
        { tag: 'openai', status: 0, pricing: { prompt: '0.00000005', completion: '0.00000025' } },
        {
          tag: 'openai/flex', status: 0, context_length: 1050000, max_prompt_tokens: 922000,
          max_completion_tokens: 128000, supported_reasoning_efforts: ['low', 'medium', 'high'],
          supported_parameters: ['structured_outputs', 'response_format', 'max_tokens', 'reasoning',
            'reasoning_effort'],
          pricing: {
            prompt: '0.00000005', completion: '0.00000025', web_search: '0.01', input_cache_read: '0.000000005',
            input_cache_write: '0.0000000625', discount: 0,
            overrides: [{ min_prompt_tokens: 272000, prompt: '0.0000001', completion: '0.000000375' }]
          },
          ...ajuste
        }
      ]
    }
  }
}

const ordem = (modelo, extra = {}) => ({
  ...montar({ catalogo: catalogo(modelo), modelo, tetoUSD: 1, chamadas: 20, id: 'teste-' + randomUUID().slice(0, 8) })
    .ordem, ...extra
})

// Respostas do falso OpenRouter, uma por chamada, na ordem; sem roteiro, a resposta certa do MockProvider.
function provedor(t, roteiro = []) {
  const corpos = []
  const anterior = process.env.LIMIAR_OPENROUTER_KEY
  process.env.LIMIAR_OPENROUTER_KEY = 'sk-falsa-de-teste'
  t.after(() => {
    if (anterior === undefined) delete process.env.LIMIAR_OPENROUTER_KEY
    else process.env.LIMIAR_OPENROUTER_KEY = anterior
  })
  const resposta = (status, corpo) => new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), { status })
  const fetch = t.mock.method(globalThis, 'fetch', async (url, opcoes) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions')
    const corpo = JSON.parse(opcoes.body)
    corpos.push({ corpo, chave: opcoes.headers.Authorization })
    const { contexto, texto: frase } = JSON.parse(corpo.messages[1].content)
    const certo = exemplos(frase, 'nucleo-05r3', contexto)
    const uso = { prompt_tokens: 1800, completion_tokens: 90, total_tokens: 1890, cost: 0.00011,
      completion_tokens_details: { reasoning_tokens: 40 }, prompt_tokens_details: { cached_tokens: 0 } }
    const ok = (conteudo, fim = 'stop') => resposta(200, {
      model: corpo.model + '-20260922', usage: uso, choices: [{ finish_reason: fim, message: { content: conteudo } }]
    })
    const modo = roteiro.shift() ?? 'certo'
    if (modo === 'certo') return ok(JSON.stringify(certo))
    if (modo === 'invalido') return ok('{"primeiro": "talvez"}')
    if (modo === 'truncado') return ok('{"primeiro": {"acao": "fal', 'length')
    if (modo === 'rede') throw new TypeError('fetch failed')
    if (modo === 'lento') {
      return new Promise((_, rejeitar) => opcoes.signal.addEventListener('abort', () => rejeitar(Error('abortado'))))
    }
    // Revisão GPT de 7e2918a: o corpo do 401 só termina, com erro, depois do corte de 45 s.
    if (modo === 'lento401') {
      const corpo = new ReadableStream({ start(c) {
        opcoes.signal.addEventListener('abort', () => setImmediate(() => c.error(Error('abortado'))))
      } })
      return new Response(corpo, { status: 401 })
    }
    // Revisão GPT do PR #24: 401 com código 429, 503 com uso e 503 com corpo nulo não são falhas seguras.
    if (modo === '401c429') return resposta(401, { error: { code: 429, message: 'Rate limited' } })
    if (modo === '503uso') return resposta(503, { error: { code: 503, message: 'down' }, usage: { prompt_tokens: 9 } })
    if (modo === '503nulo') return resposta(503, 'null')
    if (modo === '500outro') {
      return resposta(500, { error: { code: 500, message: 'x', metadata: { provider_name: 'Azure' } } })
    }
    const http = { 429: 429, 500: 500, 503: 503, 401: 401 }[modo]
    return resposta(http, { error: { code: http, message: 'simulado' } })
  })
  return { corpos, fetch }
}

async function sessao(t, politica) {
  politica.vigente = () => true
  const pasta = await temporario()
  const d = abrir(pasta.diretorio)
  t.after(async () => {
    d.fechar()
    await pasta.remover()
  })
  const j = servico(d, politica)
  return { d, j, c: await j.criar(novo()) }
}

test('GPT-6 Luna: linguagem natural até a consequência, pelo adaptador real e com a configuração validada', async t => {
  const { corpos } = provedor(t)
  const politica = configurar('openrouter', ordem('openai/gpt-6-luna'))
  assert.deepEqual(politica.opcoes.map(o => [o.contrato, o.raciocinio, o.saida, o.papel]),
    [['nucleo-05r3', 'low', 2048, 'principal']])
  const { j, c, d } = await sessao(t, politica)
  await assert.rejects(j.criar(novo('nucleo-05r2')), /configuracao_invalida/)

  // A interpretação só produz uma prévia: nada muda até a confirmação.
  const oi = await texto(j, c, 'Oi, Nara!')
  assert.equal(oi.pendente.tipo, 'falar')
  assert.equal(oi.pendente.alvo, 'Nara')
  assert.equal(oi.revisao, c.revisao)
  assert.equal(oi.chat.length, c.chat.length)
  const conversa = await aprovar(j, oi)
  assert.equal(conversa.revisao, c.revisao + 1)
  assert.ok(conversa.chat.at(-1).texto.length > 0)

  // Pagamento: o modelo nunca aceita; os termos, o aceite literal e o débito são do servidor e de quem joga.
  const termos = await aprovar(j, await texto(j, conversa, 'Pago a Nara e atravesso.'))
  assert.equal(termos.personagem.moedas, c.personagem.moedas)
  assert.equal(termos.proposta.total, 2)
  const aceite = await texto(j, termos, 'sim')
  assert.equal(aceite.pendente.pagamento, true)
  const pago = await aprovar(j, aceite)
  assert.equal(pago.personagem.moedas, c.personagem.moedas - 2)
  assert.equal(pago.personagem.local, 'portao')
  const patio = await aprovar(j, pago)
  assert.equal(patio.personagem.local, 'patio')

  // Duas inferências; o aceite literal não chama o modelo.
  assert.equal(corpos.length, 2)
  for (const { corpo, chave } of corpos) {
    assert.equal(corpo.model, 'openai/gpt-6-luna')
    assert.deepEqual(corpo.reasoning, { effort: 'low' })
    assert.equal(corpo.max_tokens, 2048)
    assert.deepEqual(corpo.provider.only, ['openai/flex'])
    assert.equal(corpo.provider.allow_fallbacks, false)
    assert.equal(corpo.provider.require_parameters, true)
    assert.equal(corpo.response_format.json_schema.strict, true)
    assert.equal(chave, 'Bearer sk-falsa-de-teste')
    assert.doesNotMatch(JSON.stringify(corpo), /semente|autorizacao|tetoUSD|sk-falsa/)
  }
  const tel = patio.telemetria
  assert.deepEqual([tel.chamadas, tel.ok, tel.falhas, tel.retido], [2, 2, {}, 0])
  assert.deepEqual(tel.tokens, { entrada: 3600, saida: 180, raciocinio: 80 })
  assert.equal(tel.custo, 0.00022)
  assert.deepEqual(tel.modelos, ['openai/gpt-6-luna-20260922'])
  assert.equal(patio.orcamento.saldo, 1 - 0.00022)
  assert.equal(patio.ultima.modeloReal, 'openai/gpt-6-luna-20260922')
  assert.doesNotMatch(JSON.stringify(d.ler(c.id).tentativas), /Nara|sk-falsa|content|messages/)
})

test('GPT-5.1 só como alternativa da ordem; outros modelos e endpoints recusados', async t => {
  const { corpos } = provedor(t)
  const politica = configurar('openrouter', ordem('openai/gpt-5.1'))
  assert.equal(politica.opcoes[0].papel, 'alternativo')
  const { j, c } = await sessao(t, politica)
  assert.equal((await texto(j, c, 'Oi, Nara!')).pendente.tipo, 'falar')
  assert.equal(corpos[0].corpo.model, 'openai/gpt-5.1')
  assert.throws(() => configurar('openrouter', ordem('openai/gpt-5.1', { modelo: 'qwen/qwen4-35b-a3b' })), /Rota/)
  assert.throws(() => montar({ catalogo: catalogo('openai/gpt-6-luna'), modelo: 'openai/gpt-5.4-mini',
    tetoUSD: 1, chamadas: 1 }), /outro modelo/)
  const sem = catalogo()
  sem.data.endpoints.pop()
  assert.throws(() => montar({ catalogo: sem, tetoUSD: 1, chamadas: 1 }), /ausente/)
})

test('ordem: tarifa inteira, sobreposição inalcançável, categorias e validade conferidas', () => {
  assert.ok(entradaMaxima < 30000)
  const { ordem: o, perfil } = montar({ catalogo: catalogo(), tetoUSD: 0.2, chamadas: 50, horas: 6, agora: 1000 })
  assert.deepEqual(o.endpoint.pricing, { prompt: 5e-8, completion: 2.5e-7, input_cache_read: 5e-9,
    input_cache_write: 6.25e-8, internal_reasoning: 2.5e-7, request: 0 })
  assert.equal(o.expira - o.emitida, 6 * 3600000)
  assert.match(o.id, /^[a-z0-9-]{8,64}$/)
  assert.ok(perfil.reserva > 0 && perfil.reserva < 0.1e9)
  const recusa = (ajuste, motivo, extra = {}) => assert.throws(() => montar({ catalogo: catalogo(undefined, ajuste),
    tetoUSD: 1, chamadas: 1, ...extra }), motivo)
  recusa({ pricing: { prompt: '0.0000001', completion: '0.000001', overrides: [{ min_prompt_tokens: 1000,
    prompt: '1' }] } }, /alcançável/)
  recusa({ pricing: { prompt: '0.0000001', completion: '0.000001', thinking_bonus: '1' } }, /desconhecida/)
  recusa({ pricing: { prompt: 'grátis', completion: '0.000001' } }, /ilegível/)
  recusa({ status: 1 }, /indisponível/)
  recusa({ supported_parameters: ['structured_outputs'] }, /Endpoint sem/)
  recusa({}, /Validade/, { horas: 48 })
})

test('falhas operacionais seguras, respostas inválidas e truncamento não mudam a campanha', async t => {
  const roteiro = ['429', 'invalido', 'truncado', '500', 'certo', '429', '503', '500']
  const { fetch } = provedor(t, roteiro)
  const { j, c, d } = await sessao(t, configurar('openrouter', ordem('openai/gpt-6-luna')))
  const reserva = c.orcamento.reserva
  let v = c
  const esperado = [
    ['RATE_LIMIT', 429, /HTTP 429/], ['INVALID', 200, /inválida/], ['TRUNCADO', 200, /truncada/],
    ['PROVIDER_5XX', 500, /HTTP 5xx/]
  ]
  for (const [falha, http, mensagem] of esperado) {
    const save = d.ler(c.id).save
    const r = await texto(j, v, 'Oi, Nara!')
    const registro = d.ler(c.id).tentativas.at(-1)
    assert.equal(registro.falha ?? registro.status, falha)
    assert.equal(registro.http, http)
    assert.equal(Boolean(registro.operacional), http !== 200)
    assert.equal(registro.custo, http !== 200 ? null : 110000)
    assert.equal(r.ultima.status, falha)
    assert.match(r.erroAlpha, mensagem)
    assert.match(r.erroAlpha, /Nada mudou/)
    assert.equal(r.pendente, null)
    assert.equal(r.revisao, c.revisao)
    assert.equal(d.ler(c.id).save, save)
    assert.equal(r.orcamento.bloqueio, null)
    v = r
  }
  // Uma resposta certa depois das falhas: a sessão se recupera sem retry automático.
  const certo = await texto(j, v, 'Oi, Nara!')
  assert.equal(certo.pendente.tipo, 'falar')
  v = await j.executar(c.id, 'cancelar', pedido(certo, { proposta: certo.pendente.id }))
  for (let i = 0; i < 3; i++) v = await texto(j, v, 'Oi, Nara!')
  assert.equal(v.orcamento.bloqueio, 'Falhas operacionais seguidas')
  const bloqueada = await texto(j, v, 'Oi, Nara!')
  assert.equal(bloqueada.erroAlpha, 'Falhas operacionais seguidas')
  assert.equal(fetch.mock.callCount(), 8)
  const tel = bloqueada.telemetria
  assert.deepEqual(tel.falhas, { RATE_LIMIT: 2, PROVIDER_5XX: 3, INVALID: 1, TRUNCADO: 1 })
  assert.equal(tel.ok, 1)
  assert.equal(tel.chamadas, 8)
  assert.equal(tel.retido, Number((5 * reserva).toFixed(9)))
  assert.equal(bloqueada.orcamento.saldo, Number((1 - 5 * reserva - 3 * 0.00011).toFixed(9)))
})

test('tempo esgotado comprovado: um envio, nenhum retorno e o corte de 45 s', async t => {
  const { fetch } = provedor(t, ['lento', 'certo'])
  const { j, c, d } = await sessao(t, configurar('openrouter', ordem('openai/gpt-6-luna')))
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const espera = texto(j, c, 'Oi, Nara!')
  while (!fetch.mock.callCount()) await new Promise(setImmediate)
  t.mock.timers.tick(45000)
  const r = await espera
  const registro = d.ler(c.id).tentativas.at(-1)
  assert.deepEqual([registro.status, registro.falha, registro.operacional, registro.custo], ['TIMEOUT', 'TIMEOUT',
    true, null])
  assert.match(r.erroAlpha, /não respondeu/)
  assert.equal(r.orcamento.bloqueio, null)
  assert.equal(r.revisao, c.revisao)
  t.mock.timers.reset()
  assert.equal((await texto(j, r, 'Oi, Nara!')).pendente.tipo, 'falar')
})

test('HTTP 401 com corpo atrasado até o corte de 45 s não vira tempo esgotado', async t => {
  const { fetch } = provedor(t, ['lento401'])
  const { j, c, d } = await sessao(t, configurar('openrouter', ordem('openai/gpt-6-luna')))
  const save = d.ler(c.id).save
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const espera = texto(j, c, 'Oi, Nara!')
  while (!fetch.mock.callCount()) await new Promise(setImmediate)
  for (let i = 0; i < 5; i++) await new Promise(setImmediate)
  t.mock.timers.tick(45000)
  const r = await espera
  const registro = d.ler(c.id).tentativas.at(-1)
  assert.deepEqual([registro.status, registro.http, registro.operacional, registro.custo], ['TIMEOUT', 401, undefined,
    null])
  assert.equal(r.orcamento.bloqueio, 'Reserva sem recibo')
  assert.match(r.erroAlpha, /sem recibo nem classificação segura/)
  assert.deepEqual([r.revisao, r.pendente, d.ler(c.id).save], [c.revisao, null, save])
})

for (const modo of ['401c429', '503uso', '503nulo', '500outro', 'rede']) {
  test('falha sem classificação segura bloqueia e retém a reserva · ' + modo, async t => {
    const { fetch } = provedor(t, [modo])
    const { j, c, d } = await sessao(t, configurar('openrouter', ordem('openai/gpt-6-luna')))
    const save = d.ler(c.id).save
    const r = await texto(j, c, 'Oi, Nara!')
    const registro = d.ler(c.id).tentativas.at(-1)
    assert.equal(registro.custo, null)
    assert.equal(registro.operacional, undefined)
    assert.equal(r.orcamento.bloqueio, 'Reserva sem recibo')
    assert.match(r.erroAlpha, /sem recibo nem classificação segura/)
    assert.equal(r.orcamento.saldo, Number((1 - c.orcamento.reserva).toFixed(9)))
    assert.deepEqual([r.revisao, r.pendente, d.ler(c.id).save], [c.revisao, null, save])
    assert.equal((await texto(j, r, 'Oi, Nara!')).erroAlpha, 'Reserva sem recibo')
    assert.equal(fetch.mock.callCount(), 1)
    assert.doesNotMatch(JSON.stringify(d.ler(c.id)), /Rate limited|prompt_tokens|Azure/)
  })
}

test('classificação da Alpha igual à classificarFalha da BENCH.01.2', () => {
  const envio = { tipo: 'envio' }
  const retorno = (http, corpo) => ({ tipo: 'retorno', http, corpo: typeof corpo === 'string' ? corpo
    : JSON.stringify(corpo) })
  const erro = (code, extra = {}) => ({ error: { code, message: 'm', ...extra } })
  const casos = [
    [[envio], 'TIMEOUT'], [[envio], 'PROVIDER'], [[envio, envio], 'TIMEOUT'], [[], 'TIMEOUT'],
    [[envio, retorno(429, erro(429))], 'PROVIDER'], [[envio, retorno(429, { error: { message: 'm' } })], 'PROVIDER'],
    [[envio, retorno(503, erro(503))], 'PROVIDER'], [[envio, retorno(401, erro(429))], 'PROVIDER'],
    [[envio, retorno(503, { ...erro(503), usage: {} })], 'PROVIDER'], [[envio, retorno(503, 'null')], 'PROVIDER'],
    [[envio, retorno(503, '<html>')], 'PROVIDER'], [[envio, retorno(503, { error: null })], 'PROVIDER'],
    [[envio, retorno(500, erro(500, { metadata: [] }))], 'PROVIDER'],
    [[envio, retorno(500, erro(500, { metadata: { provider_name: 'OpenAI' } }))], 'PROVIDER'],
    [[envio, retorno(500, erro(500, { metadata: { provider_name: 'Azure' } }))], 'PROVIDER'],
    [[envio, retorno(500, erro(500, { metadata: { raw: 'x', billing: 1 } }))], 'PROVIDER'],
    [[envio, retorno(400, erro(400))], 'PROVIDER'], [[envio, retorno(429, erro(429)), retorno(429, erro(429))],
      'PROVIDER']
  ]
  const obtidos = casos.map(([eventos, status]) => classificar(eventos, status))
  assert.deepEqual(obtidos, casos.map(([eventos, mensagem]) => classificarFalha({ eventos, mensagem,
    provedor: 'OpenAI' })))
  assert.deepEqual(obtidos.filter(Boolean), ['TIMEOUT', 'RATE_LIMIT', 'RATE_LIMIT', 'PROVIDER_5XX', 'PROVIDER_5XX'])
})

test('erro de autenticação sem recibo bloqueia; recusa local antes do envio libera a reserva', async t => {
  const { fetch } = provedor(t, ['401'])
  const politica = configurar('openrouter', ordem('openai/gpt-6-luna'))
  const { j, c } = await sessao(t, politica)
  const r = await texto(j, c, 'Oi, Nara!')
  assert.equal(r.orcamento.bloqueio, 'Reserva sem recibo')
  assert.equal(r.revisao, c.revisao)
  assert.equal((await texto(j, r, 'Oi, Nara!')).erroAlpha, 'Reserva sem recibo')
  assert.equal(fetch.mock.callCount(), 1)

  // Contexto acima do limite do intérprete: recusado antes do adaptador, nada enviado, nada cobrado.
  const s = { perfil: politica.opcoes[0], tentativas: [{ operacao: 'x', inicio: Date.now(), reserva: 5, custo: null,
    saldo: 0 }] }
  const visao = { ...c, missoes: [{ id: 'grande', nome: 'x'.repeat(7000) }] }
  assert.equal(await consultar(s, visao, 'Oi, Nara!'), undefined)
  assert.deepEqual([s.tentativas[0].status, s.tentativas[0].custo, s.tentativas[0].saldo], ['CONFIG', 0, 5])
  assert.equal(fetch.mock.callCount(), 1)
})
