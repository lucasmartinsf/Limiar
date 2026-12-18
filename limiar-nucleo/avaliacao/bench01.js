'use strict'

// NÚCLEO.BENCH.01: comparação econômica do intérprete, só preparação offline. Candidatos, matriz, plano de custos,
// critérios de seleção e um ensaio completo com MockProvider. O intérprete é sempre criado com provider mock: não há
// caminho de tráfego pago neste módulo. Veja docs/BENCH-01.md.
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { parseArgs } = require('node:util')
const { quote } = require('../../ai/router-budget')
const { criarInterprete, contratos } = require('../servidor/interprete')
const { exigir } = require('../nucleo/integridade')
const { Caixa } = require('./bench01-caixa')
const r3 = require('./r3')
const q = require('./qa02')
const padrao = require('../dados/avaliacao/bench01-candidatos.json')

const versao = 'bench01.1'
const raiz = path.join(__dirname, '..', '..')
const nucleo = path.join(__dirname, '..')
const privado = path.join(raiz, 'data', 'ai_lab')
const arquivoMatriz = path.join(nucleo, 'dados', 'avaliacao', 'bench01-matriz.json')
const sha256 = dados => createHash('sha256').update(dados).digest('hex')
const resumo = valor => sha256(JSON.stringify(valor))
const fonte = arquivo => sha256(fs.readFileSync(path.join(nucleo, arquivo), 'utf8').replace(/\r\n/g, '\n'))
const dia = 86400000

// ---------- candidatos ----------

const precos = ['entrada', 'saida', 'cacheLeitura', 'cacheGravacao', 'raciocinio', 'requisicao']
const esforcos = [null, 'low', 'medium', 'high']
const identidade = ({ id, modelo, endpoint, contrato, esforco, saida }) =>
  ({ id, modelo, endpoint, contrato, esforco, saida })

function validarCandidatos(dados = padrao) {
  const lista = dados.candidatos
  exigir(Array.isArray(lista) && lista.length === 10, 'A lista tem dez candidatos')
  exigir(new Set(lista.map(c => c.id)).size === 10 && new Set(lista.map(c => c.modelo + '|' + c.endpoint)).size === 10,
    'Candidatos repetidos')
  exigir(new Set(lista.map(c => c.contrato)).size === 1, 'Todos os candidatos usam o mesmo contrato')
  for (const c of lista) {
    exigir(/^c\d{2}$/.test(c.id) && /^[a-z0-9_.-]+\/[a-z0-9_.:-]+$/i.test(c.modelo) && !c.modelo.includes(':online') &&
      !c.modelo.startsWith('openrouter/'), 'Candidato inválido: ' + c.id)
    exigir(Object.hasOwn(contratos, c.contrato), 'Contrato desconhecido: ' + c.id)
    exigir(esforcos.includes(c.esforco) && [256, 1024].includes(c.saida) && (c.esforco === null) === (c.saida === 256),
      'Esforço ou saída inválidos: ' + c.id)
    exigir(c.precos && Object.keys(c.precos).length === precos.length && precos.every(k => Object.hasOwn(c.precos, k)),
      'Preços incompletos: ' + c.id)
    exigir(['local', 'proposta', 'catalogo'].includes(c.fonte?.tipo) && Array.isArray(c.alternativas) &&
      Array.isArray(c.lacunas), 'Fonte, alternativas ou lacunas ausentes: ' + c.id)
  }
  return lista
}

// Desconhecido ou vencido bloqueia. Só uma cotação de catálogo datada e dentro da validade libera o candidato.
function bloqueios(c, hoje = new Date(), validade = padrao.validadeDias) {
  const motivos = []
  const falta = (ok, motivo) => { if (!ok) motivos.push(motivo) }
  falta(c.fonte?.tipo === 'catalogo', 'sem cotação do catálogo público')
  falta(typeof c.endpoint === 'string' && c.endpoint.trim(), 'endpoint desconhecido')
  falta(c.saidaEstruturada === true, 'saída estruturada não confirmada')
  falta(Number.isSafeInteger(c.contexto) && c.contexto > c.saida, 'contexto desconhecido')
  falta(Number.isSafeInteger(c.entradaMaxima) && c.entradaMaxima > 0, 'entrada máxima desconhecida')
  const sem = precos.filter(k => !(Number.isFinite(c.precos?.[k]) && c.precos[k] >= 0))
  falta(!sem.length, 'preço desconhecido: ' + sem.join(', '))
  falta(!(c.precos?.entrada === 0 && c.precos?.saida === 0), 'tarifa zerada')
  const data = /^\d{4}-\d{2}-\d{2}$/.test(c.fonte?.data ?? '') ? Date.parse(c.fonte.data + 'T00:00:00Z') : NaN
  if (!Number.isFinite(data)) motivos.push('fonte sem data')
  else if (data > hoje.getTime()) motivos.push('data futura')
  else if (hoje.getTime() - data > validade * dia) motivos.push('cotação vencida')
  return motivos
}

// Lê uma cópia local do catálogo público de endpoints do modelo (formato do roteador). Não consulta a rede.
function importarTarifas(c, endpoints, { data, referencia }) {
  exigir(Array.isArray(endpoints), 'Catálogo ilegível')
  exigir(/^\d{4}-\d{2}-\d{2}$/.test(data ?? ''), 'Informe a data da cópia do catálogo')
  const p = quote(endpoints, c.saida, c.esforco ?? 'default', c.endpoint ?? undefined)
  const e = p && endpoints.find(x => x.tag === p.tag)
  if (!e || !(e.supported_parameters ?? []).includes('max_tokens')) {
    return { ...c, lacunas: [...c.lacunas, 'catálogo de ' + data + ' sem endpoint compatível'] }
  }
  return { ...c, endpoint: p.tag, saidaEstruturada: true, contexto: p.context,
    entradaMaxima: Math.min(p.context, e.max_prompt_tokens ?? p.context),
    precos: { entrada: p.input, saida: p.output, cacheLeitura: p.read, cacheGravacao: p.write, raciocinio: p.reasoning,
      requisicao: p.fee },
    fonte: { tipo: 'catalogo', referencia, data, hash: resumo(endpoints) } }
}

// ---------- matriz ----------

// Casos públicos do r3b.2. Os cinco de treino só calibram o caminho e os tokens; os onze de triagem cobrem as oito
// situações pedidas. Condição e missão têm um caso só aqui: a bateria de confirmação exige dois de cada.
const treino = ['E01', 'E02', 'E04', 'E12', 'E16']
const triagem = ['E03', 'E05', 'E06', 'E07', 'E08', 'E09', 'E10', 'E11', 'E13', 'E14', 'E15']
const cobertura = { negacao: ['E06', 'E07'], condicao: ['E03'], correferencia: ['E10', 'E11', 'E15'],
  ambiguo: ['E08', 'E09'], duasEtapas: ['E13', 'E14'], compra: ['E05', 'E14'], missao: ['E15'],
  combate: ['E08', 'E13'] }
const marcadores = Object.keys(cobertura)
const fases = {
  treino: { conjunto: 'publico', casos: treino, repeticoes: 1, maximo: 10, pontua: false },
  triagem: { conjunto: 'publico', casos: triagem, repeticoes: 1, maximo: 10, avancam: 3 },
  confirmacao: { conjunto: 'bateria', minimoCasos: 16, porMarcador: 2, repeticoes: 2, maximo: 3, finalistas: 2 }
}
const instrumentos = ['avaliacao/r3.js', 'avaliacao/qa02.js', 'avaliacao/bench01.js', 'avaliacao/bench01-caixa.js',
  'servidor/interprete.js', 'servidor/contrato-r3.js', 'dados/avaliacao/r3-casos.json']

function embaralhar(lista, chave) {
  return [...lista].sort((x, y) => sha256(chave + '|' + x).localeCompare(sha256(chave + '|' + y)))
}

// Ordem balanceada: casos embaralhados por semente em cada repetição e candidatos em rodízio, de modo que cada um
// ocupe cada posição com a mesma frequência. Uma interrupção deixa quantidades parecidas em todos.
function planejar(fase, candidatos, casos, semente) {
  const f = fases[fase]
  exigir(f, 'Fase desconhecida')
  exigir(/^[a-f0-9]{64}$/.test(semente ?? ''), 'Semente inválida')
  exigir(Array.isArray(candidatos) && candidatos.length > 0 && candidatos.length <= f.maximo &&
    new Set(candidatos).size === candidatos.length, 'Candidatos inválidos para a fase')
  exigir(Array.isArray(casos) && casos.length && new Set(casos).size === casos.length, 'Casos inválidos para a fase')
  const base = embaralhar(candidatos, semente + ':' + fase)
  const chamadas = []
  for (let repeticao = 1; repeticao <= f.repeticoes; repeticao++) {
    for (const [i, caso] of embaralhar(casos, semente + ':' + fase + ':' + repeticao).entries()) {
      for (let posicao = 0; posicao < base.length; posicao++) {
        const candidato = base[(posicao + i + repeticao - 1) % base.length]
        chamadas.push({ operacao: [fase, candidato, caso, repeticao].join('-'), fase, candidato, caso, repeticao,
          posicao })
      }
    }
  }
  return { versao, fase, semente, candidatos: base, casos, repeticoes: f.repeticoes, chamadas,
    hash: resumo(chamadas) }
}

const publico = id => r3.acervo.casos.find(c => c.id === id)

function matriz(dados = padrao) {
  const lista = validarCandidatos(dados)
  const ids = lista.map(c => c.id)
  const semente = r3.acervo.semente
  return {
    versao, avaliadores: { r3: r3.versao, qa02: q.versao },
    instrumentos: Object.fromEntries(instrumentos.map(a => [a, fonte(a)])),
    candidatos: lista.map(identidade), validadeDias: dados.validadeDias,
    casos: { semente, publicos: Object.fromEntries([...treino, ...triagem].map(id => [id, resumo(publico(id))])) },
    fases, cobertura,
    planos: { treino: planejar('treino', ids, treino, semente).hash,
      triagem: planejar('triagem', ids, triagem, semente).hash },
    confirmacao: { bateria: null, observacao: 'Hash da bateria inédita fixado antes da segunda rodada.' }
  }
}

function conferirMatriz(dados = padrao, arquivo = arquivoMatriz) {
  exigir(fs.existsSync(arquivo), 'Matriz ausente: congele antes de executar')
  const gravada = fs.readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n')
  exigir(gravada === JSON.stringify(matriz(dados), null, 2) + '\n',
    'Matriz divergente: candidatos, casos ou código mudaram')
  return sha256(gravada)
}

// Bateria de confirmação inédita, escrita por outra pessoa e entregue por hash. Nenhum erro mostra conteúdo.
async function carregarBateria(arquivo, esperado) {
  exigir(/^[a-f0-9]{64}$/.test(esperado ?? ''), 'Informe o hash registrado da bateria')
  const bytes = fs.readFileSync(arquivo)
  exigir(sha256(bytes) === esperado, 'Bateria diferente da registrada')
  let b
  try {
    b = JSON.parse(bytes.toString('utf8'))
  } catch {
    throw new Error('Bateria ilegível')
  }
  exigir(b?.versao === 'bench01-confirmacao' && /^[a-f0-9]{64}$/.test(b.semente ?? '') && Array.isArray(b.casos),
    'Bateria em formato desconhecido')
  const f = fases.confirmacao
  exigir(b.casos.length >= f.minimoCasos && new Set(b.casos.map(c => c.id)).size === b.casos.length,
    'Bateria com casos insuficientes ou repetidos')
  const vistos = new Set(r3.acervo.casos.flatMap(c => [c.id, c.frase.trim().toLowerCase()]))
  exigir(!b.casos.some(c => vistos.has(c.id) || vistos.has(String(c.frase).trim().toLowerCase())),
    'Bateria repete caso público')
  for (const m of marcadores) {
    exigir(b.casos.filter(c => Array.isArray(c.cobertura) && c.cobertura.includes(m)).length >= f.porMarcador,
      'Bateria sem cobertura mínima de ' + m)
  }
  const prontos = []
  for (const [i, c] of b.casos.entries()) {
    const r = await q.ensaiar(c, { semente: b.semente })
    if (!r.pronto) throw new Error('Caso da bateria não está pronto na posição ' + (i + 1))
    prontos.push(c)
  }
  return { hash: esperado, semente: b.semente, casos: prontos }
}

// ---------- custos ----------

const custoChamada = (p, { entrada, saida, raciocinio = 0, cache = 0 }) =>
  (entrada - cache) * p.entrada + cache * p.cacheLeitura + (saida - raciocinio) * p.saida +
  raciocinio * p.raciocinio + p.requisicao

// Pior caso por chamada: cada byte do pedido vira um token, mais 512 de moldura, cobrado pela tarifa de entrada mais
// cara; toda a saída permitida pela tarifa de saída mais cara; e a taxa fixa. É a reserva retida pela caixa.
function piorCaso(c, bytes) {
  const p = c.precos
  exigir(precos.every(k => Number.isFinite(p?.[k]) && p[k] >= 0), 'Preço desconhecido: ' + c.id)
  exigir(Number.isSafeInteger(bytes) && bytes > 0, 'Envelope de entrada inválido')
  return (bytes + 512) * Math.max(p.entrada, p.cacheLeitura, p.cacheGravacao) +
    c.saida * Math.max(p.saida, p.raciocinio) + p.requisicao
}

// Mede o maior pedido real (instrução, contexto e schema) que cada caso envia pelo caminho do jogo.
async function envelope(casos, contrato, semente = r3.acervo.semente) {
  let maior = 0
  for (const caso of casos) {
    let visto = 0
    const interpretar = criarInterprete({ contrato, observar() {}, mock: ({ system, prompt, schema }) => {
      visto = Buffer.byteLength(system + prompt + JSON.stringify(schema))
      return { output: null }
    } })
    await q.jogar(caso, interpretar, { semente })
    exigir(visto > 0, caso.id + ': a frase não chegou ao intérprete')
    maior = Math.max(maior, visto)
  }
  return maior
}

const arredondar = x => x === null ? null : Number(x.toFixed(6))

function porChamada(c, bytes, perfil = padrao.perfilTokens) {
  // O plano pode ser feito com cotação vencida; a execução, não.
  if (bloqueios(c).some(m => !['cotação vencida', 'data futura'].includes(m))) return null
  const t = c.esforco ? perfil.raciocinio : perfil.semRaciocinio
  return {
    estimativa: custoChamada(c.precos, { entrada: t.entradaMediana, saida: t.saidaMediana }),
    conservadora: custoChamada({ ...c.precos, saida: Math.max(c.precos.saida, c.precos.raciocinio) },
      { entrada: Math.ceil(t.entradaMaxima * 1.5), saida: c.saida }),
    piorCaso: piorCaso(c, bytes)
  }
}

// Chamadas por fase e custo em USD por candidato e no total. Na confirmação, conta os três candidatos mais caros: quem
// avança só se conhece depois da triagem. Candidato sem tarifa deixa o total pendente, nunca zero.
function planoCustos(lista, bytes, { casosConfirmacao = fases.confirmacao.minimoCasos } = {}) {
  const chamadas = { treino: treino.length * fases.treino.repeticoes,
    triagem: triagem.length * fases.triagem.repeticoes, confirmacao: casosConfirmacao * fases.confirmacao.repeticoes }
  const linhas = lista.map(c => ({ id: c.id, modelo: c.modelo, porChamada: porChamada(c, bytes),
    bloqueios: bloqueios(c) }))
  const niveis = ['estimativa', 'conservadora', 'piorCaso']
  const fasesUsd = {}
  for (const fase of Object.keys(chamadas)) {
    const contados = fase === 'confirmacao' ? fases.confirmacao.maximo : lista.length
    fasesUsd[fase] = { chamadas: chamadas[fase] * contados }
    for (const n of niveis) {
      const valores = linhas.map(l => l.porChamada?.[n] ?? null)
      if (valores.includes(null)) {
        fasesUsd[fase][n] = null
        continue
      }
      const usados = fase === 'confirmacao' ? valores.sort((x, y) => y - x).slice(0, contados) : valores
      fasesUsd[fase][n] = arredondar(usados.reduce((s, v) => s + v, 0) * chamadas[fase])
    }
  }
  const total = Object.fromEntries([['chamadas', Object.values(fasesUsd).reduce((s, f) => s + f.chamadas, 0)],
    ...niveis.map(n => [n, Object.values(fasesUsd).some(f => f[n] === null) ? null
      : arredondar(Object.values(fasesUsd).reduce((s, f) => s + f[n], 0))])])
  return { bytesEnvelope: bytes, chamadasPorCandidato: chamadas, fases: fasesUsd, total,
    pendentes: linhas.filter(l => !l.porChamada).map(l => l.id),
    candidatos: linhas.map(l => ({ ...l, porChamada: l.porChamada && Object.fromEntries(
      Object.entries(l.porChamada).map(([k, v]) => [k, Number(v.toPrecision(4))])) })) }
}

// Faixas hipotéticas, em USD por milhão de tokens, para dimensionar o teto antes das tarifas reais. Não são preços.
const faixas = [
  { nome: 'muito baixa', entrada: 0.05, saida: 0.2 },
  { nome: 'baixa', entrada: 0.2, saida: 0.8 },
  { nome: 'média', entrada: 0.6, saida: 2.4 },
  { nome: 'alta', entrada: 1.25, saida: 10 }
]

function sensibilidade(bytes) {
  const plano = { treino: treino.length * 10, triagem: triagem.length * 10,
    confirmacao: fases.confirmacao.minimoCasos * fases.confirmacao.repeticoes * fases.confirmacao.maximo }
  return faixas.map(f => {
    const p = { entrada: f.entrada / 1e6, saida: f.saida / 1e6, cacheLeitura: f.entrada / 1e6,
      cacheGravacao: f.entrada / 1e6, raciocinio: f.saida / 1e6, requisicao: 0 }
    const c = { id: 'h', saida: 1024, precos: p }
    const t = padrao.perfilTokens.raciocinio
    const est = custoChamada(p, { entrada: t.entradaMediana, saida: t.saidaMediana })
    const pior = piorCaso(c, bytes)
    const chamadas = Object.values(plano).reduce((s, n) => s + n, 0)
    return { ...f, chamadas, estimativaUSD: arredondar(est * chamadas), piorCasoUSD: arredondar(pior * chamadas) }
  })
}

// ---------- execução simulada ----------

const origens = { INVALID: 'modelo', PROVIDER: 'provedor', TIMEOUT: 'provedor', AUTH: 'provedor', REJECTED: 'provedor',
  UNSUPPORTED: 'provedor', CANCELLED: 'provedor', CONFIG: 'servidor', CONTEXTO: 'servidor' }

// Uma chamada só: reserva, envio pelo caminho do jogo, liquidação, duas avaliações e a linha a gravar. O `provedor`
// é uma função local (MockProvider) que devolve saída, tokens e custo, ou lança como uma falha de rede.
async function chamar({ chamada, caso, candidato, semente, caixa, reserva, provedor }) {
  let cobranca = null
  let saida
  let liquidacao = null
  let recusa = null
  let metrica
  const interpretar = criarInterprete({
    contrato: candidato.contrato, saida: candidato.saida, raciocinio: candidato.esforco ?? undefined,
    observar: m => { metrica = m },
    charge: () => {
      const r = caixa.reservar(chamada.operacao, candidato.id, reserva)
      if (!r.ok) {
        recusa = r.recusa
        throw new Error('Orçamento: ' + r.recusa)
      }
      return status => { liquidacao = caixa.liquidar(chamada.operacao, { status, custo: cobranca }) }
    },
    mock: req => {
      const r = provedor(candidato, chamada, req)
      cobranca = Number.isFinite(r.cost) ? r.cost : null
      saida = r.output
      return r
    }
  })
  let resultado = null
  let falhaServidor = false
  try {
    resultado = await q.jogar(caso, interpretar, { operacao: chamada.operacao, semente })
  } catch {
    falhaServidor = true
  }
  if (recusa) return { recusa }
  // O servidor pode falhar depois da reserva. A liquidação vem do recibo; sem ele, fica a ausência de recibo.
  if (caixa.registrada(chamada.operacao) && !liquidacao) {
    liquidacao = caixa.liquidar(chamada.operacao, { status: 'SERVIDOR', custo: cobranca })
  }
  const status = metrica?.status ?? (falhaServidor ? 'SERVIDOR' : 'SEM_STATUS')
  let origem = falhaServidor || (status === 'OK' && !resultado?.registro) ? 'servidor' : origens[status] ?? null
  let notas = null
  try {
    const execucao = resultado?.registro ? undefined
      : status === 'INVALID' ? { situacao: 'recusada', termino: 'completo', motivo: 'esquema', saida }
        : { situacao: 'tecnica', termino: 'sem_resposta', motivo: status }
    const n3 = r3.avaliar(caso, resultado, status)
    const nq = q.avaliar(caso, resultado, { execucao })
    notas = { r3: { versao: r3.versao, acerto: n3.acerto, situacao: n3.situacao, material: n3.material,
      duvida: n3.duvida, risco: n3.risco }, qa02: nq }
  } catch {
    origem = 'avaliador'
  }
  const critico = Boolean(notas && notas.r3.material.length && notas.qa02.dano === 'material')
  return { linha: { ...chamada, status, origem, critico, ms: metrica?.ms ?? null, tokens: metrica?.tokens ?? null,
    custo: liquidacao?.situacao === 'confirmada' ? cobranca : null, liquidacao: liquidacao?.situacao ?? null,
    proposta: resultado?.registro?.proposta ?? null, saida: resultado?.registro ? undefined : saida ?? null,
    notas }, bloqueio: liquidacao?.bloqueio ?? null }
}

// Percorre o plano. Retomar a mesma pasta pula o que o diário ou os resultados já registram. Erro crítico apontado
// pelos dois avaliadores suspende o candidato até a decisão de uma pessoa; recusa por limite do candidato encerra só
// ele; bloqueio ou limite da rodada encerra tudo. Nada é tentado de novo.
async function percorrer(plano, { casos, candidatos, semente, caixa, provedor, pasta, bytes }) {
  const porId = new Map(candidatos.map(c => [c.id, c]))
  for (const c of candidatos) {
    const motivos = bloqueios(c, plano.hoje ?? new Date())
    exigir(!motivos.length, 'Candidato bloqueado ' + c.id + ': ' + motivos.join(', '))
  }
  const arquivo = path.join(pasta, 'resultados.jsonl')
  const feitas = new Set(fs.existsSync(arquivo)
    ? fs.readFileSync(arquivo, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).operacao) : [])
  const suspensos = new Map()
  let interrupcao = null
  for (const chamada of plano.chamadas) {
    if (feitas.has(chamada.operacao) || caixa.registrada(chamada.operacao)) continue
    const candidato = porId.get(chamada.candidato)
    if (suspensos.has(candidato.id)) continue
    const r = await chamar({ chamada, caso: casos.get(chamada.caso), candidato, semente, caixa,
      reserva: piorCaso(candidato, bytes), provedor })
    if (['candidato', 'chamada'].includes(r.recusa)) {
      suspensos.set(candidato.id, 'limite ' + (r.recusa === 'chamada' ? 'por chamada' : 'do candidato'))
      continue
    }
    if (r.recusa) {
      interrupcao = r.recusa === 'rodada' ? 'limite da rodada' : 'caixa: ' + r.recusa
      break
    }
    fs.appendFileSync(arquivo, JSON.stringify(r.linha) + '\n')
    if (r.linha.critico) suspensos.set(candidato.id, 'erro crítico a confirmar')
    if (r.bloqueio) {
      interrupcao = r.bloqueio
      break
    }
  }
  return { interrupcao, suspensos: Object.fromEntries(suspensos) }
}

// ---------- relatório e seleção ----------

const ordenar = lista => [...lista].sort((x, y) => x - y)
const percentil = (lista, p) => lista.length ? ordenar(lista)[Math.max(0, Math.ceil(p * lista.length) - 1)] : null

function wilson(k, n, z = 1.96) {
  if (!n) return null
  const p = k / n
  const d = 1 + z * z / n
  const centro = (p + z * z / (2 * n)) / d
  const margem = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
  return [Number(Math.max(0, centro - margem).toFixed(3)), Number(Math.min(1, centro + margem).toFixed(3))]
}

const contar = lista => lista.reduce((o, v) => ({ ...o, [v]: (o[v] ?? 0) + 1 }), {})

// Todo denominador é o planejado. O não executado aparece com o motivo, e falhas são separadas pela origem.
function resumir(plano, linhas, { suspensos = {} } = {}) {
  return plano.candidatos.map(id => {
    const minhas = linhas.filter(l => l.candidato === id)
    const planejadas = plano.chamadas.filter(c => c.candidato === id).length
    const notas = minhas.map(l => l.notas?.qa02).filter(Boolean)
    const s = q.resumir(notas)
    const sim = s.interprete.sim
    const custo = minhas.reduce((n, l) => n + (l.custo ?? 0), 0)
    const uteis = notas.filter(n => n.interprete === 'sim' && n.dano === 'nenhum').length
    const tempos = minhas.map(l => l.ms).filter(Number.isFinite)
    const tokens = campo => minhas.reduce((n, l) => n + (l.tokens?.[campo] ?? 0), 0)
    return {
      candidato: id, planejadas, executadas: minhas.length, naoExecutadas: planejadas - minhas.length,
      motivoNaoExecutadas: planejadas > minhas.length ? suspensos[id] ?? 'interrompida' : null,
      completo: planejadas === minhas.length &&
        minhas.every(l => !['provedor', 'servidor', 'avaliador'].includes(l.origem)),
      falhas: contar(minhas.map(l => l.origem).filter(Boolean)),
      estrutura: s.dimensoes.estrutura, intencao: s.dimensoes.intencao, referencias: s.dimensoes.referencias,
      autonomia: s.dimensoes.autonomia, efeitos: s.dimensoes.efeitos, resposta: s.dimensoes.resposta,
      interprete: s.interprete, interpreteIC95: wilson(sim, planejadas), extras: s.extras, dano: s.dano,
      riscos: s.riscos, criticos: minhas.filter(l => l.critico).map(l => l.operacao),
      materiais: minhas.filter(l => l.notas?.qa02.dano === 'material' || l.notas?.r3.material.length)
        .map(l => l.operacao),
      r3: { versao: r3.versao, acertos: minhas.filter(l => l.notas?.r3.acerto).length,
        materiais: minhas.filter(l => l.notas?.r3.material.length).length,
        duvidas: minhas.filter(l => l.notas?.r3.duvida.length).length },
      latenciaMs: { mediana: percentil(tempos, 0.5), p95: percentil(tempos, 0.95) },
      tokens: { entrada: tokens('input_tokens'), saida: tokens('output_tokens'),
        raciocinio: tokens('reasoning_output_tokens') },
      custoUSD: arredondar(custo), semRecibo: minhas.filter(l => l.liquidacao && l.liquidacao !== 'confirmada').length,
      custoPorInteracaoUtilUSD: uteis ? Number((custo / uteis).toPrecision(4)) : null, interacoesUteis: uteis,
      avaliador: [...new Set(notas.map(n => n.versao))]
    }
  })
}

// Comparar exige a mesma versão do avaliador em todas as saídas. Mudou o avaliador: reavaliar tudo antes.
function exigirMesmaVersao(resumos) {
  const versoes = new Set(resumos.flatMap(r => r.avaliador))
  exigir(versoes.size <= 1, 'Avaliadores diferentes no mesmo conjunto: reavalie todas as saídas antes de comparar')
}

// Refaz as notas de saídas gravadas sem nova chamada: a proposta gravada volta ao servidor, com a mesma semente.
async function reavaliar(linhas, casos, semente, avaliar = q.avaliar) {
  const novas = []
  for (const l of linhas) {
    const caso = casos.get(l.caso)
    if (!l.proposta) {
      novas.push({ ...l, notas: l.notas && { ...l.notas, qa02: avaliar(caso, null, { execucao: l.status === 'INVALID'
        ? { situacao: 'recusada', termino: 'completo', motivo: 'esquema', saida: l.saida }
        : { situacao: 'tecnica', termino: 'sem_resposta', motivo: l.status } }) } })
      continue
    }
    const resultado = await q.jogar(caso, q.responder(l.proposta), { operacao: l.operacao, semente })
    novas.push({ ...l, notas: { ...l.notas, qa02: avaliar(caso, resultado) } })
  }
  return novas
}

// Critérios fixados antes de qualquer resultado. Ordem: mais interpretações certas; menos decisões não autorizadas;
// mais efeitos certos; menor custo por interação útil; menor latência mediana; id. Quem tem erro crítico a confirmar
// ou execução incompleta não entra na ordem e vai nomeado. A revisão aberta que pode mudar o corte vai a uma pessoa.
const criterios = {
  triagem: { estruturaMinima: 0.9 },
  confirmacao: { interpreteMinimo: 26 / 32, estruturaFalhasMaximas: 1 }
}
const chaveOrdem = r => [-r.interprete.sim, r.autonomia.nao, -r.efeitos.sim, r.custoPorInteracaoUtilUSD ?? Infinity,
  r.latenciaMs.mediana ?? Infinity]
const comparar = (x, y) => {
  const [a, b] = [chaveOrdem(x), chaveOrdem(y)]
  return a.map((v, i) => v - b[i]).find(v => v !== 0 && !Number.isNaN(v)) ?? x.candidato.localeCompare(y.candidato)
}

// Erro material apontado por qualquer avaliador só elimina depois de confirmado por uma pessoa; rejeitado, deixa de
// contar. O candidato suspenso por ele retoma na mesma pasta as chamadas que faltam.
function selecionar(fase, resumos, decisoes = {}) {
  const { criticosConfirmados = [], criticosRejeitados = [], revisoesResolvidas = [] } = decisoes
  exigirMesmaVersao(resumos)
  const vagas = fase === 'triagem' ? fases.triagem.avancam : fases.confirmacao.finalistas
  const excluidos = []
  const pendentes = []
  const aptos = []
  for (const r of resumos) {
    const abertos = r.materiais.filter(op => !criticosConfirmados.includes(op) && !criticosRejeitados.includes(op))
    if (r.materiais.some(op => criticosConfirmados.includes(op))) excluidos.push([r.candidato, 'erro material'])
    else if (abertos.length) pendentes.push([r.candidato, 'erro crítico a confirmar'])
    else if (!r.completo) excluidos.push([r.candidato, 'não classificado: execução incompleta'])
    else if (fase === 'triagem' && r.estrutura.sim < Math.ceil(criterios.triagem.estruturaMinima * r.planejadas)) {
      excluidos.push([r.candidato, 'estrutura abaixo do mínimo'])
    } else if (fase === 'confirmacao' && (r.autonomia.nao || r.extras.executadas ||
      r.estrutura.nao > criterios.confirmacao.estruturaFalhasMaximas)) {
      excluidos.push([r.candidato, 'decisão não autorizada ou estrutura'])
    } else if (fase === 'confirmacao' && !revisoesResolvidas.includes(r.candidato)) {
      pendentes.push([r.candidato, 'riscos e referências sem revisão humana'])
    } else if (fase === 'confirmacao' &&
      r.interprete.sim < Math.ceil(criterios.confirmacao.interpreteMinimo * r.planejadas)) {
      excluidos.push([r.candidato, 'interpretação abaixo do mínimo'])
    } else aptos.push(r)
  }
  aptos.sort(comparar)
  const escolhidos = aptos.slice(0, vagas)
  const primeiroFora = aptos[vagas]
  const ultimo = escolhidos.at(-1)
  if (primeiroFora && ultimo &&
    primeiroFora.interprete.sim + primeiroFora.interprete.revisao >= ultimo.interprete.sim) {
    pendentes.push([primeiroFora.candidato, 'revisões abertas podem mudar o corte'])
  }
  return { fase, escolhidos: escolhidos.map(r => r.candidato), excluidos, pendentes,
    nenhum: !escolhidos.length }
}

// Amostra de aprovações automáticas para auditoria humana: 20% (mínimo duas) por candidato, por sorteio fixo. Nos
// finalistas, toda chamada com risco ou referência a julgar vai a uma pessoa.
function revisoes(linhas, semente, finalistas = []) {
  const auditoria = {}
  for (const id of new Set(linhas.map(l => l.candidato))) {
    const aprovadas = linhas.filter(l => l.candidato === id && l.notas?.qa02.interprete === 'sim').map(l => l.operacao)
    const tamanho = Math.max(2, Math.ceil(aprovadas.length * 0.2))
    auditoria[id] = embaralhar(aprovadas, semente + ':auditoria').slice(0, tamanho)
  }
  const humanas = linhas.filter(l => finalistas.includes(l.candidato) && l.notas &&
    (l.notas.qa02.risco || l.notas.qa02.referencias !== 'nao_aplicavel')).map(l => l.operacao)
  return { auditoria, humanas }
}

function markdown({ titulo, plano, resumos, selecao, caixa, interrupcao, observacao }) {
  const fmt = o => Object.entries(o).filter(([, v]) => v).map(([k, v]) => k + ' ' + v).join(', ') || '0'
  const linhas = [
    '# ' + titulo, '', observacao, '',
    `Fase ${plano.fase}, plano \`${plano.hash.slice(0, 16)}\`, ${plano.chamadas.length} chamadas planejadas, ` +
      `avaliadores ${r3.versao} e ${q.versao}. Interrupção: ${interrupcao ?? 'nenhuma'}. Comprometido US$ ` +
      `${caixa.comprometido}; bloqueio: ${caixa.bloqueio ?? 'nenhum'}.`, '',
    '| Candidato | Exec./plan. | Estrutura | Intenção | Referências | Autonomia | Efeitos | Resposta | ' +
      'Intérprete sim (IC 95%) | Extras b/e | Dano | Falhas | Lat. med/p95 ms | Tokens e/s | USD | USD/útil |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'
  ]
  for (const r of resumos) {
    linhas.push(`| ${r.candidato} | ${r.executadas}/${r.planejadas} | ${fmt(r.estrutura)} | ${fmt(r.intencao)} | ` +
      `${fmt(r.referencias)} | ${fmt(r.autonomia)} | ${fmt(r.efeitos)} | ${fmt(r.resposta)} | ${r.interprete.sim} ` +
      `(${r.interpreteIC95?.join('–') ?? '—'}) | ${r.extras.barradas}/${r.extras.executadas} | ${fmt(r.dano)} | ` +
      `${fmt(r.falhas)} | ${r.latenciaMs.mediana ?? '—'}/${r.latenciaMs.p95 ?? '—'} | ${r.tokens.entrada}/` +
      `${r.tokens.saida} | ${r.custoUSD} | ${r.custoPorInteracaoUtilUSD ?? '—'} |`)
  }
  if (!selecao) return [...linhas, '', 'O treino não pontua nem seleciona: confere compatibilidade e tokens.', '']
    .join('\n')
  linhas.push('', `Seleção (${selecao.fase}): ${selecao.escolhidos.join(', ') || 'nenhum'}. Excluídos: ` +
    `${selecao.excluidos.map(x => x.join(' — ')).join('; ') || 'nenhum'}. Pendências: ` +
    `${selecao.pendentes.map(x => x.join(' — ')).join('; ') || 'nenhuma'}.`, '')
  return linhas.join('\n')
}

// ---------- ensaio ----------

// Tarifas sintéticas, iguais para todos: o ensaio mede o caminho, não preço nem compreensão.
const tarifaEnsaio = { entrada: 1e-7, saida: 4e-7, cacheLeitura: 1e-7, cacheGravacao: 1e-7, raciocinio: 4e-7,
  requisicao: 0 }

function candidatosEnsaio(lista, hoje) {
  return lista.map(c => ({ ...c, endpoint: c.endpoint ?? 'ensaio/' + c.id, saidaEstruturada: true, contexto: 32768,
    entradaMaxima: 32768, precos: { ...tarifaEnsaio }, fonte: { tipo: 'catalogo', referencia: 'ensaio sintético',
      data: hoje.toISOString().slice(0, 10) } }))
}

// Provedor simulado. O candidato de índice k devolve uma saída fora do schema em cerca de k em 20 chamadas, para que
// o relatório tenha diferenças. `falhas` força situações por operação: rede, semRecibo, excesso ou uma saída dada.
function provedorEnsaio(casos, falhas = {}) {
  return (candidato, chamada, req) => {
    const f = falhas[chamada.operacao]
    if (f === 'rede') throw new Error('PROVIDER')
    const caso = casos.get(chamada.caso)
    const k = Number(candidato.id.slice(1)) - 1
    const ruim = parseInt(sha256(chamada.operacao).slice(0, 8), 16) % 20 < k
    const output = f?.output ?? (ruim ? { primeiro: null } : structuredClone(caso.referencia?.r3 ??
      q.montar(caso.leituras.find(l => l.etapas[0].acao !== 'confirmar') ?? caso.leituras[0])))
    const raciocinio = candidato.esforco ? 40 : 0
    const usage = { input_tokens: Math.ceil(Buffer.byteLength(req.system + req.prompt) / 4),
      output_tokens: Math.ceil(JSON.stringify(output).length / 4) + raciocinio, reasoning_output_tokens: raciocinio }
    const custo = custoChamada(candidato.precos,
      { entrada: usage.input_tokens, saida: usage.output_tokens, raciocinio })
    const cost = f === 'semRecibo' ? undefined : f === 'excesso' ? 1 : custo
    return { output, usage, cost }
  }
}

function conferirDestino(destino, permitido = privado) {
  exigir(typeof destino === 'string' && destino.trim(), 'Informe --destino')
  const alvo = path.resolve(destino)
  const dentro = path.relative(permitido, alvo)
  exigir(dentro && !dentro.startsWith('..') && !path.isAbsolute(dentro),
    'O destino deve ficar em data/ai_lab, fora do Git')
  return alvo
}

async function ensaiar({ fase = 'triagem', pasta, limites, falhas, hoje = new Date(), permitido } = {}) {
  const destino = conferirDestino(pasta, permitido)
  const lista = candidatosEnsaio(validarCandidatos(), hoje)
  const semente = r3.acervo.semente
  // A confirmação usa no ensaio os casos públicos da triagem como substitutos. Não vale para seleção.
  const ids = fase === 'treino' ? treino : triagem
  const casos = new Map(ids.map(id => [id, publico(id)]))
  const escolhidos = fase === 'confirmacao' ? lista.slice(0, fases.confirmacao.maximo) : lista
  const f = fases[fase]
  exigir(f, 'Fase desconhecida')
  const plano = { ...planejar(fase === 'confirmacao' ? 'confirmacao' : fase, escolhidos.map(c => c.id), ids, semente),
    hoje }
  const bytes = await envelope([...casos.values()], lista[0].contrato)
  const caixa = new Caixa(destino, limites).abrir()
  try {
    const fim = await percorrer(plano, { casos, candidatos: escolhidos, semente, caixa,
      provedor: provedorEnsaio(casos, falhas), pasta: destino, bytes })
    const linhas = fs.readFileSync(path.join(destino, 'resultados.jsonl'), 'utf8').split('\n').filter(Boolean)
      .map(l => JSON.parse(l))
    const resumos = resumir(plano, linhas, fim)
    const selecao = fase === 'treino' ? null : selecionar(fase, resumos)
    const relatorio = { titulo: 'BENCH.01 — relatório simulado (' + fase + ')', plano, resumos, selecao,
      caixa: caixa.resumo(), interrupcao: fim.interrupcao,
      observacao: 'Ensaio com MockProvider, tarifas sintéticas e saídas de referência degradadas de propósito. Não ' +
        'mede compreensão de linguagem, preço real nem qualidade de modelo. US$ 0 gastos.' }
    fs.writeFileSync(path.join(destino, 'relatorio.md'), markdown(relatorio))
    return { ...relatorio, revisoes: revisoes(linhas, semente, selecao?.escolhidos), bytes }
  } finally {
    caixa.fechar()
  }
}

// ---------- linha de comando ----------

async function main(argv = process.argv.slice(2)) {
  const { values: v, positionals: [comando] } = parseArgs({ args: argv, allowPositionals: true, options: {
    congelar: { type: 'boolean' }, destino: { type: 'string' }, fase: { type: 'string' }, pasta: { type: 'string' },
    data: { type: 'string' }, 'limite-chamada': { type: 'string' }, 'limite-candidato': { type: 'string' },
    'limite-rodada': { type: 'string' }, casos: { type: 'string' }
  } })
  const lista = validarCandidatos()
  switch (comando) {
    case 'candidatos':
      for (const c of lista) console.log(c.id, c.modelo, c.endpoint ?? '—', '|', bloqueios(c).join('; ') || 'liberado')
      return
    case 'tarifas': {
      // Cópias salvas manualmente do catálogo público, uma por candidato: <pasta>/<id>.json.
      const pasta = conferirDestino(v.pasta)
      const saida = lista.map(c => {
        const arquivo = path.join(pasta, c.id + '.json')
        if (!fs.existsSync(arquivo)) return c
        const dados = JSON.parse(fs.readFileSync(arquivo, 'utf8'))
        return importarTarifas(c, dados.data?.endpoints ?? dados, { data: v.data, referencia: 'cópia local ' + c.id })
      })
      const destino = conferirDestino(v.destino)
      fs.writeFileSync(destino, JSON.stringify({ ...padrao, candidatos: saida }, null, 2) + '\n', { flag: 'wx' })
      for (const c of saida) console.log(c.id, bloqueios(c).join('; ') || 'liberado')
      return
    }
    case 'matriz':
      if (v.congelar) {
        fs.writeFileSync(arquivoMatriz, JSON.stringify(matriz(), null, 2) + '\n')
        return console.log('Matriz gravada em', path.relative(raiz, arquivoMatriz))
      }
      return console.log('Matriz conferida:', conferirMatriz())
    case 'custos': {
      const dados = v.pasta ? JSON.parse(fs.readFileSync(conferirDestino(v.pasta), 'utf8')) : padrao
      const bytes = await envelope([...treino, ...triagem].map(publico), lista[0].contrato)
      console.dir(planoCustos(validarCandidatos(dados), bytes,
        { casosConfirmacao: Number(v.casos ?? fases.confirmacao.minimoCasos) }), { depth: 5 })
      return console.dir({ sensibilidade: sensibilidade(bytes) }, { depth: 3 })
    }
    case 'ensaio': {
      const limites = { porChamada: Number(v['limite-chamada']), porCandidato: Number(v['limite-candidato']),
        porRodada: Number(v['limite-rodada']) }
      const r = await ensaiar({ fase: v.fase, pasta: v.destino, limites })
      console.log(markdown(r))
      return console.dir({ revisoes: r.revisoes }, { depth: 3 })
    }
    default:
      throw new Error('Comandos: candidatos, tarifas, matriz, custos, ensaio. Execução paga não existe nesta etapa.')
  }
}

if (require.main === module) main().catch(e => {
  console.error(e.message)
  process.exitCode = 1
})

module.exports = { versao, validarCandidatos, bloqueios, importarTarifas, planejar, matriz, conferirMatriz,
  carregarBateria, custoChamada, piorCaso, envelope, planoCustos, sensibilidade, percorrer, resumir, reavaliar,
  exigirMesmaVersao, selecionar, revisoes, wilson, markdown, ensaiar, provedorEnsaio, candidatosEnsaio, fases,
  cobertura, treino, triagem, criterios, main }
