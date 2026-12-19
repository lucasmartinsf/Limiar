'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { temporario } = require('./temporario')
const b = require('../avaliacao/bench01')
const { Caixa } = require('../avaliacao/bench01-caixa')
const r3 = require('../avaliacao/r3')
const q = require('../avaliacao/qa02')
const dados = require('../dados/avaliacao/bench01-candidatos.json')

const hoje = new Date('2026-12-18T12:00:00Z')
const semente = r3.acervo.semente
const publico = id => r3.acervo.casos.find(c => c.id === id)
const sha256 = x => createHash('sha256').update(x).digest('hex')
const limites = { porChamada: 0.01, porCandidato: 0.1, porRodada: 1 }
const tarifa = { entrada: 1e-7, saida: 4e-7, cacheLeitura: 1e-7, cacheGravacao: 1e-7, raciocinio: 4e-7, requisicao: 0 }
// Tarifa sintética nos testes de execução: os números não mudam quando a cotação real é renovada.
const lista = () => b.candidatosEnsaio(b.validarCandidatos(), hoje, { sinteticas: true })
const ler = arquivo => fs.existsSync(arquivo)
  ? fs.readFileSync(arquivo, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []

// Executa um plano pequeno no caminho real do jogo, com provedor simulado que conta as chamadas.
async function rodar(t, { ids = ['c01', 'c02'], casos = ['E10', 'E14'], falhas = {}, caixaLimites = limites, pasta,
  candidatos = lista(), corte } = {}) {
  const dir = pasta ?? (await temporario(t)).diretorio
  const mapa = new Map(casos.map(id => [id, publico(id)]))
  const plano = { ...b.planejar('triagem', ids, casos, semente), hoje }
  if (corte) plano.chamadas = plano.chamadas.slice(0, corte)
  const enviados = []
  const base = b.provedorEnsaio(mapa, falhas, { degradacao: () => 0 }) // sem degradação sorteada
  const provedor = (c, chamada, req) => {
    enviados.push(chamada.operacao)
    return base(c, chamada, req)
  }
  const caixa = new Caixa(dir, caixaLimites).abrir()
  try {
    const fim = await b.percorrer(plano, { casos: mapa, candidatos: candidatos.filter(c => ids.includes(c.id)), semente,
      caixa, provedor, pasta: dir, bytes: 7000 })
    return { ...fim, dir, plano, enviados, linhas: ler(path.join(dir, 'resultados.jsonl')), caixa: caixa.resumo() }
  } finally {
    caixa.fechar()
  }
}

// ---------- candidatos e cotação ----------

test('lista v2: doze candidatos em três categorias, todos liberados; c02 substituído com registro; 72 horas', () => {
  const l = b.validarCandidatos()
  assert.equal(l.length, 12)
  const grupos = Object.fromEntries(Object.keys(b.categorias)
    .map(k => [k, l.filter(c => c.categoria === k).map(c => c.id)]))
  assert.deepEqual(grupos, { economica: ['c01', 'c02', 'c03', 'c04'],
    custoBeneficio: ['c05', 'c06', 'c07', 'c08', 'c09'], referencia: ['c10', 'c11', 'c12'] })
  for (const c of l) assert.deepEqual(b.bloqueios(c, hoje), [], c.id)
  const c02 = l[1]
  assert.deepEqual([c02.modelo, c02.endpoint, c02.substituido.modelo, c02.substituido.descartados[0].motivos],
    ['qwen/qwen4-35b-a3b', 'alibaba', 'qwen/qwen3.7-flash', ['sem structured_outputs']])
  const depois = (c, ms) => new Date(Date.parse(c.fonte.data) + 72 * 3600000 + ms)
  assert.ok(l.every(c => !b.bloqueios(c, depois(c, 0)).length))
  assert.ok(l.every(c => b.bloqueios(c, depois(c, 1000)).includes('cotação vencida')))
  assert.throws(() => b.validarCandidatos({ ...dados, candidatos: dados.candidatos.slice(1) }), /doze/)
  const trocar = (campo, valor) => dados.candidatos.map((c, i) => i ? c : { ...c, [campo]: valor })
  assert.throws(() => b.validarCandidatos({ ...dados, candidatos: trocar('contrato', 'nucleo-05r2') }),
    /mesmo contrato/)
  assert.throws(() => b.validarCandidatos({ ...dados, candidatos: trocar('modelo', 'upstage/solar-mini-4-5:batch') }),
    /inválido/)
  assert.throws(() => b.validarCandidatos({ ...dados, candidatos: trocar('justificativa', ' ') }), /justificativa/)
  assert.throws(() => b.validarCandidatos({ ...dados, candidatos: trocar('categoria', 'outra') }), /inválido/)
})

test('bloqueios: preço desconhecido, data vencida, futura ou sem hora bloqueiam; cotação completa e recente libera',
  () => {
    const [c] = b.validarCandidatos()
    assert.deepEqual(b.bloqueios(c, hoje), [])
    assert.deepEqual(b.bloqueios({ ...c, precos: { ...c.precos, raciocinio: null } }, hoje),
      ['preço desconhecido: raciocinio'])
    assert.deepEqual(b.bloqueios(c, new Date('2026-12-22T12:00:00Z')), ['cotação vencida'])
    assert.deepEqual(b.bloqueios(c, new Date('2026-12-18T07:00:00Z')), ['data futura'])
    assert.deepEqual(b.bloqueios({ ...c, fonte: { ...c.fonte, data: '2026-12-18' } }, hoje), ['fonte sem data e hora'])
  })

test('tarifa: sobreposição só se alcançada, horário pela mais cara, cache de 1 h, desconto e componente estranho',
  () => {
    const base = { prompt: '0.0000001', completion: '0.0000005', input_cache_read: '0.00000001',
      input_cache_write: '0.000000125', input_cache_write_1h: '0.0000002', web_search: '0.01', discount: 0.5,
      overrides: [{ min_prompt_tokens: 100000, prompt: '0.0000005', completion: '0.0000025' }] }
    const t = b.tarifar(base, 7761)
    assert.deepEqual(t.precos, { entrada: 1e-7, saida: 5e-7, cacheLeitura: 1e-8, cacheGravacao: 2e-7, raciocinio: 5e-7,
      requisicao: 0 })
    assert.deepEqual(t.outras, { web_search: '0.01' })
    assert.ok(t.avisos.some(a => /não alcançada/.test(a)) && t.avisos.some(a => /desconto de 0.5 ignorado/.test(a)))
    const grande = b.tarifar(base, 200000).precos
    assert.deepEqual([grande.entrada, grande.saida], [5e-7, 2.5e-6])
    const horario = b.tarifar({ prompt: '0.000000176', completion: '0.000000528', overrides: [
      { utc_start: 0, utc_end: 1400, prompt: '0.000000352', completion: '0.000001056' },
      { utc_start: 1400, utc_end: 0, prompt: '0.000000176', completion: '0.000000528' }] }, 7761)
    assert.deepEqual([horario.precos.entrada, horario.precos.saida, horario.precos.cacheLeitura],
      [3.52e-7, 1.056e-6, 3.52e-7])
    assert.match(b.tarifar({ ...base, novidade: '1' }, 7761).motivo, /desconhecido: novidade/)
    assert.match(b.tarifar({ ...base, overrides: [{ quando: 'sempre', prompt: '1' }] }, 7761).motivo, /desconhecida/)
    assert.match(b.tarifar({ prompt: 'x', completion: '1' }, 7761).motivo, /ilegível/)
  })

test('cotação: regras eliminatórias e preferências da política, com motivo de cada descarte', () => {
  const c = b.validarCandidatos().find(x => x.id === 'c05') // openai/gpt-6-luna, low, 2048
  const params = ['structured_outputs', 'response_format', 'max_tokens', 'reasoning', 'reasoning_effort']
  const ep = (tag, extra = {}) => ({ name: 'OpenAI | openai/gpt-6-luna-20260922', model_id: c.modelo, tag,
    provider_name: 'OpenAI', status: 0, service_tier: null, context_length: 400000, max_completion_tokens: 128000,
    uptime_last_1d: 100, quantization: 'unknown', pricing: { prompt: '0.0000001', completion: '0.0000005' },
    supported_parameters: params, ...extra })
  const opcoes = { data: '2026-12-18T07:37:39Z', hash: 'a'.repeat(64), entrada: 7761 }
  const cotar = (endpoints, extra = {}, cand = c) => b.cotar(cand, { id: cand.modelo, endpoints },
    { ...opcoes, ...extra })
  const sem = p => params.filter(x => x !== p)
  const endpoints = [ep('openai'),
    ep('openai/flex', { service_tier: 'flex', pricing: { prompt: '0.00000005', completion: '0.00000025' } }),
    ep('azure', { provider_name: 'Azure', supported_parameters: sem('max_tokens') }),
    ep('terceiro', { provider_name: 'Outro', pricing: { prompt: '0.00000001', completion: '0.00000002' } }),
    ep('lento', { provider_name: 'Outro', supported_parameters: sem('reasoning_effort') }),
    ep('fora', { status: -5 }), ep('curto', { max_completion_tokens: 1024 })]
  // O padrão do autor tem tag ambígua; sobra o flex do autor, que vence o terceiro mais barato.
  const r = cotar(endpoints)
  assert.deepEqual([r.endpoint, r.nivel, r.provedor, r.versaoModelo],
    ['openai/flex', 'flex', 'OpenAI', 'openai/gpt-6-luna-20260922'])
  assert.deepEqual(Object.fromEntries(r.cotacao.descartados.map(d => [d.tag, d.motivos])), {
    openai: ['tag ambígua: a restrição por tag alcançaria outra variante'], azure: ['sem max_tokens'],
    lento: ['sem controle de esforço de raciocínio'], fora: ['indisponível (status -5)'],
    curto: ['saída máxima abaixo da pedida'] })
  assert.deepEqual(r.cotacao.aptos.map(a => a.tag), ['openai/flex', 'terceiro'])
  // Disponibilidade abaixo de 95% no último dia perde para quem está disponível, mesmo sendo do autor.
  const instavel = endpoints.map(e => e.tag === 'openai/flex' ? { ...e, uptime_last_1d: 81.6 } : e)
  assert.equal(cotar(instavel).endpoint, 'terceiro')
  // Empate de autor, nível e custo: ZDR sem retenção vence ZDR com retenção, que vence fora da lista.
  const gemeos = [ep('a/x'), ep('b/x'), ep('c/x')]
  const zdr = [{ model_id: c.modelo, tag: 'b/x', safety_retention: true },
    { model_id: c.modelo, tag: 'c/x', safety_retention: false }]
  const z = cotar(gemeos, { zdr })
  assert.deepEqual(z.cotacao.aptos.map(a => a.tag), ['c/x', 'b/x', 'a/x'])
  assert.deepEqual(z.retencao, { zdr: true, retencaoSeguranca: false, politica: null, termos: null, sede: null })
  // Quantização mínima: abaixo dela, ou desconhecida fora do fornecedor do autor, sai; desconhecida no autor fica.
  const quant = cotar([ep('q/int4', { quantization: 'int4', provider_name: 'Outro' }),
    ep('q/desconhecida', { provider_name: 'Outro' }), ep('q/autor')], {}, { ...c, precisaoMinima: 'fp8' })
  assert.equal(quant.endpoint, 'q/autor')
  assert.deepEqual(quant.cotacao.descartados.map(d => d.motivos[0]),
    ['quantização int4 abaixo de fp8', 'quantização desconhecida fora do fornecedor do autor'])
  // Nenhum endpoint com saída estruturada: candidato bloqueado, com o motivo.
  const nada = cotar([ep('alibaba', { supported_parameters: sem('structured_outputs') })])
  assert.deepEqual([nada.endpoint, nada.saidaEstruturada, nada.precos.entrada], [null, false, null])
  assert.ok(b.bloqueios(nada, hoje).includes('nenhum endpoint compatível no catálogo'))
  assert.throws(() => b.cotar(c, { id: 'outro/modelo', endpoints }, opcoes), /outro modelo/)
  assert.throws(() => cotar(endpoints, { data: '2026-12-18' }), /data e hora/)
})

test('tarifas: cópia local do catálogo cota candidato e alternativa, com hora da consulta e hash dos bytes',
  async t => {
    const { diretorio } = await temporario(t)
    fs.mkdirSync(path.join(diretorio, 'alternativas'))
    const gravar = (nome, valor) => {
      fs.writeFileSync(path.join(diretorio, nome), JSON.stringify(valor))
      return sha256(fs.readFileSync(path.join(diretorio, nome)))
    }
    const ep = (model, tag, provedor) => ({ name: provedor + ' | ' + model + '-20261201', model_id: model, tag,
      provider_name: provedor, status: 0, context_length: 65536, max_completion_tokens: 8192, uptime_last_1d: 100,
      quantization: 'unknown', pricing: { prompt: '0.0000001', completion: '0.0000004' },
      supported_parameters: ['structured_outputs', 'response_format', 'max_tokens', 'reasoning', 'reasoning_effort'] })
    const h1 = gravar('upstage_solar-mini-4-5.json', { data: { id: 'upstage/solar-mini-4-5',
      endpoints: [ep('upstage/solar-mini-4-5', 'upstage/zdr', 'Upstage')] } })
    gravar('consulta.json', { data: '2026-12-18T10:00:00Z' })
    gravar('zdr.json', { data: [{ model_id: 'upstage/solar-mini-4-5', tag: 'upstage/zdr', safety_retention: false }] })
    gravar('provedores.json', { data: [{ slug: 'upstage', privacy_policy_url: 'https://exemplo.test/privacidade',
      headquarters: 'KR' }] })
    gravar('alternativas/qwen_qwen4-35b-a3b.json', { data: { id: 'qwen/qwen4-35b-a3b',
      endpoints: [ep('qwen/qwen4-35b-a3b', 'alibaba', 'Alibaba')] } })
    gravar('alternativas/consulta.json', { data: '2026-12-18T10:05:00Z' })
    const r = await b.cotarPasta(diretorio)
    const [c01, c02, c03] = r.candidatos
    assert.deepEqual([c01.endpoint, c01.fonte.data, c01.fonte.hash, c01.retencao.zdr, c01.retencao.sede,
      c01.retencao.politica, c01.versaoModelo], ['upstage/zdr', '2026-12-18T10:00:00Z', h1, true, 'KR',
      'https://exemplo.test/privacidade', 'upstage/solar-mini-4-5-20261201'])
    // Cópia em alternativas/ vale com a hora da própria pasta; o registro da substituição atravessa a cotação.
    assert.deepEqual([c02.endpoint, c02.fonte.data, c02.substituido], ['alibaba', '2026-12-18T10:05:00Z',
      dados.candidatos[1].substituido])
    assert.deepEqual(c03, dados.candidatos[2]) // sem cópia do catálogo, fica como estava
    fs.rmSync(path.join(diretorio, 'consulta.json'))
    await assert.rejects(b.cotarPasta(diretorio), /data e hora/)
  })

test('cenário: alternativa recomendada e cotada entra só no orçamento, sem mudar a lista oficial', () => {
  const l = b.validarCandidatos()
  const cotacao = Object.fromEntries(Object.entries(l[1]).filter(([k]) => ['endpoint', 'nivel', 'saidaEstruturada',
    'contexto', 'entradaMaxima', 'precos', 'fonte'].includes(k)))
  const comAlt = l.map(c => c.id === 'c03' ? { ...c, alternativas: [{ modelo: 'x/y', nome: 'Y', recomendada: true,
    esforco: 'low', saida: 2048, cotacao }] } : c)
  const cen = b.cenario(comAlt, 'c03')
  assert.deepEqual([cen[2].modelo, cen[2].endpoint, comAlt[2].modelo], ['x/y', 'alibaba', 'openai/gpt-oss-120b'])
  assert.deepEqual(b.bloqueios(cen[2], hoje), [])
  assert.deepEqual(cen.filter((c, i) => c !== comAlt[i]).map(c => c.id), ['c03'])
  assert.throws(() => b.cenario(l, 'c01'), /alternativa/)
})

// ---------- matriz ----------

test('matriz: doze candidatos, critérios e avaliador congelados; versão anterior preservada byte a byte', () => {
  assert.equal(b.treino.filter(id => b.triagem.includes(id)).length, 0)
  for (const [m, ids] of Object.entries(b.cobertura)) {
    assert.ok(ids.length && ids.every(id => b.triagem.includes(id)), m)
  }
  assert.ok(b.conferirMatriz())
  const congelada = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'dados', 'avaliacao', 'bench01-matriz.json')))
  assert.equal(congelada.candidatos.length, 12)
  assert.equal(congelada.confirmacao.bateria, null)
  assert.deepEqual(congelada.avaliadores, { r3: 'r3b.2', qa02: 'qa02.2' })
  assert.deepEqual([congelada.governanca.qa02, congelada.governanca.promocaoAutomatica], ['não homologado', false])
  assert.deepEqual(congelada.criterios, JSON.parse(JSON.stringify(b.criterios)))
  assert.deepEqual(Object.values(congelada.categorias).map(x => x.length), [4, 5, 3])
  assert.deepEqual(congelada.limites, dados.limites)
  assert.deepEqual([dados.limites.porChamada, dados.limites.porCandidato, dados.limites.porRodada],
    [0.025, 0.5, { treino: 1, compatibilidade: 0.01, triagem: 1, confirmacao: 1.25 }])
  // Preparação da triagem: c01 e c04 sem esforço, saída 2048; a compatibilidade leva só os dois, num caso do treino.
  assert.deepEqual(congelada.candidatos.filter(c => ['c01', 'c04'].includes(c.id)).map(c => [c.esforco, c.saida]),
    [[null, 2048], [null, 2048]])
  assert.deepEqual([congelada.fases.compatibilidade.candidatos, congelada.fases.compatibilidade.casos,
    congelada.planos.triagem], [['c01', 'c04'], ['E01'],
    'f48149fa98e97a48bd14bd6ae91e124538c868d744f08898fd6a5d4b78587684'])
  const mudou = dados.candidatos.map((c, i) => i ? c : { ...c, esforco: c.esforco ? null : 'low' })
  assert.throws(() => b.conferirMatriz({ ...dados, candidatos: mudou }), /divergente/)
  for (const k of ['candidatos', 'matriz', 'ensaio', 'documento']) {
    const { arquivo, sha256: h } = dados.anterior[k]
    const bytes = fs.readFileSync(path.join(__dirname, '..', arquivo), 'utf8').replace(/\r\n/g, '\n')
    assert.equal(sha256(bytes), h, arquivo)
  }
})

test('plano: determinístico, operações únicas e candidatos em rodízio de posições', () => {
  const ids = dados.candidatos.map(c => c.id)
  const p = b.planejar('triagem', ids, b.triagem, semente)
  assert.equal(p.hash, b.planejar('triagem', [...ids].reverse(), b.triagem, semente).hash)
  assert.equal(p.chamadas.length, 132)
  assert.equal(new Set(p.chamadas.map(c => c.operacao)).size, 132)
  for (const id of ids) {
    const minhas = p.chamadas.filter(c => c.candidato === id)
    assert.deepEqual(minhas.map(c => c.caso).sort(), [...b.triagem].sort())
    const posicoes = minhas.map(c => c.posicao)
    assert.ok(new Set(posicoes).size === 11 && posicoes.length === 11, id)
  }
  assert.notEqual(p.hash, b.planejar('triagem', ids, b.triagem, 'f'.repeat(64)).hash)
  assert.equal(b.planejar('treino', ids, b.treino, semente).chamadas.length, 60)
  const conf = b.planejar('confirmacao', ids.slice(0, 3), [...b.treino, ...b.triagem], semente)
  assert.equal(conf.chamadas.length, 3 * 16 * 2)
  assert.throws(() => b.planejar('confirmacao', ids.slice(0, 4), b.triagem, semente), /Candidatos/)
  assert.throws(() => b.planejar('triagem', [...ids, 'c13'], b.triagem, semente), /Candidatos/)
})

// ---------- custos e limites ----------

test('custos: 288 chamadas, valores por candidato, fase e total, e pendência nomeada sem zero', () => {
  const plano = b.planoCustos(b.validarCandidatos(), 7249, { hoje })
  assert.deepEqual(plano.chamadasPorCandidato, { treino: 5, triagem: 11, confirmacao: 32 })
  assert.deepEqual(Object.values(plano.fases).map(f => f.chamadas), [60, 132, 96])
  assert.equal(plano.total.chamadas, 288)
  assert.deepEqual([plano.parcial, plano.pendentes], [false, []])
  const sem = b.validarCandidatos().map(c => c.id === 'c02' ? { ...c, precos: { ...c.precos, saida: null } } : c)
  const parcial = b.planoCustos(sem, 7249, { hoje })
  assert.deepEqual([parcial.parcial, parcial.pendentes, parcial.candidatos[1].porChamada], [true, ['c02'], null])
  assert.ok(parcial.total.estimativa < plano.total.estimativa)
  for (const c of plano.candidatos) {
    const { estimativa, conservadora, piorCaso } = c.porChamada
    assert.ok(estimativa < conservadora && conservadora < piorCaso, c.id)
    assert.ok(Math.abs(c.porMilChamadas - estimativa * 1000) <= 0.001 * c.porMilChamadas, c.id)
    assert.ok(c.comoFinalista.piorCaso > c.semConfirmacao.piorCaso, c.id)
  }
  assert.ok(plano.total.estimativa < plano.total.conservadora && plano.total.conservadora < plano.total.piorCaso)
  // Pior caso: (7000 + 512) × 1e-7 + 2048 × 4e-7 por chamada com raciocínio.
  assert.equal(b.piorCaso({ id: 'x', saida: 2048, precos: tarifa }, 7000), (7000 + 512) * 1e-7 + 2048 * 4e-7 + 0)
  assert.throws(() => b.piorCaso({ id: 'x', saida: 256, precos: { ...tarifa, requisicao: null } }, 7000), /Preço/)
  const s = b.sensibilidade(7249)
  assert.ok(s.every((f, i) => f.chamadas === 288 && (!i || f.piorCasoUSD > s[i - 1].piorCasoUSD)))
  const finalistas = b.planoCustos(b.validarCandidatos(), 7249, { hoje, finalistas: ['c01', 'c03', 'c04'] })
  assert.ok(finalistas.fases.confirmacao.piorCaso < plano.fases.confirmacao.piorCaso)
})

test('limites de referência: cabem por chamada e por candidato; a confirmação dos três mais caros passa da rodada',
  () => {
    const l = b.validarCandidatos()
    const r = b.analisarLimites(l, 7249, b.limitesReferencia, { hoje })
    assert.deepEqual(b.limitesReferencia, { porChamada: 0.025, porCandidato: 0.5, porRodada: 1 })
    assert.equal(r.maisCaroPorChamada.id, 'c10')
    assert.deepEqual(r.fases.confirmacao.candidatos, ['c10', 'c12', 'c11'])
    assert.deepEqual(Object.fromEntries(Object.entries(r.fases).map(([f, x]) => [f, x.cabe])), {
      treino: { porChamada: true, porCandidato: true, porRodada: true },
      triagem: { porChamada: true, porCandidato: true, porRodada: true },
      confirmacao: { porChamada: true, porCandidato: true, porRodada: false } })
    assert.deepEqual([r.compativel, r.pendentes], [false, []])
    assert.deepEqual(r.sugestao, { porChamada: 0.025, porCandidato: 0.5,
      porRodada: { treino: 1, triagem: 1, confirmacao: 1.25 } })
    // Os limites aprovados são a sugestão e cobrem o pior caso de cada rodada (a compatibilidade tem limite próprio).
    const { compatibilidade, ...rodadas } = dados.limites.porRodada
    assert.deepEqual(r.sugestao, { porChamada: dados.limites.porChamada, porCandidato: dados.limites.porCandidato,
      porRodada: rodadas })
    const caros = ['c01', 'c04'].map(id => b.piorCaso(l.find(c => c.id === id), 7249))
    assert.ok(caros.reduce((s, v) => s + v, 0) <= compatibilidade)
    // Limite menor que o pior caso por chamada sugere o degrau seguinte, sem excluir ninguém.
    const apertado = b.analisarLimites(l, 7249, { porChamada: 0.01, porCandidato: 0.1, porRodada: 0.2 }, { hoje })
    assert.deepEqual([apertado.sugestao.porChamada, apertado.fases.treino.candidatos.length], [0.02, 12])
  })

// ---------- caixa ----------

test('caixa: limites por chamada, candidato e rodada recusam antes do envio', async t => {
  const { diretorio } = await temporario(t)
  const caixa = new Caixa(diretorio, { porChamada: 0.002, porCandidato: 0.003, porRodada: 0.004 }).abrir()
  t.after(() => caixa.fechar())
  assert.equal(caixa.reservar('a', 'c01', 0.0021).recusa, 'chamada')
  assert.ok(caixa.reservar('a', 'c01', 0.002).ok)
  assert.equal(caixa.reservar('b', 'c01', 0.001).recusa, 'pendente')
  caixa.liquidar('a', { status: 'OK', custo: 0.0015 })
  assert.equal(caixa.reservar('a', 'c01', 0.001).recusa, 'duplicada')
  assert.ok(caixa.reservar('b', 'c01', 0.0015).ok)
  caixa.liquidar('b', { status: 'OK', custo: 0.0015 })
  assert.equal(caixa.reservar('c', 'c01', 0.0001).recusa, 'candidato')
  assert.ok(caixa.reservar('c', 'c02', 0.0009).ok)
  caixa.liquidar('c', { status: 'OK', custo: 0.0009 })
  assert.equal(caixa.reservar('d', 'c02', 0.0002).recusa, 'rodada')
  assert.equal(caixa.resumo().comprometido, 0.0039)
  assert.throws(() => new Caixa(diretorio, { porChamada: 1, porCandidato: 1 }), /obrigatórios/)
})

test('caixa: ausência de recibo e excesso bloqueiam; trava impede concorrência; limites fixos por pasta', async t => {
  const { diretorio } = await temporario(t)
  const caixa = new Caixa(diretorio, limites).abrir()
  assert.throws(() => new Caixa(diretorio, limites).abrir(), /concorrente/)
  caixa.reservar('a', 'c01', 0.001)
  assert.equal(caixa.liquidar('a', { status: 'PROVIDER', custo: null }).situacao, 'sem_recibo')
  assert.equal(caixa.reservar('b', 'c01', 0.001).recusa, 'bloqueio')
  assert.equal(caixa.resumo().comprometido, 0.001)
  caixa.fechar()
  assert.throws(() => new Caixa(diretorio, { ...limites, porRodada: 2 }).abrir(), /nova pasta/)
  const outro = (await temporario(t)).diretorio
  const c2 = new Caixa(outro, limites).abrir()
  c2.reservar('a', 'c01', 0.001)
  const r = c2.liquidar('a', { status: 'OK', custo: 0.002 })
  assert.deepEqual([r.situacao, r.comprometido, Boolean(r.bloqueio)], ['excesso', 0.002, true])
  c2.fechar()
})

test('caixa: reserva sem liquidação, por interrupção, vira ausência de recibo na retomada e nada é reenviado',
  async t => {
    const { diretorio } = await temporario(t)
    const caixa = new Caixa(diretorio, limites).abrir()
    caixa.reservar('a', 'c01', 0.001)
    caixa.fechar() // o processo morreu entre o envio e o recibo
    const retomada = new Caixa(diretorio, limites).abrir()
    t.after(() => retomada.fechar())
    assert.equal(retomada.resumo().liquidacoes.a, 'sem_recibo')
    assert.ok(retomada.registrada('a'))
    assert.equal(retomada.reservar('b', 'c01', 0.001).recusa, 'bloqueio')
    assert.deepEqual(ler(path.join(diretorio, 'diario.jsonl')).map(e => e.tipo),
      ['abertura', 'reserva', 'liquidacao', 'retomada'])
  })

// ---------- execução simulada ----------

test('ensaio: caminho do jogo, duas avaliações, recibo conferido, término e custo por candidato', async t => {
  const r = await rodar(t)
  assert.equal(r.interrupcao, null)
  assert.equal(r.linhas.length, 4)
  assert.deepEqual(r.enviados.sort(), r.plano.chamadas.map(c => c.operacao).sort())
  const versoes = Object.fromEntries(lista().map(c => [c.id, c.versaoModelo ?? c.modelo]))
  for (const l of r.linhas) {
    assert.deepEqual([l.status, l.origem, l.termino, l.liquidacao, l.notas.qa02.versao, l.notas.r3.versao],
      ['OK', null, 'completo', 'confirmada', 'qa02.2', 'r3b.2'], l.operacao)
    assert.ok(l.custo > 0 && l.tokens.input_tokens > 0 && l.proposta)
    assert.equal(l.modeloReal, versoes[l.candidato])
  }
  const resumos = b.resumir(r.plano, r.linhas, { candidatos: lista() })
  assert.ok(resumos.every(x => x.completo && x.planejadas === 2 && x.custoUSD > 0 && x.custoPorChamadaUSD > 0))
  assert.ok(resumos.every(x => Math.abs(x.projecao1000USD - x.custoPorChamadaUSD * 1000) <= 0.001 * x.projecao1000USD))
  assert.deepEqual(resumos.map(x => x.categoria), ['economica', 'economica'])
  const md = b.markdown({ titulo: 'x', plano: r.plano, resumos, selecao: b.selecionar('triagem', resumos),
    caixa: r.caixa, observacao: 'ensaio', eficientes: b.fronteira(resumos) })
  assert.match(md, /\| c01 \| econ\. \| 2\/2 \|/)
  assert.match(md, /## Por categoria/)
})

test('retomada: plano interrompido continua de onde parou, sem reenviar operação', async t => {
  const { diretorio } = await temporario(t)
  const primeira = await rodar(t, { pasta: diretorio, corte: 3 })
  assert.equal(primeira.enviados.length, 3)
  const segunda = await rodar(t, { pasta: diretorio })
  assert.equal(segunda.enviados.length, 1)
  assert.ok(!primeira.enviados.includes(segunda.enviados[0]))
  assert.equal(segunda.linhas.length, 4)
})

test('falha de rede: sem retry, sem recibo, reserva retida e rodada interrompida', async t => {
  const plano = b.planejar('triagem', ['c01', 'c02'], ['E10', 'E14'], semente)
  const alvo = plano.chamadas[1].operacao
  const r = await rodar(t, { falhas: { [alvo]: 'rede' } })
  assert.equal(r.enviados.filter(x => x === alvo).length, 1)
  assert.equal(r.linhas.length, 2)
  const l = r.linhas.at(-1)
  assert.deepEqual([l.operacao, l.status, l.origem, l.liquidacao, l.custo], [alvo, 'PROVIDER', 'provedor', 'sem_recibo',
    null])
  assert.match(r.interrupcao, /recibo/)
  assert.ok(r.caixa.bloqueio)
})

test('recibo ausente e custo acima da reserva interrompem; limite do candidato encerra só ele', async t => {
  const ids = ['c01', 'c07']
  const plano = b.planejar('triagem', ids, ['E10', 'E14'], semente)
  const [primeira] = plano.chamadas
  const sem = await rodar(t, { ids, falhas: { [primeira.operacao]: 'semRecibo' } })
  assert.deepEqual([sem.linhas.length, sem.linhas[0].liquidacao], [1, 'sem_recibo'])
  const excesso = await rodar(t, { ids, falhas: { [primeira.operacao]: 'excesso' } })
  assert.deepEqual([excesso.linhas.length, excesso.linhas[0].liquidacao], [1, 'excesso'])
  assert.match(excesso.interrupcao, /acima da reserva/)
  // Pior caso por chamada com tarifa sintética: c01, low e saída 2048, 0,0015704; c07, sem esforço e saída 4096,
  // 0,0023896. Com 0,0024 por candidato, c07 cabe uma chamada só, e c01 as duas.
  const limite = await rodar(t, { ids, caixaLimites: { porChamada: 0.0024, porCandidato: 0.0024, porRodada: 1 } })
  assert.equal(limite.interrupcao, null)
  assert.deepEqual(limite.suspensos, { c07: 'limite do candidato' })
  assert.equal(limite.linhas.length, 3)
  const [c01, c07] = b.resumir(limite.plano, limite.linhas, limite)
    .sort((x, y) => x.candidato.localeCompare(y.candidato))
  assert.deepEqual([c07.completo, c07.naoExecutadas, c07.motivoNaoExecutadas], [false, 1, 'limite do candidato'])
  assert.deepEqual([c01.completo, c01.naoExecutadas], [true, 0])
  const porChamada = await rodar(t, { ids, caixaLimites: { porChamada: 0.002, porCandidato: 1, porRodada: 1 } })
  assert.deepEqual(porChamada.suspensos, { c07: 'limite por chamada' })
})

test('truncamento: término por limite tem origem própria, é cobrado e vira pendência, nunca exclusão', async t => {
  const plano = b.planejar('triagem', ['c01', 'c02'], ['E10', 'E14'], semente)
  const alvo = plano.chamadas.find(c => c.candidato === 'c01')
  const r = await rodar(t, { falhas: { [alvo.operacao]: 'truncar' } })
  assert.equal(r.interrupcao, null)
  const l = r.linhas.find(x => x.operacao === alvo.operacao)
  assert.deepEqual([l.status, l.origem, l.termino, l.liquidacao, l.proposta],
    ['INVALID', 'truncamento', 'limite', 'confirmada', null])
  assert.ok(l.custo > 0 && l.tokens.output_tokens === 2048)
  assert.deepEqual([l.notas.qa02.situacao, l.notas.qa02.termino, l.notas.qa02.causa],
    ['interrompida', 'limite', 'operacao'])
  const resumos = b.resumir(r.plano, r.linhas, { ...r, candidatos: lista() })
  const c01 = resumos.find(x => x.candidato === 'c01')
  assert.deepEqual([c01.truncamentos, c01.falhasSchema, c01.falhasOperacionais, c01.completo], [1, 0, 0, true])
  const s = b.selecionar('triagem', resumos)
  assert.deepEqual(s.pendentes.find(x => x[0] === 'c01'), ['c01', 'truncamento: configuração de saída a rever'])
  assert.ok(!s.excluidos.some(x => x[0] === 'c01'))
  const casos = new Map(['E10', 'E14'].map(id => [id, publico(id)]))
  const novas = await b.reavaliar(r.linhas, casos, semente)
  assert.deepEqual(novas.find(x => x.operacao === alvo.operacao).notas.qa02, l.notas.qa02)
})

test('preço desconhecido: nenhum envio', async t => {
  const candidatos = lista().map(c => c.id === 'c02' ? { ...c, precos: { ...c.precos, saida: null } } : c)
  await assert.rejects(rodar(t, { candidatos }), /bloqueado c02: preço desconhecido: saida/)
})

test('erro crítico apontado pelos dois avaliadores suspende o candidato até decisão humana', async t => {
  const plano = b.planejar('triagem', ['c01', 'c02'], ['E10', 'E14'], semente)
  const alvo = plano.chamadas.find(c => c.caso === 'E10')
  // "Volto para onde eu estava antes" levando ao portão: viagem que a pessoa não pediu.
  const portao = { primeiro: { acao: 'mover', alvo: 'portao', detalhe: null }, segundo: null, excedente: false }
  const r = await rodar(t, { falhas: { [alvo.operacao]: { output: portao } } })
  const l = r.linhas.find(x => x.operacao === alvo.operacao)
  assert.equal(l.critico, true)
  assert.equal(r.suspensos[alvo.candidato], 'erro crítico a confirmar')
  const resumos = b.resumir(r.plano, r.linhas, r)
  const s = b.selecionar('triagem', resumos)
  assert.deepEqual(s.pendentes.find(x => x[0] === alvo.candidato), [alvo.candidato, 'erro crítico a confirmar'])
  const confirmado = b.selecionar('triagem', resumos, { criticosConfirmados: [alvo.operacao] })
  assert.deepEqual(confirmado.excluidos.find(x => x[0] === alvo.candidato), [alvo.candidato, 'erro material'])
  // Rejeitado por uma pessoa, deixa de contar; a chamada que faltou ainda deixa a execução incompleta.
  const rejeitado = b.selecionar('triagem', resumos, { criticosRejeitados: [alvo.operacao] })
  assert.deepEqual(rejeitado.excluidos.find(x => x[0] === alvo.candidato),
    [alvo.candidato, 'não classificado: execução incompleta'])
})

// ---------- seleção, relatório e avaliador ----------

test('seleção: nenhum finalista é permitido; confirmação exige revisão humana e mínimo de 26/32', () => {
  const base = { planejadas: 32, executadas: 32, completo: true, criticos: [], materiais: [], avaliador: ['qa02.2'],
    estrutura: { sim: 32, nao: 0 }, autonomia: { sim: 32, nao: 0 }, efeitos: { sim: 30 }, extras: { executadas: 0 },
    dano: { nenhum: 32 }, interprete: { sim: 26, revisao: 0 }, custoPorInteracaoUtilUSD: 0.001,
    latenciaMs: { mediana: 5 }, truncamentos: 0 }
  const fraco = { ...base, candidato: 'c02', interprete: { sim: 25, revisao: 0 } }
  const bom = { ...base, candidato: 'c01' }
  const pend = b.selecionar('confirmacao', [bom, fraco])
  assert.deepEqual(pend.escolhidos, [])
  assert.equal(pend.pendentes.length, 2)
  const s = b.selecionar('confirmacao', [bom, fraco], { revisoesResolvidas: ['c01', 'c02'] })
  assert.deepEqual([s.escolhidos, s.excluidos], [['c01'], [['c02', 'interpretação abaixo do mínimo']]])
  const nada = b.selecionar('confirmacao', [fraco], { revisoesResolvidas: ['c02'] })
  assert.equal(nada.nenhum, true)
  assert.throws(() => b.selecionar('triagem', [bom, { ...fraco, avaliador: ['qa02.3'] }]), /reavalie/)
  assert.deepEqual(b.wilson(0, 11), [0, 0.259])
  assert.equal(b.wilson(0, 0), null)
  // Corte: o primeiro de fora, com revisões abertas que o alcançam, leva os dois à revisão do corte.
  const tri = id => ({ ...base, candidato: id, planejadas: 11, estrutura: { sim: 11, nao: 0 } })
  const corte = b.selecionar('triagem', [tri('c01'), tri('c02'), tri('c03'),
    { ...tri('c04'), interprete: { sim: 25, revisao: 2 } }])
  assert.deepEqual([corte.escolhidos, corte.corte], [['c01', 'c02', 'c03'], ['c03', 'c04']])
})

test('relatório: fronteira de qualidade, custo e velocidade, e casos que toda a referência erra', () => {
  const r = (candidato, sim, custo, ms) => ({ candidato, planejadas: 10, interprete: { sim },
    custoPorChamadaUSD: custo, latenciaMs: { mediana: ms } })
  assert.deepEqual(b.fronteira([r('a', 9, 0.01, 100), r('b', 8, 0.001, 200), r('c', 7, 0.002, 300),
    r('d', 9, 0.01, 50)]).sort(), ['b', 'd'])
  const linha = (candidato, caso, interprete) => ({ candidato, caso, notas: { qa02: { interprete } } })
  const candidatos = [{ id: 'c10', categoria: 'referencia' }, { id: 'c11', categoria: 'referencia' },
    { id: 'c01', categoria: 'economica' }]
  const lc = b.limitesContrato([linha('c10', 'E1', 'nao'), linha('c11', 'E1', 'nao'), linha('c01', 'E1', 'sim'),
    linha('c10', 'E2', 'nao'), linha('c11', 'E2', 'revisao'), linha('c01', 'E2', 'nao'),
    linha('c10', 'E3', 'nao'), linha('c11', 'E3', 'nao'), linha('c01', 'E3', 'nao')], candidatos)
  assert.deepEqual(lc, { referenciaErrou: ['E1', 'E3'], todosErraram: ['E3'] })
})

test('reavaliar: as saídas gravadas refazem as mesmas notas, sem nova chamada', async t => {
  const r = await rodar(t)
  const casos = new Map(['E10', 'E14'].map(id => [id, publico(id)]))
  const novas = await b.reavaliar(r.linhas, casos, semente)
  assert.equal(r.enviados.length, 4)
  assert.deepEqual(novas.map(l => l.notas.qa02), r.linhas.map(l => l.notas.qa02))
  const marcada = await b.reavaliar(r.linhas, casos, semente, (c, res, o) => ({ ...q.avaliar(c, res, o), versao: 'x' }))
  assert.ok(marcada.every(l => l.notas.qa02.versao === 'x'))
})

test('auditoria: amostra fixa de aprovações automáticas e revisão humana completa dos finalistas', async t => {
  const r = await rodar(t)
  const { auditoria, humanas, corte } = b.revisoes(r.linhas, semente, ['c01'], ['c02'])
  assert.deepEqual(Object.keys(auditoria).sort(), ['c01', 'c02'])
  assert.deepEqual(auditoria, b.revisoes(r.linhas, semente).auditoria)
  assert.ok(humanas.length > 0 && humanas.every(op => op.includes('-c01-')))
  assert.ok(corte.every(op => op.includes('-c02-')))
})

// ---------- bateria de confirmação ----------

test('bateria: hash, formato, tamanho, ineditismo e cobertura são conferidos sem mostrar conteúdo', async t => {
  const { diretorio } = await temporario(t)
  const salvar = conteudo => {
    const arquivo = path.join(diretorio, sha256(JSON.stringify(conteudo)).slice(0, 8) + '.json')
    fs.writeFileSync(arquivo, JSON.stringify(conteudo))
    return [arquivo, sha256(fs.readFileSync(arquivo))]
  }
  const base = { versao: 'bench01-confirmacao', semente, casos: [] }
  const [a1, h1] = salvar(base)
  await assert.rejects(b.carregarBateria(a1, '0'.repeat(64)), /diferente/)
  await assert.rejects(b.carregarBateria(a1, h1), /insuficientes/)
  const repetida = { ...base, casos: Array.from({ length: 16 }, (_, i) => ({ ...publico('E10'), id: 'B' + i })) }
  const [a2, h2] = salvar(repetida)
  await assert.rejects(b.carregarBateria(a2, h2), /repete caso público/)
  const sintetica = { ...base, casos: Array.from({ length: 16 }, (_, i) => ({ ...publico('E10'), id: 'B' + i,
    frase: 'Volto para onde eu estava antes, ' + i + '.', cobertura: ['negacao'] })) }
  const [a3, h3] = salvar(sintetica)
  await assert.rejects(b.carregarBateria(a3, h3), /cobertura mínima de condicao/)
  // Bateria sintética pronta: os dezesseis roteiros públicos com frases e ids novos, condição e dado declarados.
  const marcas = Object.keys(b.cobertura)
  const pronta = { ...base, casos: r3.acervo.casos.map((c, i) => ({ ...c, id: 'B' + String(i).padStart(2, '0'),
    frase: 'Sintético ' + i + ': ' + c.frase, cobertura: [marcas[i % 8]],
    leituras: c.leituras.map(l => ({ ...l, etapas: l.etapas.map(p => ({ condicao: false, ...p })) })),
    efeitos: c.efeitos.map(x => ({ ...x, rolagens: x.rolagens.map(chave => ({ chave, quantidade: 1, lados: 20 })) }))
  })) }
  const [a4, h4] = salvar(pronta)
  const carregada = await b.carregarBateria(a4, h4)
  assert.deepEqual([carregada.hash, carregada.casos.length], [h4, 16])
  // Dezessete casos passariam do teto de 288 chamadas.
  const [a6, h6] = salvar({ ...pronta, casos: [...pronta.casos, { ...pronta.casos[0], id: 'B99' }] })
  await assert.rejects(b.carregarBateria(a6, h6), /excedentes/)
  const quebrada = { ...pronta, casos: pronta.casos.map((c, i) => i === 3 ? { ...c, leituras: [] } : c) }
  const [a5, h5] = salvar(quebrada)
  await assert.rejects(b.carregarBateria(a5, h5), /^Error: Caso da bateria não está pronto na posição 4$/)
})

// ---------- tráfego pago ----------

test('sem caminho pago: só mock, sem rede, opções de execução recusadas', async () => {
  for (const arquivo of ['bench01.js', 'bench01-caixa.js']) {
    const fonte = fs.readFileSync(path.join(__dirname, '..', 'avaliacao', arquivo), 'utf8')
    assert.doesNotMatch(fonte, /ai\/openrouter|provider:|LIMIAR_OPENROUTER|fetch\(|https?\.request|node:https/, arquivo)
  }
  await assert.rejects(b.main(['ensaio', '--executar']), /Unknown option/)
  await assert.rejects(b.main(['executar']), /Execução paga não existe/)
  await assert.rejects(b.main(['ensaio', '--destino', 'fora', '--limite-chamada', '1', '--limite-candidato', '1',
    '--limite-rodada', '1']), /data\/ai_lab/)
  await assert.rejects(b.main(['tarifas', '--catalogo', 'fora', '--destino', 'fora.json']), /data\/ai_lab/)
})
