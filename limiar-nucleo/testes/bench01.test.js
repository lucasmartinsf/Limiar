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
const lista = () => b.candidatosEnsaio(b.validarCandidatos(), hoje)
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
  const base = b.provedorEnsaio(mapa, falhas)
  const provedor = (c, chamada, req) => {
    enviados.push(chamada.operacao)
    return base({ ...c, id: 'c01' }, chamada, req) // sem degradação aleatória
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

// ---------- candidatos ----------

test('lista proposta: dez candidatos, mesmo contrato, todos bloqueados até a cotação do catálogo', () => {
  const l = b.validarCandidatos()
  assert.equal(l.length, 10)
  for (const c of l) {
    const m = b.bloqueios(c, hoje)
    assert.ok(m.includes('sem cotação do catálogo público'), c.id)
    assert.ok(m.some(x => x.startsWith('preço desconhecido')), c.id)
  }
  assert.ok(b.bloqueios(l[1], hoje).includes('cotação vencida'))
  assert.throws(() => b.validarCandidatos({ ...dados, candidatos: dados.candidatos.slice(1) }), /dez/)
  const outro = dados.candidatos.map((c, i) => i ? c : { ...c, contrato: 'nucleo-05r2' })
  assert.throws(() => b.validarCandidatos({ ...dados, candidatos: outro }), /mesmo contrato/)
})

test('bloqueios: preço desconhecido, data vencida ou futura bloqueiam; cotação completa e recente libera', () => {
  const [c] = lista()
  assert.deepEqual(b.bloqueios(c, hoje), [])
  assert.deepEqual(b.bloqueios({ ...c, precos: { ...c.precos, raciocinio: null } }, hoje),
    ['preço desconhecido: raciocinio'])
  assert.deepEqual(b.bloqueios(c, new Date('2026-12-22T12:00:00Z')), ['cotação vencida'])
  assert.deepEqual(b.bloqueios(c, new Date('2026-12-17T12:00:00Z')), ['data futura'])
  assert.deepEqual(b.bloqueios({ ...c, fonte: { ...c.fonte, data: null } }, hoje), ['fonte sem data'])
})

test('tarifas: cópia local do catálogo preenche preços e libera; endpoint incompatível segue bloqueado', () => {
  const [, , c03] = b.validarCandidatos()
  const endpoint = (tag, extra = {}) => ({ tag, status: 0, context_length: 128000, max_completion_tokens: 4096,
    supported_parameters: ['structured_outputs', 'max_tokens', 'reasoning'], supported_reasoning_efforts: ['low'],
    pricing: { prompt: '0.0000002', completion: '0.0000008', input_cache_read: '0.00000002' }, ...extra })
  const ok = b.importarTarifas(c03, [endpoint('openai')], { data: '2026-12-18', referencia: 'teste' })
  assert.deepEqual(b.bloqueios(ok, hoje), [])
  assert.deepEqual([ok.endpoint, ok.precos.entrada, ok.precos.cacheLeitura, ok.precos.raciocinio, ok.precos.requisicao],
    ['openai', 2e-7, 2e-8, 8e-7, 0])
  const sem = b.importarTarifas(c03, [endpoint('openai', { supported_parameters: ['max_tokens'] })],
    { data: '2026-12-18', referencia: 'teste' })
  assert.ok(b.bloqueios(sem, hoje).includes('sem cotação do catálogo público'))
  assert.match(sem.lacunas.at(-1), /sem endpoint compatível/)
  assert.throws(() => b.importarTarifas(c03, [], { data: 'ontem' }), /data/)
})

// ---------- matriz ----------

test('matriz: treino e triagem separados, cobertura das oito situações e plano congelado', () => {
  assert.equal(b.treino.filter(id => b.triagem.includes(id)).length, 0)
  for (const [m, ids] of Object.entries(b.cobertura)) {
    assert.ok(ids.length && ids.every(id => b.triagem.includes(id)), m)
  }
  assert.ok(b.conferirMatriz())
  const congelada = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'dados', 'avaliacao', 'bench01-matriz.json')))
  assert.equal(congelada.confirmacao.bateria, null)
  assert.deepEqual(congelada.avaliadores, { r3: 'r3b.2', qa02: 'qa02.2' })
  const mudou = dados.candidatos.map((c, i) => i ? c : { ...c, esforco: null, saida: 256 })
  assert.throws(() => b.conferirMatriz({ ...dados, candidatos: mudou }), /divergente/)
})

test('plano: determinístico, operações únicas e candidatos em rodízio de posições', () => {
  const ids = dados.candidatos.map(c => c.id)
  const p = b.planejar('triagem', ids, b.triagem, semente)
  assert.equal(p.hash, b.planejar('triagem', [...ids].reverse(), b.triagem, semente).hash)
  assert.equal(p.chamadas.length, 110)
  assert.equal(new Set(p.chamadas.map(c => c.operacao)).size, 110)
  for (const id of ids) {
    const minhas = p.chamadas.filter(c => c.candidato === id)
    assert.deepEqual(minhas.map(c => c.caso).sort(), [...b.triagem].sort())
    const posicoes = minhas.map(c => c.posicao)
    assert.ok(new Set(posicoes).size === 10 && posicoes.length === 11, id)
  }
  assert.notEqual(p.hash, b.planejar('triagem', ids, b.triagem, 'f'.repeat(64)).hash)
  const conf = b.planejar('confirmacao', ids.slice(0, 3), b.triagem, semente)
  assert.equal(conf.chamadas.length, 3 * 11 * 2)
  assert.throws(() => b.planejar('confirmacao', ids.slice(0, 4), b.triagem, semente), /Candidatos/)
})

// ---------- custos ----------

test('custos: 256 chamadas no máximo, pior caso acima do conservador e pendência sem tarifa', () => {
  const pendente = b.planoCustos(b.validarCandidatos(), 7000)
  assert.equal(pendente.total.chamadas, 256)
  assert.deepEqual([pendente.total.estimativa, pendente.total.piorCaso, pendente.pendentes.length], [null, null, 10])
  const plano = b.planoCustos(lista(), 7000)
  assert.deepEqual(plano.chamadasPorCandidato, { treino: 5, triagem: 11, confirmacao: 32 })
  assert.deepEqual(Object.values(plano.fases).map(f => f.chamadas), [50, 110, 96])
  for (const c of plano.candidatos) {
    const { estimativa, conservadora, piorCaso } = c.porChamada
    assert.ok(estimativa < conservadora && conservadora < piorCaso, c.id)
  }
  // Pior caso: (7000 + 512) × 1e-7 + 1024 × 4e-7 por chamada com raciocínio.
  assert.equal(b.piorCaso({ id: 'x', saida: 1024, precos: tarifa }, 7000), 7512e-7 + 1024 * 4e-7)
  assert.ok(plano.total.piorCaso > plano.total.conservadora)
  assert.throws(() => b.piorCaso({ id: 'x', saida: 256, precos: { ...tarifa, requisicao: null } }, 7000), /Preço/)
  const s = b.sensibilidade(7000)
  assert.ok(s.every((f, i) => f.chamadas === 256 && (!i || f.piorCasoUSD > s[i - 1].piorCasoUSD)))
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

test('ensaio: caminho do jogo, duas avaliações, recibo conferido e custo por candidato', async t => {
  const r = await rodar(t)
  assert.equal(r.interrupcao, null)
  assert.equal(r.linhas.length, 4)
  assert.deepEqual(r.enviados.sort(), r.plano.chamadas.map(c => c.operacao).sort())
  for (const l of r.linhas) {
    assert.deepEqual([l.status, l.origem, l.liquidacao, l.notas.qa02.versao, l.notas.r3.versao],
      ['OK', null, 'confirmada', 'qa02.2', 'r3b.2'], l.operacao)
    assert.ok(l.custo > 0 && l.tokens.input_tokens > 0 && l.proposta)
  }
  const resumos = b.resumir(r.plano, r.linhas)
  assert.ok(resumos.every(x => x.completo && x.planejadas === 2 && x.custoUSD > 0))
  const md = b.markdown({ titulo: 'x', plano: r.plano, resumos, selecao: b.selecionar('triagem', resumos),
    caixa: r.caixa, observacao: 'ensaio' })
  assert.match(md, /\| c01 \| 2\/2 \|/)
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
  const plano = b.planejar('triagem', ['c01', 'c02'], ['E10', 'E14'], semente)
  const [primeira] = plano.chamadas
  const sem = await rodar(t, { falhas: { [primeira.operacao]: 'semRecibo' } })
  assert.deepEqual([sem.linhas.length, sem.linhas[0].liquidacao], [1, 'sem_recibo'])
  const excesso = await rodar(t, { falhas: { [primeira.operacao]: 'excesso' } })
  assert.deepEqual([excesso.linhas.length, excesso.linhas[0].liquidacao], [1, 'excesso'])
  assert.match(excesso.interrupcao, /acima da reserva/)
  // Pior caso por chamada: c01, com raciocínio, 0,0011608; c02, 0,0008536. Com 0,0012 por candidato, c01 cabe uma
  // chamada só, e c02 as duas.
  const limite = await rodar(t, { caixaLimites: { porChamada: 0.0012, porCandidato: 0.0012, porRodada: 1 } })
  assert.equal(limite.interrupcao, null)
  assert.deepEqual(limite.suspensos, { c01: 'limite do candidato' })
  assert.equal(limite.linhas.length, 3)
  const [c01, c02] = b.resumir(limite.plano, limite.linhas, limite)
    .sort((x, y) => x.candidato.localeCompare(y.candidato))
  assert.deepEqual([c01.completo, c01.naoExecutadas, c01.motivoNaoExecutadas], [false, 1, 'limite do candidato'])
  assert.deepEqual([c02.completo, c02.naoExecutadas], [true, 0])
  const porChamada = await rodar(t, { caixaLimites: { porChamada: 0.001, porCandidato: 1, porRodada: 1 } })
  assert.deepEqual(porChamada.suspensos, { c01: 'limite por chamada' })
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

// ---------- seleção e avaliador ----------

test('seleção: nenhum finalista é permitido; confirmação exige revisão humana e mínimo de 26/32', () => {
  const base = { planejadas: 32, executadas: 32, completo: true, criticos: [], materiais: [], avaliador: ['qa02.2'],
    estrutura: { sim: 32, nao: 0 }, autonomia: { sim: 32, nao: 0 }, efeitos: { sim: 30 }, extras: { executadas: 0 },
    dano: { nenhum: 32 }, interprete: { sim: 26, revisao: 0 }, custoPorInteracaoUtilUSD: 0.001,
    latenciaMs: { mediana: 5 } }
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
  const { auditoria, humanas } = b.revisoes(r.linhas, semente, ['c01'])
  assert.deepEqual(Object.keys(auditoria).sort(), ['c01', 'c02'])
  assert.deepEqual(auditoria, b.revisoes(r.linhas, semente).auditoria)
  assert.ok(humanas.length > 0 && humanas.every(op => op.includes('-c01-')))
})

// ---------- bateria de confirmação ----------

test('bateria: hash, formato, ineditismo e cobertura são conferidos sem mostrar conteúdo', async t => {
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
  const quebrada = { ...pronta, casos: pronta.casos.map((c, i) => i === 3 ? { ...c, leituras: [] } : c) }
  const [a5, h5] = salvar(quebrada)
  await assert.rejects(b.carregarBateria(a5, h5), /^Error: Caso da bateria não está pronto na posição 4$/)
})

// ---------- tráfego pago ----------

test('sem caminho pago: só mock, sem catálogo remoto, opções de execução recusadas', async () => {
  for (const arquivo of ['bench01.js', 'bench01-caixa.js']) {
    const fonte = fs.readFileSync(path.join(__dirname, '..', 'avaliacao', arquivo), 'utf8')
    assert.doesNotMatch(fonte, /ai\/openrouter|provider:|LIMIAR_OPENROUTER|fetch\(/, arquivo)
  }
  await assert.rejects(b.main(['ensaio', '--executar']), /Unknown option/)
  await assert.rejects(b.main(['executar']), /Execução paga não existe/)
  await assert.rejects(b.main(['ensaio', '--destino', 'fora', '--limite-chamada', '1', '--limite-candidato', '1',
    '--limite-rodada', '1']), /data\/ai_lab/)
})
