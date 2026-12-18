'use strict'

// Executor real da BENCH.01, só offline: a rede é uma resposta local dentro da ponte, a chave é falsa e o endereço do
// OpenRouter é trocado por exemplo.test. Nenhum teste sai da máquina.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { temporario } = require('./temporario')
const x = require('../avaliacao/bench01-executor')
const b = require('../avaliacao/bench01')
const r3 = require('../avaliacao/r3')
const dados = require('../dados/avaliacao/bench01-candidatos.json')

const sha256 = v => createHash('sha256').update(v).digest('hex')
const ler = arquivo => fs.existsSync(arquivo)
  ? fs.readFileSync(arquivo, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const lista = b.validarCandidatos()
const agora = '2026-12-25T10:00:00Z'
const chave = 'chave-falsa-de-teste'
const env = { LIMIAR_OPENROUTER_KEY: chave, LIMIAR_OPENROUTER_URL: 'https://exemplo.test/api/v1' }
const codigoLimpo = () => ({ commit: 'teste', sujos: [], divergentes: [], modulos: {}, node: process.version })
const provedores = Object.fromEntries(lista.map(c => [c.modelo, c.provedor]))
const limitesAprovados = dados.limites

// Catálogo sintético com o endpoint aprovado de cada candidato, como o OpenRouter o publica. `mudar` altera um.
function catalogo(mudar = {}, data = agora) {
  return async modelo => {
    const c = lista.find(y => y.modelo === modelo)
    const e = { name: c.provedor + ' | ' + c.versaoModelo, model_id: c.modelo, tag: c.endpoint,
      provider_name: c.provedor, status: 0, uptime_last_1d: 100, context_length: c.contexto,
      max_prompt_tokens: c.entradaMaxima, max_completion_tokens: c.saidaMaxima, quantization: c.quantizacao,
      service_tier: c.nivel === 'padrao' ? null : c.nivel, pricing: c.tarifa.catalogo,
      supported_parameters: ['structured_outputs', 'response_format', 'max_tokens', 'reasoning', 'reasoning_effort'] }
    const endpoints = mudar[c.id] ? mudar[c.id](e) : [e]
    return { bytes: Buffer.from(JSON.stringify({ data: { id: modelo, endpoints } })), data }
  }
}

async function rodar(t, { fase = 'treino', modos = {}, mudar, dataCatalogo, extra = {} } = {}) {
  const { diretorio } = await temporario(t)
  // Rede real proibida na thread principal durante o teste.
  const original = globalThis.fetch
  globalThis.fetch = () => { throw new Error('rede real na thread principal') }
  t.after(() => { globalThis.fetch = original })
  const destino = path.join(diretorio, 'rodada')
  const teto = limitesAprovados.porRodada[fase]
  const r = await x.executar({ fase, destino, teto, permitido: diretorio, env, codigo: codigoLimpo,
    hoje: () => new Date(agora), obter: catalogo(mudar, dataCatalogo),
    ponte: o => x.criarPonte({ ...o, preparar: path.join(__dirname, 'bench01-rede-falsa.js'),
      cenario: { modos, provedores } }), ...extra })
  return { ...r, destino, linhas: ler(path.join(destino, 'resultados.jsonl')),
    eventos: ler(path.join(destino, 'eventos.jsonl')), diario: ler(path.join(destino, 'diario.jsonl')) }
}

test('executor: treino completo pelo adaptador real, sem fallback, com caixa e registro dos envios', async t => {
  const r = await rodar(t)
  assert.equal(r.completo, true)
  assert.equal(r.interrupcao, null)
  assert.equal(r.linhas.length, 60)
  assert.ok(r.linhas.every(l => l.status === 'OK' && l.liquidacao === 'confirmada' && l.custo > 0))
  assert.ok(r.caixa.comprometido > 0 && r.caixa.comprometido < 1)
  const envios = r.eventos.filter(e => e.tipo === 'envio')
  assert.equal(envios.length, 60)
  for (const e of envios) {
    const corpo = JSON.parse(e.corpo)
    const c = lista.find(y => y.id === e.candidato)
    assert.equal(e.url, 'https://exemplo.test/api/v1/chat/completions')
    assert.equal(corpo.model, c.modelo)
    assert.deepEqual(corpo.provider.only, [c.endpoint])
    assert.deepEqual([corpo.provider.allow_fallbacks, corpo.provider.require_parameters], [false, true])
    assert.deepEqual(corpo.provider.max_price, { prompt: c.precos.entrada * 1e6, completion: c.precos.saida * 1e6,
      request: c.precos.requisicao })
    assert.equal(corpo.max_tokens, c.saida)
    assert.deepEqual(corpo.reasoning, c.esforco ? { effort: c.esforco } : undefined)
    assert.equal(corpo.response_format.json_schema.strict, true)
    assert.ok(corpo.plugins.every(p => p.enabled === false))
  }
  const retornos = r.eventos.filter(e => e.tipo === 'retorno')
  assert.ok(retornos.every(e => e.provedor === lista.find(y => y.id === e.candidato).provedor))
  assert.deepEqual([r.fallback, r.semFornecedor], [null, 0])
  // A chave nunca chega a disco.
  for (const arquivo of fs.readdirSync(r.destino, { recursive: true })) {
    const alvo = path.join(r.destino, arquivo)
    if (fs.statSync(alvo).isFile()) assert.ok(!fs.readFileSync(alvo, 'utf8').includes(chave), arquivo)
  }
  const manifesto = JSON.parse(fs.readFileSync(path.join(r.destino, 'execucao.json'), 'utf8'))
  assert.deepEqual([manifesto.matriz, manifesto.teto, manifesto.limites.porRodada], [x.matrizAprovada, 1, 1])
  assert.ok(fs.existsSync(path.join(r.destino, 'relatorio.md')) && fs.existsSync(path.join(r.destino, 'resumo.json')))
})

test('executor: saída fora do esquema fica gravada; truncamento é cobrado e vira pendência', async t => {
  const r = await rodar(t, { modos: { [lista[0].modelo]: 'esquema', [lista[1].modelo]: 'truncar' } })
  assert.equal(r.interrupcao, null)
  const c01 = r.linhas.filter(l => l.candidato === 'c01')
  assert.ok(c01.length === 5 && c01.every(l => l.status === 'INVALID' && l.origem === 'modelo'))
  assert.ok(c01.every(l => JSON.stringify(l.saida) === '{"primeiro":null}' && l.liquidacao === 'confirmada'))
  const c02 = r.linhas.filter(l => l.candidato === 'c02')
  assert.ok(c02.every(l => l.origem === 'truncamento' && l.termino === 'limite' && l.custo > 0))
})

test('executor: erro do provedor fica sem recibo e encerra a rodada; nada é reenviado', async t => {
  const alvo = lista[4]
  const r = await rodar(t, { modos: { [alvo.modelo]: 'erro' } })
  assert.equal(r.completo, false)
  assert.match(r.interrupcao, /Ausência de recibo/)
  const ultima = r.linhas.at(-1)
  assert.deepEqual([ultima.candidato, ultima.status, ultima.origem, ultima.liquidacao], [alvo.id, 'PROVIDER',
    'provedor', 'sem_recibo'])
  assert.equal(r.eventos.filter(e => e.tipo === 'envio').length, r.linhas.length)
})

test('executor: retorno de outro fornecedor é fallback; nenhum pedido sai depois dele', async t => {
  const alvo = lista[2]
  const r = await rodar(t, { modos: { [alvo.modelo]: 'fallback' } })
  assert.equal(r.completo, false)
  assert.match(r.fallback, new RegExp('-' + alvo.id + '-'))
  const envios = r.eventos.filter(e => e.tipo === 'envio')
  const recusas = r.eventos.filter(e => e.tipo === 'recusa_local')
  assert.equal(recusas.length, 1)
  assert.equal(envios.length, r.linhas.length - 1)
  assert.ok(r.eventos.some(e => e.tipo === 'fallback' && e.recebido === 'Outro Fornecedor'))
})

test('catálogo: tarifa, versão, fornecedor ou endpoint diferentes bloqueiam antes de qualquer envio', async t => {
  const mudar = {
    c03: e => [{ ...e, pricing: { ...e.pricing, completion: '0.000001' } }],
    c05: e => [{ ...e, name: 'OpenAI | outra-versao' }],
    c08: e => [{ ...e, provider_name: 'Outro' }],
    c10: () => [],
    c12: e => [{ ...e, supported_parameters: ['response_format', 'max_tokens'] }]
  }
  const { diretorio } = await temporario(t)
  await assert.rejects(rodar(t, { mudar }), erro => {
    const partes = Object.fromEntries(erro.message.split(' | ').map(p => [p.match(/c\d{2}/)?.[0], p]))
    const esperado = { c03: 'tarifa saida', c05: 'versão do modelo', c08: 'fornecedor',
      c10: 'endpoint aprovado ausente',
      c12: 'sem structured_outputs' }
    assert.deepEqual(Object.keys(partes).sort(), Object.keys(esperado))
    for (const [id, trecho] of Object.entries(esperado)) assert.ok(partes[id].includes(trecho), id)
    assert.match(erro.message, /Nada foi enviado/)
    return true
  })
  assert.ok(diretorio)
  // Outro endpoint preferível não bloqueia: o aprovado é mantido; disponibilidade baixa só avisa.
  const c = lista.find(y => y.id === 'c09')
  const outro = e => [e, { ...e, tag: 'google-vertex/global', provider_name: 'Google', service_tier: null }]
  const item = x.conferirCandidato(c, await catalogo({ c09: outro })(c.modelo), 8000)
  assert.deepEqual(item.divergencias, [])
  const baixa = e => [{ ...e, uptime_last_1d: 80 }]
  const aviso = x.conferirCandidato(c, await catalogo({ c09: baixa })(c.modelo), 8000)
  assert.deepEqual([aviso.divergencias, aviso.avisos], [[], ['disponibilidade de 80% no último dia']])
})

test('catálogo: cópia nova renova a validade; cópia velha demais bloqueia a rodada', async t => {
  await assert.rejects(rodar(t, { dataCatalogo: '2026-12-22T09:00:00Z' }), /cotação vencida/)
})

test('preparação: matriz, teto, limites, pasta, código, chave e fases são conferidos antes do catálogo', async t => {
  const { diretorio } = await temporario(t)
  const base = { fase: 'treino', destino: path.join(diretorio, 'r'), teto: 1, permitido: diretorio, env,
    codigo: codigoLimpo, obter: catalogo(), hoje: () => new Date(agora),
    ponte: () => { throw new Error('ponte não deveria abrir') } }
  const falha = (extra, re) => assert.rejects(x.executar({ ...base, ...extra }), re)
  await falha({ teto: 2 }, /--teto 1/)
  await falha({ teto: undefined }, /--teto 1/)
  await falha({ limiteRodada: 2 }, /só pode baixar/)
  await falha({ fase: 'final' }, /Fase desconhecida/)
  await falha({ candidatos: ['c01'] }, /doze candidatos/)
  await falha({ fase: 'confirmacao', teto: 1.25 }, /finalistas/)
  await falha({ fase: 'confirmacao', teto: 1.25, candidatos: ['c01', 'c02', 'c03', 'c04'] }, /finalistas/)
  await falha({ fase: 'confirmacao', teto: 1.25, candidatos: ['c10'] }, /--bateria/)
  await falha({ destino: 'fora' }, /data\/ai_lab/)
  await falha({ retomar: true }, /Nada a retomar/)
  await falha({ codigo: () => ({ ...codigoLimpo(), sujos: [' M x.js'] }) }, /sem commit/)
  await falha({ codigo: () => ({ ...codigoLimpo(), divergentes: ['x.js'] }) }, /diferentes do commit/)
  await falha({ env: {} }, /Chave ausente/)
  const outros = { ...dados, limites: { ...dados.limites, porChamada: 0.03 } }
  await falha({ dados: outros }, /Matriz divergente/)
  // Limite baixado na confirmação é aceito só com o teto igual a ele.
  await falha({ fase: 'triagem', limiteRodada: 0.6, teto: 1 }, /--teto 0.6/)
})

test('retomada: só com --retomar e a mesma rodada; operação registrada não é reenviada', async t => {
  const r = await rodar(t, { modos: { [lista[6].modelo]: 'erro' } })
  assert.equal(r.completo, false)
  const base = { fase: 'treino', destino: r.destino, teto: 1, permitido: path.dirname(r.destino), env,
    codigo: codigoLimpo, obter: catalogo(), hoje: () => new Date(agora),
    ponte: o => x.criarPonte({ ...o, preparar: path.join(__dirname, 'bench01-rede-falsa.js'),
      cenario: { provedores } }) }
  await assert.rejects(x.executar(base), /--retomar/)
  await assert.rejects(x.executar({ ...base, retomar: true, limiteRodada: 0.5, teto: 0.5 }), /mesma fase/)
  // A ausência de recibo segue bloqueando a caixa: nada sai na retomada.
  const s = await x.executar({ ...base, retomar: true })
  assert.match(s.interrupcao ?? '', /bloqueio/)
  const envios = ler(path.join(r.destino, 'eventos.jsonl')).filter(e => e.tipo === 'envio')
  assert.equal(envios.length, r.eventos.filter(e => e.tipo === 'envio').length)
})

test('confirmação: finalistas escolhidos, bateria por hash, teto 1,25 e casos da bateria', async t => {
  const { diretorio } = await temporario(t)
  const marcas = Object.keys(b.cobertura)
  const pronta = { versao: 'bench01-confirmacao', semente: r3.acervo.semente,
    casos: r3.acervo.casos.map((c, i) => ({ ...c, id: 'B' + String(i).padStart(2, '0'),
      frase: 'Sintético ' + i + ': ' + c.frase, cobertura: [marcas[i % 8]],
      leituras: c.leituras.map(l => ({ ...l, etapas: l.etapas.map(p => ({ condicao: false, ...p })) })),
      efeitos: c.efeitos.map(e => ({ ...e, rolagens: e.rolagens.map(k => ({ chave: k, quantidade: 1, lados: 20 })) }))
    })) }
  const bateria = path.join(diretorio, 'bateria.json')
  fs.writeFileSync(bateria, JSON.stringify(pronta))
  const hashBateria = sha256(fs.readFileSync(bateria))
  const r = await rodar(t, { fase: 'confirmacao', extra: { candidatos: ['c10', 'c12', 'c11'], bateria, hashBateria } })
  assert.equal(r.linhas.length, 96)
  assert.equal(r.interrupcao, null)
  assert.ok(r.caixa.comprometido < 1.25)
  assert.deepEqual([...new Set(r.linhas.map(l => l.caso))].length, 16)
  const manifesto = JSON.parse(fs.readFileSync(path.join(r.destino, 'execucao.json'), 'utf8'))
  assert.deepEqual([manifesto.bateria, manifesto.teto], [hashBateria, 1.25])
})

test('sem caminho pago fora do executor: bench01.js segue offline e o executor não lê a chave em disco', () => {
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'avaliacao', 'bench01-executor.js'), 'utf8')
  assert.doesNotMatch(fonte, /readFileSync\([^)]*\.env|console\.\w+\([^)]*LIMIAR_OPENROUTER_KEY/)
  assert.equal(x.tempoChamada, 45000)
})
