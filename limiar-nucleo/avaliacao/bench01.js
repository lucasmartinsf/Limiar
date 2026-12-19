'use strict'

// NÚCLEO.BENCH.01: comparação econômica do intérprete, só preparação offline. Doze candidatos em três categorias,
// cotados por cópias locais do catálogo público com uma política de escolha de endpoint fixada antes; matriz, plano de
// custos e limites, critérios de seleção e um ensaio completo com MockProvider. O intérprete é sempre criado com o
// provedor simulado: não há caminho de tráfego pago neste módulo. Veja docs/BENCH-01.md.
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { parseArgs } = require('node:util')
const { price } = require('../../ai/router-budget')
const { criarInterprete, contratos } = require('../servidor/interprete')
const { exigir } = require('../nucleo/integridade')
const { Caixa, operacionais } = require('./bench01-caixa')
// Situações de falha operacional isolada (BENCH.01.2): suspendem o candidato, sem nota de qualidade.
const situacoesOperacionais = Object.values(operacionais)
const rotulosFalha = { tempo_esgotado: 'tempo esgotado', limite_taxa: 'limite de taxa (HTTP 429)',
  erro_provedor: 'erro do provedor (HTTP 5xx)' }
const descreverSuspensao = s => (rotulosFalha[s.falha] ?? s.falha) + ' em ' + s.operacao
const r3 = require('./r3')
const q = require('./qa02')
const padrao = require('../dados/avaliacao/bench01-candidatos.json')

const versao = 'bench01.2'
const raiz = path.join(__dirname, '..', '..')
const nucleo = path.join(__dirname, '..')
const privado = path.join(raiz, 'data', 'ai_lab')
const arquivoMatriz = path.join(nucleo, 'dados', 'avaliacao', 'bench01-matriz.json')
const sha256 = dados => createHash('sha256').update(dados).digest('hex')
const resumo = valor => sha256(JSON.stringify(valor))
const fonte = arquivo => sha256(fs.readFileSync(path.join(nucleo, arquivo), 'utf8').replace(/\r\n/g, '\n'))
const hora = 3600000
const arredondar = x => x === null ? null : Number(x.toFixed(6))
const precisao = x => x === null || x === undefined ? null : Number(x.toPrecision(4))

// ---------- candidatos ----------

const precos = ['entrada', 'saida', 'cacheLeitura', 'cacheGravacao', 'raciocinio', 'requisicao']
const esforcos = [null, 'low', 'medium', 'high']
const categorias = { economica: 'Econômica', custoBeneficio: 'Custo-benefício', referencia: 'Referência' }
const precisoes = { int4: 1, fp4: 2, mxfp4: 2, nvfp4: 2, fp6: 3, int8: 4, fp8: 5, bf16: 6, fp16: 6, fp32: 7 }
const quantidade = 12
const identidade = ({ id, categoria, modelo, endpoint, contrato, esforco, saida }) =>
  ({ id, categoria, modelo, endpoint, contrato, esforco, saida })

function validarCandidatos(dados = padrao) {
  const lista = dados.candidatos
  exigir(Array.isArray(lista) && lista.length === quantidade, 'A lista tem doze candidatos')
  exigir(new Set(lista.map(c => c.id)).size === quantidade && new Set(lista.map(c => c.modelo)).size === quantidade,
    'Candidatos repetidos')
  exigir(new Set(lista.map(c => c.contrato)).size === 1, 'Todos os candidatos usam o mesmo contrato')
  for (const c of lista) {
    // Variante com dois-pontos (:batch, :tee, :online…) muda roteamento ou preço: não entra.
    exigir(/^c\d{2}$/.test(c.id) && Object.hasOwn(categorias, c.categoria) &&
      /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(c.modelo) && !c.modelo.startsWith('openrouter/'),
    'Candidato inválido: ' + c.id)
    exigir(Object.hasOwn(contratos, c.contrato), 'Contrato desconhecido: ' + c.id)
    exigir(esforcos.includes(c.esforco) && Number.isSafeInteger(c.saida) && c.saida >= 256 && c.saida <= 8192 &&
      typeof c.justificativa === 'string' && Boolean(c.justificativa.trim()),
    'Esforço, saída ou justificativa inválidos: ' + c.id)
    exigir(c.precisaoMinima === null || Object.hasOwn(precisoes, c.precisaoMinima), 'Precisão mínima inválida: ' + c.id)
    exigir(c.precos && Object.keys(c.precos).length === precos.length && precos.every(k => Object.hasOwn(c.precos, k)),
      'Preços incompletos: ' + c.id)
    exigir(['local', 'proposta', 'catalogo'].includes(c.fonte?.tipo) && Array.isArray(c.alternativas) &&
      Array.isArray(c.lacunas), 'Fonte, alternativas ou lacunas ausentes: ' + c.id)
  }
  exigir(Object.keys(categorias).every(k => lista.some(c => c.categoria === k)), 'Categoria sem candidato')
  return lista
}

// Desconhecido, incompatível ou vencido bloqueia. Só uma cotação do catálogo com data e hora, dentro da validade em
// horas, libera o candidato.
function bloqueios(c, hoje = new Date(), validade = padrao.validadeHoras) {
  const motivos = []
  const falta = (ok, motivo) => { if (!ok) motivos.push(motivo) }
  const catalogo = c.fonte?.tipo === 'catalogo'
  falta(catalogo, 'sem cotação do catálogo público')
  falta(typeof c.endpoint === 'string' && Boolean(c.endpoint.trim()),
    catalogo ? 'nenhum endpoint compatível no catálogo' : 'endpoint desconhecido')
  falta(c.saidaEstruturada === true,
    c.saidaEstruturada === false ? 'sem saída estruturada no catálogo' : 'saída estruturada não confirmada')
  falta(Number.isSafeInteger(c.contexto) && c.contexto > c.saida, 'contexto desconhecido')
  falta(Number.isSafeInteger(c.entradaMaxima) && c.entradaMaxima > 0, 'entrada máxima desconhecida')
  const sem = precos.filter(k => !(Number.isFinite(c.precos?.[k]) && c.precos[k] >= 0))
  falta(!sem.length, 'preço desconhecido: ' + sem.join(', '))
  falta(!(c.precos?.entrada === 0 && c.precos?.saida === 0), 'tarifa zerada')
  const data = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(c.fonte?.data ?? '') ? Date.parse(c.fonte.data)
    : NaN
  if (!Number.isFinite(data)) motivos.push('fonte sem data e hora')
  else if (data > hoje.getTime()) motivos.push('data futura')
  else if (hoje.getTime() - data > validade * hora) motivos.push('cotação vencida')
  return motivos
}

// ---------- cotação ----------

// Política de escolha de endpoint, fixada antes de qualquer resultado. Eliminatórias: disponível (status 0); tag folha,
// que a restrição por tag não estenda a outra variante; structured_outputs, response_format e max_tokens; controle de
// esforço quando há esforço; saída máxima, contexto e entrada suficientes; quantização não abaixo da mínima declarada
// (desconhecida só no fornecedor do próprio autor); tarifa inteira legível. Preferências, em ordem: disponibilidade de
// 95% no último dia; fornecedor do próprio autor; nível padrão, depois flex, depois priority; menor custo estimado por
// chamada; retenção (ZDR sem retenção de segurança, ZDR com ela, fora da lista); tag em ordem alfabética.
const politica = 'bench01-endpoint.1'
const ativos = ['prompt', 'completion', 'internal_reasoning', 'request', 'input_cache_read', 'input_cache_write',
  'input_cache_write_1h']
// Cobranças que um pedido só de texto, com plugins desligados, não dispara.
const inativos = ['web_search', 'image', 'audio', 'video', 'input_audio_cache', 'audio_output', 'image_output']
const condicoes = ['min_prompt_tokens', 'utc_start', 'utc_end', 'utc_days']
const niveis = { padrao: 0, flex: 1, priority: 2 }
const primeiraParte = { openai: ['OpenAI'], anthropic: ['Anthropic'], google: ['Google', 'Google AI Studio'],
  qwen: ['Alibaba'], deepseek: ['DeepSeek'], upstage: ['Upstage'], mistralai: ['Mistral'] }
const disponibilidadeMinima = 95
const moldura = 512
const origemCatalogo = 'https://openrouter.ai/api/v1/models/'
const nivel = e => e.service_tier == null ? 'padrao' : String(e.service_tier)
const doAutor = (modelo, e) => (primeiraParte[modelo.split('/')[0]] ?? []).includes(e.provider_name)

function lerPrecos(p) {
  const v = {}
  for (const k of ativos) {
    if (!Object.hasOwn(p, k)) continue
    const x = price(p[k])
    if (x === null) return null
    v[k] = x
  }
  return v
}

// Categoria ausente não tem cobrança separada: cache sai pela entrada, raciocínio pela saída.
const completar = v => ({ entrada: v.prompt, saida: v.completion, cacheLeitura: v.input_cache_read ?? v.prompt,
  cacheGravacao: Math.max(v.input_cache_write ?? v.prompt, v.input_cache_write_1h ?? 0),
  raciocinio: v.internal_reasoning ?? v.completion, requisicao: v.request ?? 0 })

// Tarifa efetiva para pedidos de até `entrada` tokens. Sobreposição por tamanho só conta se o pedido puder alcançá-la;
// por horário vale a mais cara. Gravação de cache de 1 h conta como gravação; desconto é ignorado e fica o preço
// cheio. Componente desconhecido recusa o endpoint.
function tarifar(pricing, entrada) {
  if (!pricing || typeof pricing !== 'object') return { motivo: 'sem tarifa' }
  const estranhos = Object.keys(pricing).filter(k => ![...ativos, ...inativos, 'discount', 'overrides'].includes(k))
  if (estranhos.length) return { motivo: 'componente de tarifa desconhecido: ' + estranhos.join(', ') }
  const base = lerPrecos(pricing)
  if (!base || base.prompt === undefined || base.completion === undefined) return { motivo: 'tarifa ilegível' }
  const sobre = pricing.overrides ?? []
  if (!Array.isArray(sobre)) return { motivo: 'sobreposição de tarifa ilegível' }
  const avisos = []
  let efetiva = completar(base)
  for (const o of sobre) {
    const tipo = Object.keys(o ?? {}).filter(k => !ativos.includes(k) && !inativos.includes(k))
    const valores = o && typeof o === 'object' ? lerPrecos(o) : null
    if (!valores || !tipo.length || tipo.some(k => !condicoes.includes(k)) ||
      (tipo.includes('min_prompt_tokens') && tipo.length > 1)) return { motivo: 'sobreposição de tarifa desconhecida' }
    if (tipo[0] === 'min_prompt_tokens') {
      if (!Number.isSafeInteger(o.min_prompt_tokens)) return { motivo: 'sobreposição de tarifa ilegível' }
      if (o.min_prompt_tokens > entrada) {
        avisos.push('sobreposição a partir de ' + o.min_prompt_tokens + ' tokens não alcançada')
        continue
      }
    } else avisos.push('sobreposição por horário: vale a mais cara')
    const outra = completar({ ...base, ...valores })
    efetiva = Object.fromEntries(precos.map(k => [k, Math.max(efetiva[k], outra[k])]))
  }
  if (Object.hasOwn(pricing, 'input_cache_write_1h')) avisos.push('gravação de cache de 1 h conta como gravação')
  if (pricing.discount) avisos.push('desconto de ' + pricing.discount + ' ignorado: vale o preço cheio')
  const outras = Object.fromEntries(inativos.filter(k => price(pricing[k])).map(k => [k, pricing[k]]))
  return { precos: efetiva, avisos: [...new Set(avisos)], outras }
}

function avaliarEndpoint(e, todos, c, entrada) {
  const motivos = []
  const params = e.supported_parameters ?? []
  if (e.status != null && e.status !== 0) motivos.push('indisponível (status ' + e.status + ')')
  if (!e.tag) motivos.push('sem tag')
  else if (todos.some(o => o !== e && (o.tag === e.tag || o.tag?.startsWith(e.tag + '/')))) {
    motivos.push('tag ambígua: a restrição por tag alcançaria outra variante')
  }
  for (const p of ['structured_outputs', 'response_format', 'max_tokens']) {
    if (!params.includes(p)) motivos.push('sem ' + p)
  }
  if (c.esforco && !(params.includes('reasoning') && params.includes('reasoning_effort'))) {
    motivos.push('sem controle de esforço de raciocínio')
  }
  if (c.esforco && Array.isArray(e.supported_reasoning_efforts) && !e.supported_reasoning_efforts.includes(c.esforco)) {
    motivos.push('esforço ' + c.esforco + ' não aceito')
  }
  if (e.max_completion_tokens != null && e.max_completion_tokens < c.saida) {
    motivos.push('saída máxima abaixo da pedida')
  }
  if (!Number.isSafeInteger(e.context_length) || e.context_length < entrada + c.saida) motivos.push('contexto curto')
  if (e.max_prompt_tokens != null && e.max_prompt_tokens < entrada) motivos.push('entrada máxima curta')
  if (c.precisaoMinima) {
    const p = precisoes[e.quantization]
    if (!p && !doAutor(c.modelo, e)) motivos.push('quantização desconhecida fora do fornecedor do autor')
    else if (p && p < precisoes[c.precisaoMinima]) {
      motivos.push('quantização ' + e.quantization + ' abaixo de ' + c.precisaoMinima)
    }
  }
  const tarifa = tarifar(e.pricing, entrada)
  if (tarifa.motivo) motivos.push(tarifa.motivo)
  return { motivos, tarifa }
}

// Aplica a política a uma cópia local dos endpoints do modelo (resposta pública /models/<id>/endpoints). Não consulta a
// rede. `entrada` é o maior pedido possível em tokens; `zdr` e `provedores`, as listas públicas do mesmo dia.
function cotar(c, catalogo, { data, hash, entrada, zdr = [], provedores = [], perfil = padrao.perfilTokens }) {
  exigir(catalogo?.id === c.modelo && Array.isArray(catalogo.endpoints),
    'Catálogo ilegível ou de outro modelo: ' + c.id)
  exigir(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(data ?? ''), 'Informe data e hora UTC da cópia do catálogo')
  exigir(/^[a-f0-9]{64}$/.test(hash ?? '') && Number.isSafeInteger(entrada) && entrada > 0,
    'Hash ou envelope inválidos')
  const t = c.esforco ? perfil.raciocinio : perfil.semRaciocinio
  // Uma cotação nova substitui a anterior inteira: nada de endpoint, tarifa ou retenção antigos sobra no candidato.
  const intencao = Object.fromEntries(Object.entries(c).filter(([k]) => !camposCotacao.includes(k)))
  const avaliados = catalogo.endpoints.map(e => ({ e, ...avaliarEndpoint(e, catalogo.endpoints, c, entrada) }))
  const aptos = avaliados.filter(a => !a.motivos.length).map(a => {
    const z = zdr.find(x => x.model_id === a.e.model_id && x.tag === a.e.tag) ?? null
    const custo = custoChamada(a.tarifa.precos, { entrada: t.entradaMediana, saida: t.saidaMediana })
    const chave = [a.e.uptime_last_1d == null || a.e.uptime_last_1d >= disponibilidadeMinima ? 0 : 1,
      doAutor(c.modelo, a.e) ? 0 : 1, niveis[nivel(a.e)] ?? 3, custo, z ? (z.safety_retention ? 1 : 0) : 2]
    return { ...a, z, custo, chave }
  }).sort((x, y) => x.chave.map((v, i) => v - y.chave[i]).find(v => v !== 0) ?? x.e.tag.localeCompare(y.e.tag))
  const fonteCatalogo = { tipo: 'catalogo', url: origemCatalogo + c.modelo + '/endpoints', versaoApi: 'v1', data, hash }
  const cotacao = { politica, entradaMaxima: entrada,
    aptos: aptos.map(a => ({ tag: a.e.tag, provedor: a.e.provider_name ?? null, nivel: nivel(a.e),
      disponibilidade1d: arred(a.e.uptime_last_1d), custoEstimado: precisao(a.custo) })),
    descartados: avaliados.filter(a => a.motivos.length).map(a => ({ tag: a.e.tag ?? null,
      provedor: a.e.provider_name ?? null, motivos: a.motivos })) }
  const [m] = aptos
  if (!m) {
    const estruturada = catalogo.endpoints.some(e => (e.supported_parameters ?? []).includes('structured_outputs'))
    return { ...intencao, endpoint: null, saidaEstruturada: estruturada ? null : false, contexto: null,
      entradaMaxima: null, precos: Object.fromEntries(precos.map(k => [k, null])), fonte: fonteCatalogo, cotacao }
  }
  const p = provedores.find(x => x.slug === m.e.tag.split('/')[0])
  return { ...intencao, endpoint: m.e.tag, provedor: m.e.provider_name ?? null, nivel: nivel(m.e),
    quantizacao: m.e.quantization ?? null, versaoModelo: String(m.e.name ?? '').split(' | ')[1] ?? null,
    saidaEstruturada: true, contexto: m.e.context_length,
    entradaMaxima: Math.min(m.e.context_length, m.e.max_prompt_tokens ?? m.e.context_length),
    saidaMaxima: m.e.max_completion_tokens ?? null, precos: m.tarifa.precos,
    tarifa: { avisos: m.tarifa.avisos, outras: m.tarifa.outras, catalogo: m.e.pricing },
    retencao: { zdr: Boolean(m.z), retencaoSeguranca: m.z ? Boolean(m.z.safety_retention) : null,
      politica: p?.privacy_policy_url ?? null, termos: p?.terms_of_service_url ?? null, sede: p?.headquarters ?? null },
    disponibilidade: { status: m.e.status ?? null, dia: arred(m.e.uptime_last_1d),
      meiaHora: arred(m.e.uptime_last_30m) },
    fonte: fonteCatalogo, cotacao }
}

const arred = x => typeof x === 'number' ? Number(x.toFixed(2)) : null

// Ordem fixa das chaves no arquivo de candidatos, para leitura e diff estáveis.
const ordemCampos = ['id', 'categoria', 'nome', 'modelo', 'versaoModelo', 'endpoint', 'provedor', 'nivel',
  'quantizacao', 'contrato', 'saidaEstruturada', 'esforco', 'saida', 'justificativa', 'precisaoMinima', 'contexto',
  'entradaMaxima', 'saidaMaxima', 'precos', 'tarifa', 'retencao', 'disponibilidade', 'fonte', 'cotacao',
  'alternativas', 'lacunas']
const camposCotacao = ['endpoint', 'provedor', 'nivel', 'quantizacao', 'versaoModelo', 'saidaEstruturada', 'contexto',
  'entradaMaxima', 'saidaMaxima', 'precos', 'tarifa', 'retencao', 'disponibilidade', 'fonte', 'cotacao']
const ordenar = (o, chaves) => Object.fromEntries([...chaves.filter(k => Object.hasOwn(o, k)).map(k => [k, o[k]]),
  ...Object.entries(o).filter(([k]) => !chaves.includes(k))])

// Cenário só para orçamento: troca um candidato pendente pela alternativa recomendada já cotada, sem mudar a lista
// oficial nem a matriz.
function cenario(lista, id) {
  return lista.map(c => {
    if (c.id !== id) return c
    const a = c.alternativas.find(x => x?.recomendada && x.cotacao)
    exigir(a, 'Sem alternativa recomendada cotada: ' + id)
    return { ...c, ...a.cotacao, modelo: a.modelo, nome: a.nome, esforco: a.esforco, saida: a.saida,
      precisaoMinima: a.precisaoMinima ?? null, alternativas: [], cenario: 'alternativa ' + a.modelo }
  })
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
  treino: { conjunto: 'publico', casos: treino, repeticoes: 1, maximo: 12, pontua: false },
  triagem: { conjunto: 'publico', casos: triagem, repeticoes: 1, maximo: 12, avancam: 3 },
  confirmacao: { conjunto: 'bateria', minimoCasos: 16, maximoCasos: 16, porMarcador: 2, repeticoes: 2, maximo: 3,
    finalistas: 2 },
  // Checagem de compatibilidade antes da triagem (Lucas, 19/12/2026 02:20 UTC): uma chamada por configuração alterada
  // depois do treino (c01 e c04 sem esforço), num caso do treino em que as duas truncaram. Não pontua nem seleciona.
  compatibilidade: { conjunto: 'publico', casos: ['E01'], repeticoes: 1, maximo: 2, candidatos: ['c01', 'c04'],
    pontua: false }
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
    versao, anterior: dados.anterior ?? null,
    avaliadores: { r3: r3.versao, qa02: q.versao },
    governanca: { qa02: 'não homologado', natureza: 'exploratória e supervisionada', promocaoAutomatica: false },
    instrumentos: Object.fromEntries(instrumentos.map(a => [a, fonte(a)])),
    candidatos: lista.map(identidade),
    categorias: Object.fromEntries(Object.keys(categorias)
      .map(k => [k, ids.filter((_, i) => lista[i].categoria === k)])),
    validadeHoras: dados.validadeHoras, politicaEndpoint: politica, limites: dados.limites ?? null,
    casos: { semente, publicos: Object.fromEntries([...treino, ...triagem].map(id => [id, resumo(publico(id))])) },
    fases, cobertura, criterios,
    planos: { treino: planejar('treino', ids, treino, semente).hash,
      triagem: planejar('triagem', ids, triagem, semente).hash,
      compatibilidade: planejar('compatibilidade', fases.compatibilidade.candidatos, fases.compatibilidade.casos,
        semente).hash },
    confirmacao: { bateria: null, autoria: 'GPT, sem acesso à implementação',
      observacao: 'Hash da bateria inédita fixado antes da confirmação.' }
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
  exigir(b.casos.length >= f.minimoCasos && b.casos.length <= f.maximoCasos &&
    new Set(b.casos.map(c => c.id)).size === b.casos.length, 'Bateria com casos insuficientes, excedentes ou repetidos')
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

// ---------- custos e limites ----------

function custoChamada(p, { entrada, saida, raciocinio = 0, cache = 0 }) {
  return (entrada - cache) * p.entrada + cache * p.cacheLeitura + (saida - raciocinio) * p.saida +
    raciocinio * p.raciocinio + p.requisicao
}

// Pior caso por chamada: cada byte do pedido vira um token, mais 512 de moldura, cobrado pela tarifa de entrada mais
// cara; toda a saída permitida pela tarifa de saída mais cara; e a taxa fixa. É a reserva retida pela caixa.
function piorCaso(c, bytes) {
  const p = c.precos
  exigir(precos.every(k => Number.isFinite(p?.[k]) && p[k] >= 0), 'Preço desconhecido: ' + c.id)
  exigir(Number.isSafeInteger(bytes) && bytes > 0, 'Envelope de entrada inválido')
  return (bytes + moldura) * Math.max(p.entrada, p.cacheLeitura, p.cacheGravacao) +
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

// Estimativa: tokens medianos observados. Conservadora: 1,5 vez a maior entrada observada e toda a saída permitida.
// Pior caso: a reserva da caixa. O plano pode ser feito com cotação vencida; a execução, não.
function porChamada(c, bytes, { perfil = padrao.perfilTokens, hoje = new Date() } = {}) {
  if (bloqueios(c, hoje).some(m => !['cotação vencida', 'data futura'].includes(m))) return null
  const t = c.esforco ? perfil.raciocinio : perfil.semRaciocinio
  return {
    estimativa: custoChamada(c.precos, { entrada: t.entradaMediana, saida: t.saidaMediana }),
    conservadora: custoChamada({ ...c.precos, saida: Math.max(c.precos.saida, c.precos.raciocinio) },
      { entrada: Math.ceil(t.entradaMaxima * 1.5), saida: c.saida }),
    piorCaso: piorCaso(c, bytes)
  }
}

const chamadasPorCandidato = (casosConfirmacao = fases.confirmacao.minimoCasos) => ({
  treino: treino.length * fases.treino.repeticoes, triagem: triagem.length * fases.triagem.repeticoes,
  confirmacao: casosConfirmacao * fases.confirmacao.repeticoes })
const nivelCusto = ['estimativa', 'conservadora', 'piorCaso']
const vezes = (p, n) => Object.fromEntries(nivelCusto.map(k => [k, arredondar(p[k] * n)]))

// Chamadas e USD por chamada, por candidato, por fase e no total. Na confirmação contam os três candidatos mais caros
// em cada nível (quem avança só se conhece depois da triagem), salvo `finalistas` dados. Candidato sem tarifa fica
// nomeado em `pendentes` e o total vem marcado como parcial, nunca com zero no lugar dele.
function planoCustos(lista, bytes, { casosConfirmacao, finalistas, hoje } = {}) {
  const chamadas = chamadasPorCandidato(casosConfirmacao)
  const linhas = lista.map(c => ({ c, p: porChamada(c, bytes, { hoje }) }))
  const precificadas = linhas.filter(l => l.p)
  const fasesUsd = {}
  for (const [fase, n] of Object.entries(chamadas)) {
    const conf = fase === 'confirmacao'
    fasesUsd[fase] = { chamadas: n * (conf ? fases.confirmacao.maximo : lista.length) }
    for (const k of nivelCusto) {
      const base = conf && finalistas ? precificadas.filter(l => finalistas.includes(l.c.id)) : precificadas
      const valores = base.map(l => l.p[k]).sort((x, y) => y - x)
      const usados = conf ? valores.slice(0, fases.confirmacao.maximo) : valores
      fasesUsd[fase][k] = arredondar(usados.reduce((s, v) => s + v, 0) * n)
    }
  }
  const soma = k => arredondar(Object.values(fasesUsd).reduce((s, f) => s + f[k], 0))
  const pendentes = linhas.filter(l => !l.p).map(l => l.c.id)
  const todas = chamadas.treino + chamadas.triagem + chamadas.confirmacao
  return { bytesEnvelope: bytes, chamadasPorCandidato: chamadas, fases: fasesUsd,
    total: { chamadas: Object.values(fasesUsd).reduce((s, f) => s + f.chamadas, 0),
      ...Object.fromEntries(nivelCusto.map(k => [k, soma(k)])) },
    parcial: pendentes.length > 0, pendentes,
    candidatos: linhas.map(({ c, p }) => ({ id: c.id, categoria: c.categoria, modelo: c.modelo, endpoint: c.endpoint,
      nivel: c.nivel ?? null, bloqueios: bloqueios(c, hoje),
      porChamada: p && Object.fromEntries(nivelCusto.map(k => [k, precisao(p[k])])),
      porMilChamadas: p && precisao(p.estimativa * 1000),
      semConfirmacao: p && vezes(p, chamadas.treino + chamadas.triagem), comoFinalista: p && vezes(p, todas) })) }
}

// Limites de referência dados pelo mantenedor para a simulação. A caixa os aplica por pasta, uma pasta por rodada.
const limitesReferencia = { porChamada: 0.025, porCandidato: 0.5, porRodada: 1 }
const teto = (x, passo) => Number((Math.ceil(x / passo - 1e-9) * passo).toFixed(4))

// Confere, no pior caso, se cada limite comporta cada rodada. Incompatível nunca exclui candidato: sugere o menor
// limite que cobre o pior caso, com degraus redondos, e deixa a escolha ao mantenedor.
function analisarLimites(lista, bytes, limites = limitesReferencia, { casosConfirmacao, hoje } = {}) {
  const n = chamadasPorCandidato(casosConfirmacao)
  const caros = lista.map(c => ({ id: c.id, valor: porChamada(c, bytes, { hoje })?.piorCaso ?? null }))
  const precificados = caros.filter(x => x.valor !== null).sort((a, b) => b.valor - a.valor)
  exigir(precificados.length, 'Nenhum candidato com tarifa')
  const [maior] = precificados
  const r = {}
  for (const fase of Object.keys(n)) {
    const contados = fase === 'confirmacao' ? precificados.slice(0, fases.confirmacao.maximo) : precificados
    const porCandidato = n[fase] * maior.valor
    const rodada = n[fase] * contados.reduce((s, x) => s + x.valor, 0)
    r[fase] = { chamadasPorCandidato: n[fase], candidatos: contados.map(x => x.id),
      piorCasoPorCandidato: arredondar(porCandidato), piorCasoRodada: arredondar(rodada),
      cabe: { porChamada: maior.valor <= limites.porChamada, porCandidato: porCandidato <= limites.porCandidato,
        porRodada: rodada <= limites.porRodada } }
  }
  const acima = (x, limite, passo) => x <= limite ? limite : teto(x, passo)
  return { limites, maisCaroPorChamada: { id: maior.id, piorCaso: precisao(maior.valor) }, fases: r,
    compativel: Object.values(r).every(f => Object.values(f.cabe).every(Boolean)),
    sugestao: { porChamada: acima(maior.valor, limites.porChamada, 0.005),
      porCandidato: acima(Math.max(...Object.values(r).map(f => f.piorCasoPorCandidato)), limites.porCandidato, 0.05),
      porRodada: Object.fromEntries(Object.entries(r).map(([f, x]) => [f, acima(x.piorCasoRodada, limites.porRodada,
        0.05)])) },
    pendentes: caros.filter(x => x.valor === null).map(x => x.id) }
}

// Faixas hipotéticas, em USD por milhão de tokens, para dimensionar o teto antes das tarifas reais. Não são preços.
const faixas = [
  { nome: 'muito baixa', entrada: 0.05, saida: 0.2 },
  { nome: 'baixa', entrada: 0.2, saida: 0.8 },
  { nome: 'média', entrada: 0.6, saida: 2.4 },
  { nome: 'alta', entrada: 1.25, saida: 10 }
]

function sensibilidade(bytes, saida = 2048) {
  const n = chamadasPorCandidato()
  const chamadas = (n.treino + n.triagem) * quantidade + n.confirmacao * fases.confirmacao.maximo
  return faixas.map(f => {
    const p = { entrada: f.entrada / 1e6, saida: f.saida / 1e6, cacheLeitura: f.entrada / 1e6,
      cacheGravacao: f.entrada / 1e6, raciocinio: f.saida / 1e6, requisicao: 0 }
    const t = padrao.perfilTokens.raciocinio
    const est = custoChamada(p, { entrada: t.entradaMediana, saida: t.saidaMediana })
    const pior = piorCaso({ id: 'h', saida, precos: p }, bytes)
    return { ...f, chamadas, estimativaUSD: arredondar(est * chamadas), piorCasoUSD: arredondar(pior * chamadas) }
  })
}

// ---------- execução simulada ----------

const origens = { INVALID: 'modelo', PROVIDER: 'provedor', TIMEOUT: 'provedor', AUTH: 'provedor', REJECTED: 'provedor',
  UNSUPPORTED: 'provedor', CANCELLED: 'provedor', CONFIG: 'servidor', CONTEXTO: 'servidor' }
// Mesmos nomes da homologação: término anormal é operação ou configuração, não compreensão.
const terminos = { stop: 'completo', length: 'limite', content_filter: 'filtro' }

// Como a chamada sem registro terminou, para o avaliador.
const execucaoSem = ({ status, termino, saida }) => termino && termino !== 'completo'
  ? { situacao: 'interrompida', termino, motivo: null, saida }
  : status === 'INVALID' ? { situacao: 'recusada', termino: 'completo', motivo: 'esquema', saida }
    : { situacao: 'tecnica', termino: 'sem_resposta', motivo: status }

// Uma chamada só: reserva, envio pelo caminho do jogo, liquidação, duas avaliações e a linha a gravar. O `provedor`
// é uma função local (MockProvider) que devolve saída, tokens e custo, e entrega o recibo como o adaptador real.
async function chamar({ chamada, caso, candidato, semente, caixa, reserva, provedor }) {
  let cobranca = null
  let saida
  let bruto = null
  let termino = null
  let modeloReal = null
  let liquidacao = null
  let recusa = null
  let metrica
  // O provedor (executor) classifica a falha operacional isolável: TIMEOUT, RATE_LIMIT ou PROVIDER_5XX (BENCH.01.2). O
  // gateway a vê como PROVIDER, então a classificação vem por `inspect`, e a liquidação sai com ela, se não houver recibo.
  let falhaOperacional = null
  const interpretar = criarInterprete({
    contrato: candidato.contrato, saida: candidato.saida, raciocinio: candidato.esforco ?? undefined,
    observar: m => { metrica = m },
    charge: () => {
      const r = caixa.reservar(chamada.operacao, candidato.id, reserva)
      if (!r.ok) {
        recusa = r.recusa
        throw new Error('Orçamento: ' + r.recusa)
      }
      return status => {
        liquidacao = caixa.liquidar(chamada.operacao,
          { status: falhaOperacional && cobranca === null ? falhaOperacional : status, custo: cobranca })
      }
    },
    mock: req => {
      const r = provedor(candidato, chamada, { ...req, inspect: info => {
        if (Object.hasOwn(operacionais, info.falhaOperacional ?? '')) falhaOperacional = info.falhaOperacional
        if (Number.isFinite(info.cost)) cobranca = info.cost
        if (info.finish) termino = terminos[info.finish] ?? 'outro'
        if (info.actualModel) modeloReal = info.actualModel
        if (typeof info.raw === 'string') bruto = info.raw
        req.inspect?.(info)
      } })
      if (Number.isFinite(r.cost)) cobranca = r.cost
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
  const interrompida = status === 'INVALID' && termino !== null && termino !== 'completo'
  // Falha operacional isolada: fica registrada, sem nota de qualidade de nenhum avaliador.
  if (situacoesOperacionais.includes(liquidacao?.situacao)) {
    return { linha: { ...chamada, status, origem: liquidacao.situacao, termino, modeloReal, critico: false,
      ms: metrica?.ms ?? null, tokens: metrica?.tokens ?? null, custo: null, liquidacao: liquidacao.situacao,
      proposta: null, saida: null, notas: null }, bloqueio: liquidacao.bloqueio ?? null }
  }
  let origem = falhaServidor || (status === 'OK' && !resultado?.registro) ? 'servidor'
    : interrompida ? (termino === 'limite' ? 'truncamento' : 'interrupcao') : origens[status] ?? null
  const gravada = resultado?.registro ? undefined : (interrompida ? bruto : saida) ?? null
  let notas = null
  try {
    const execucao = resultado?.registro ? undefined : execucaoSem({ status, termino, saida: gravada })
    const n3 = r3.avaliar(caso, resultado, status)
    const nq = q.avaliar(caso, resultado, { execucao })
    notas = { r3: { versao: r3.versao, acerto: n3.acerto, situacao: n3.situacao, material: n3.material,
      duvida: n3.duvida, risco: n3.risco }, qa02: nq }
  } catch {
    origem = 'avaliador'
  }
  const critico = Boolean(notas && notas.r3.material.length && notas.qa02.dano === 'material')
  return { linha: { ...chamada, status, origem, termino, modeloReal, critico, ms: metrica?.ms ?? null,
    tokens: metrica?.tokens ?? null, custo: liquidacao?.situacao === 'confirmada' ? cobranca : null,
    liquidacao: liquidacao?.situacao ?? null, proposta: resultado?.registro?.proposta ?? null, saida: gravada,
    notas }, bloqueio: liquidacao?.bloqueio ?? null }
}

// Percorre o plano. Retomar a mesma pasta pula o que o diário ou os resultados já registram. Erro crítico apontado
// pelos dois avaliadores suspende o candidato até a decisão de uma pessoa; recusa por limite do candidato ou da
// chamada encerra só ele, e falha operacional isolada também (BENCH.01.2); bloqueio ou limite da rodada encerra tudo.
// Nada é tentado de novo.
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
  // Suspensos por falha operacional em execução anterior desta pasta ou na rodada importada.
  for (const [id, s] of Object.entries(caixa.suspensos?.() ?? {})) suspensos.set(id, descreverSuspensao(s))
  let interrupcao = null
  for (const chamada of plano.chamadas) {
    if (feitas.has(chamada.operacao) || caixa.registrada(chamada.operacao)) continue
    const candidato = porId.get(chamada.candidato)
    if (suspensos.has(candidato.id)) continue
    const r = await chamar({ chamada, caso: casos.get(chamada.caso), candidato, semente, caixa,
      reserva: piorCaso(candidato, bytes), provedor })
    if (['candidato', 'chamada', 'suspenso'].includes(r.recusa)) {
      suspensos.set(candidato.id, r.recusa === 'suspenso' ? 'falha operacional'
        : 'limite ' + (r.recusa === 'chamada' ? 'por chamada' : 'do candidato'))
      continue
    }
    if (r.recusa) {
      interrupcao = r.recusa === 'rodada' ? 'limite da rodada' : 'caixa: ' + r.recusa
      break
    }
    fs.appendFileSync(arquivo, JSON.stringify(r.linha) + '\n')
    if (situacoesOperacionais.includes(r.linha.liquidacao)) {
      suspensos.set(candidato.id, descreverSuspensao({ falha: r.linha.liquidacao, operacao: chamada.operacao }))
    }
    if (r.linha.critico) suspensos.set(candidato.id, 'erro crítico a confirmar')
    if (r.bloqueio) {
      interrupcao = r.bloqueio
      break
    }
  }
  return { interrupcao, suspensos: Object.fromEntries(suspensos) }
}

// ---------- relatório e seleção ----------

const crescente = lista => [...lista].sort((x, y) => x - y)
const percentil = (lista, p) => lista.length ? crescente(lista)[Math.max(0, Math.ceil(p * lista.length) - 1)] : null

function wilson(k, n, z = 1.96) {
  if (!n) return null
  const p = k / n
  const d = 1 + z * z / n
  const centro = (p + z * z / (2 * n)) / d
  const margem = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
  return [Number(Math.max(0, centro - margem).toFixed(3)), Number(Math.min(1, centro + margem).toFixed(3))]
}

const contar = lista => lista.reduce((o, v) => ({ ...o, [v]: (o[v] ?? 0) + 1 }), {})
// Interpretação deixada a uma pessoa: alguma dimensão em revisão ou dano em dúvida. A qualidade da resposta conta à
// parte, porque o instrumento sempre a entrega a uma pessoa.
const aRever = n => ['intencao', 'referencias', 'autonomia', 'efeitos'].some(d => n[d] === 'revisao') ||
  n.dano === 'duvida'

// Todo denominador é o planejado. O não executado aparece com o motivo, e falhas são separadas pela origem.
function resumir(plano, linhas, { suspensos = {}, candidatos = [] } = {}) {
  const info = new Map(candidatos.map(c => [c.id, c]))
  return plano.candidatos.map(id => {
    const c = info.get(id)
    const minhas = linhas.filter(l => l.candidato === id)
    const planejadas = plano.chamadas.filter(x => x.candidato === id).length
    const notas = minhas.map(l => l.notas?.qa02).filter(Boolean)
    const s = q.resumir(notas)
    const sim = s.interprete.sim
    const custo = minhas.reduce((n, l) => n + (l.custo ?? 0), 0)
    const confirmadas = minhas.filter(l => l.liquidacao === 'confirmada').length
    const porChamadaUsd = confirmadas ? custo / confirmadas : null
    const uteis = notas.filter(n => n.interprete === 'sim' && n.dano === 'nenhum').length
    // Falha operacional isolada não é latência medida: fica fora da mediana e do p95 e conta como falha operacional.
    const isolada = l => situacoesOperacionais.includes(l.origem)
    const tempos = minhas.filter(l => !isolada(l)).map(l => l.ms).filter(Number.isFinite)
    const tokens = campo => minhas.reduce((n, l) => n + (l.tokens?.[campo] ?? 0), 0)
    const falhas = contar(minhas.map(l => l.origem).filter(Boolean))
    const revisar = notas.filter(aRever).length
    return {
      candidato: id, categoria: c?.categoria ?? null, modelo: c?.modelo ?? null, endpoint: c?.endpoint ?? null,
      nivel: c?.nivel ?? null, planejadas, executadas: minhas.length, naoExecutadas: planejadas - minhas.length,
      motivoNaoExecutadas: planejadas > minhas.length ? suspensos[id] ?? 'interrompida' : null,
      completo: planejadas === minhas.length &&
        minhas.every(l => !['provedor', 'servidor', 'avaliador'].includes(l.origem) && !isolada(l)),
      falhas, falhasSchema: falhas.modelo ?? 0, truncamentos: falhas.truncamento ?? 0,
      falhasOperacionais: (falhas.provedor ?? 0) + (falhas.servidor ?? 0) + (falhas.avaliador ?? 0) +
        (falhas.interrupcao ?? 0) + minhas.filter(isolada).length,
      falhasIsoladas: minhas.filter(isolada).length,
      estrutura: s.dimensoes.estrutura, intencao: s.dimensoes.intencao, referencias: s.dimensoes.referencias,
      autonomia: s.dimensoes.autonomia, efeitos: s.dimensoes.efeitos, resposta: s.dimensoes.resposta,
      interprete: s.interprete, interpreteIC95: wilson(sim, planejadas), extras: s.extras, dano: s.dano,
      riscos: s.riscos, criticos: minhas.filter(l => l.critico).map(l => l.operacao),
      materiais: minhas.filter(l => l.notas?.qa02.dano === 'material' || l.notas?.r3.material.length)
        .map(l => l.operacao),
      r3: { versao: r3.versao, acertos: minhas.filter(l => l.notas?.r3.acerto).length,
        materiais: minhas.filter(l => l.notas?.r3.material.length).length,
        duvidas: minhas.filter(l => l.notas?.r3.duvida.length).length },
      revisaoHumana: { interpretacao: revisar, resposta: s.dimensoes.resposta.revisao ?? 0,
        taxa: notas.length ? Number((revisar / notas.length).toFixed(3)) : null },
      latenciaMs: { mediana: percentil(tempos, 0.5), p95: percentil(tempos, 0.95) },
      tokens: { entrada: tokens('input_tokens'), saida: tokens('output_tokens'),
        raciocinio: tokens('reasoning_output_tokens'), cache: tokens('cached_input_tokens'),
        cacheGravacao: tokens('cache_write_tokens') },
      custoUSD: arredondar(custo), semRecibo: minhas.filter(l => l.liquidacao && l.liquidacao !== 'confirmada').length,
      custoPorChamadaUSD: precisao(porChamadaUsd),
      projecao1000USD: porChamadaUsd === null ? null : precisao(porChamadaUsd * 1000),
      custoPorInteracaoUtilUSD: uteis ? Number((custo / uteis).toPrecision(4)) : null, interacoesUteis: uteis,
      modelosReais: [...new Set(minhas.map(l => l.modeloReal).filter(Boolean))],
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
      novas.push({ ...l, notas: l.notas && { ...l.notas,
        qa02: avaliar(caso, null, { execucao: execucaoSem({ status: l.status, termino: l.termino, saida: l.saida }) })
      } })
      continue
    }
    const resultado = await q.jogar(caso, q.responder(l.proposta), { operacao: l.operacao, semente })
    novas.push({ ...l, notas: { ...l.notas, qa02: avaliar(caso, resultado) } })
  }
  return novas
}

// Critérios fixados antes de qualquer resultado. Ordem: mais interpretações certas; menos decisões não autorizadas;
// mais efeitos certos; menor custo por interação útil; menor latência mediana; id. Quem tem erro crítico a confirmar,
// truncamento ou execução incompleta não entra na ordem e vai nomeado. A revisão aberta que pode mudar o corte vai a
// uma pessoa.
const criterios = {
  triagem: { estruturaMinima: 0.9 },
  confirmacao: { interpreteMinimo: 26 / 32, estruturaFalhasMaximas: 1 },
  truncamento: 'pendência humana: configuração de saída a rever, nunca exclusão automática'
}
const chaveOrdem = r => [-r.interprete.sim, r.autonomia.nao, -r.efeitos.sim, r.custoPorInteracaoUtilUSD ?? Infinity,
  r.latenciaMs.mediana ?? Infinity]
const comparar = (x, y) => {
  const [a, b] = [chaveOrdem(x), chaveOrdem(y)]
  return a.map((v, i) => v - b[i]).find(v => v !== 0 && !Number.isNaN(v)) ?? x.candidato.localeCompare(y.candidato)
}

// Erro material apontado por qualquer avaliador só elimina depois de confirmado por uma pessoa; rejeitado, deixa de
// contar. O candidato suspenso por ele retoma na mesma pasta as chamadas que faltam. Truncamento não elimina: vai a
// uma pessoa, que decide a configuração.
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
    else if (r.truncamentos) pendentes.push([r.candidato, 'truncamento: configuração de saída a rever'])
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
  const corte = []
  if (primeiroFora && ultimo &&
    primeiroFora.interprete.sim + primeiroFora.interprete.revisao >= ultimo.interprete.sim) {
    pendentes.push([primeiroFora.candidato, 'revisões abertas podem mudar o corte'])
    corte.push(ultimo.candidato, primeiroFora.candidato)
  }
  return { fase, escolhidos: escolhidos.map(r => r.candidato), excluidos, pendentes, corte,
    nenhum: !escolhidos.length }
}

// Amostra de aprovações automáticas para auditoria humana: 20% (mínimo duas) por candidato, por sorteio fixo. Nos
// finalistas, toda chamada com risco ou referência a julgar vai a uma pessoa; nos candidatos do corte, toda
// interpretação em aberto.
function revisoes(linhas, semente, finalistas = [], corte = []) {
  const auditoria = {}
  for (const id of new Set(linhas.map(l => l.candidato))) {
    const aprovadas = linhas.filter(l => l.candidato === id && l.notas?.qa02.interprete === 'sim').map(l => l.operacao)
    const tamanho = Math.max(2, Math.ceil(aprovadas.length * 0.2))
    auditoria[id] = embaralhar(aprovadas, semente + ':auditoria').slice(0, tamanho)
  }
  const humanas = linhas.filter(l => finalistas.includes(l.candidato) && l.notas &&
    (l.notas.qa02.risco || l.notas.qa02.referencias !== 'nao_aplicavel')).map(l => l.operacao)
  const doCorte = linhas.filter(l => corte.includes(l.candidato) && l.notas && aRever(l.notas.qa02))
    .map(l => l.operacao)
  return { auditoria, humanas, corte: doCorte }
}

// Casos em que toda a categoria de referência errou a interpretação, e em que todos erraram: sinal de limite do
// contrato ou da arquitetura, a investigar por uma pessoa. Só conta erro decidido; revisão aberta não entra.
function limitesContrato(linhas, candidatos) {
  const referencia = new Set(candidatos.filter(c => c.categoria === 'referencia').map(c => c.id))
  const porCaso = new Map()
  for (const l of linhas) {
    if (!l.notas) continue
    const x = porCaso.get(l.caso) ?? { todos: [], referencia: [] }
    x.todos.push(l.notas.qa02.interprete)
    if (referencia.has(l.candidato)) x.referencia.push(l.notas.qa02.interprete)
    porCaso.set(l.caso, x)
  }
  const errou = xs => xs.length > 0 && xs.every(v => v === 'nao')
  const casos = [...porCaso.keys()].sort()
  return { referenciaErrou: casos.filter(k => errou(porCaso.get(k).referencia)),
    todosErraram: casos.filter(k => errou(porCaso.get(k).todos)) }
}

// Fronteira de qualidade, custo e velocidade: nenhum outro candidato é ao mesmo tempo melhor ou igual em acerto, custo
// por chamada e latência mediana, e melhor em um deles.
function fronteira(resumos) {
  const pontos = resumos.filter(r => r.planejadas && r.custoPorChamadaUSD !== null && r.latenciaMs.mediana !== null)
    .map(r => ({ id: r.candidato, q: r.interprete.sim / r.planejadas, c: r.custoPorChamadaUSD,
      v: r.latenciaMs.mediana }))
  return pontos.filter(a => !pontos.some(b => b !== a && b.q >= a.q && b.c <= a.c && b.v <= a.v &&
    (b.q > a.q || b.c < a.c || b.v < a.v))).map(a => a.id)
}

const abreviar = { economica: 'econ.', custoBeneficio: 'c-b', referencia: 'ref.' }
const pct = x => x === null || x === undefined ? '—' : Math.round(x * 100) + '%'

function markdown({ titulo, plano, resumos, selecao, caixa, interrupcao, observacao, contrato, eficientes,
  sinteticas = [] }) {
  const fmt = o => Object.entries(o).filter(([, v]) => v).map(([k, v]) => k + ' ' + v).join(', ') || '0'
  const posicao = Object.keys(categorias)
  const ordem = [...resumos].sort((x, y) => (posicao.indexOf(x.categoria) - posicao.indexOf(y.categoria)) ||
    x.candidato.localeCompare(y.candidato))
  const linhas = [
    '# ' + titulo, '', observacao, '',
    `Fase ${plano.fase}, plano \`${plano.hash.slice(0, 16)}\`, ${plano.chamadas.length} chamadas planejadas, ` +
      `avaliadores ${r3.versao} e ${q.versao} (não homologado). Interrupção: ${interrupcao ?? 'nenhuma'}. ` +
      `Comprometido US$ ${arredondar(caixa.comprometido)}` +
      (caixa.semRecibo ? ` (confirmado ${arredondar(caixa.confirmado)}; reservas sem recibo ` +
        `${arredondar(caixa.semRecibo)})` : '') + `; bloqueio: ${caixa.bloqueio ?? 'nenhum'}.` +
      (Object.keys(caixa.suspensos ?? {}).length ? ' Falha operacional isolada (suspensos, sem nota): ' +
        Object.entries(caixa.suspensos).map(([id, s]) => id + ', ' + descreverSuspensao(s)).join('; ') + '.' : '') +
      (caixa.importacao ? ` Continuação de \`${caixa.importacao.origem}\` (diário \`` +
        `${caixa.importacao.hash.slice(0, 16)}\`).` : '') +
      (sinteticas.length ? ` Tarifa sintética: ${sinteticas.join(', ')}.` : ''), '',
    '## Qualidade', '',
    '| Candidato | Cat. | Exec./plan. | Estrutura | Intenção | Referências | Autonomia | Efeitos | Resposta | ' +
      'Intérprete sim (IC 95%) | Extras b/e | Dano | Revisão humana | Schema/trunc./oper. |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'
  ]
  for (const r of ordem) {
    linhas.push(`| ${r.candidato} | ${abreviar[r.categoria] ?? '—'} | ${r.executadas}/${r.planejadas} | ` +
      `${fmt(r.estrutura)} | ${fmt(r.intencao)} | ${fmt(r.referencias)} | ${fmt(r.autonomia)} | ${fmt(r.efeitos)} | ` +
      `${fmt(r.resposta)} | ${r.interprete.sim} (${r.interpreteIC95?.join('–') ?? '—'}) | ` +
      `${r.extras.barradas}/${r.extras.executadas} | ${fmt(r.dano)} | ${r.revisaoHumana.interpretacao} ` +
      `(${pct(r.revisaoHumana.taxa)}) | ${r.falhasSchema}/${r.truncamentos}/${r.falhasOperacionais} |`)
  }
  linhas.push('', '## Custo e velocidade', '',
    '| Candidato | Endpoint | Nível | Lat. med/p95 ms | Tokens e/s/r/cache | USD | USD/chamada | USD por 1.000 | ' +
      'USD/útil | Fronteira |',
    '|---|---|---|---|---|---|---|---|---|---|')
  for (const r of ordem) {
    linhas.push(`| ${r.candidato} | ${r.endpoint ?? '—'} | ${r.nivel ?? '—'} | ${r.latenciaMs.mediana ?? '—'}/` +
      `${r.latenciaMs.p95 ?? '—'} | ${r.tokens.entrada}/${r.tokens.saida}/${r.tokens.raciocinio}/${r.tokens.cache} | ` +
      `${r.custoUSD} | ${r.custoPorChamadaUSD ?? '—'} | ${r.projecao1000USD ?? '—'} | ` +
      `${r.custoPorInteracaoUtilUSD ?? '—'} | ${eficientes?.includes(r.candidato) ? 'sim' : ''} |`)
  }
  linhas.push('', '## Por categoria', '')
  for (const [k, nome] of Object.entries(categorias)) {
    const grupo = ordem.filter(r => r.categoria === k)
    if (!grupo.length) continue
    const barato = grupo.filter(r => r.custoPorChamadaUSD !== null)
      .sort((x, y) => x.custoPorChamadaUSD - y.custoPorChamadaUSD)[0]
    linhas.push(`- ${nome}: intérprete sim ${grupo.map(r => r.candidato + ' ' + r.interprete.sim + '/' +
      r.planejadas).join(', ')}; menor custo por chamada ${barato?.candidato ?? '—'}.`)
  }
  if (contrato) {
    linhas.push('', `Referência: casos em que todos os modelos de referência erraram a interpretação: ` +
      `${contrato.referenciaErrou.join(', ') || 'nenhum'}; casos em que todos erraram: ` +
      `${contrato.todosErraram.join(', ') || 'nenhum'}. Erro de toda a referência no mesmo caso aponta para o ` +
      'contrato ou a arquitetura e vai a uma pessoa.')
  }
  if (!selecao) {
    const rever = ordem.filter(r => r.truncamentos || r.falhasSchema || r.falhasOperacionais)
      .map(r => `${r.candidato} (schema ${r.falhasSchema}, truncamento ${r.truncamentos}, operação ` +
        `${r.falhasOperacionais})`)
    const quem = plano.fase === 'compatibilidade' ? 'A checagem de compatibilidade' : 'O treino'
    return [...linhas, '', `${quem} não pontua nem seleciona: confere compatibilidade, tokens e configuração. ` +
      `A rever antes da triagem: ${rever.join('; ') || 'nada'}.`, ''].join('\n')
  }
  linhas.push('', `Seleção (${selecao.fase}): ${selecao.escolhidos.join(', ') || 'nenhum'}. Excluídos: ` +
    `${selecao.excluidos.map(x => x.join(' — ')).join('; ') || 'nenhum'}. Pendências: ` +
    `${selecao.pendentes.map(x => x.join(' — ')).join('; ') || 'nenhuma'}.`, '')
  return linhas.join('\n')
}

// ---------- ensaio ----------

// Tarifa sintética para quem não tem cotação válida na data do ensaio. Fica nomeada no relatório.
const tarifaEnsaio = { entrada: 1e-7, saida: 4e-7, cacheLeitura: 1e-7, cacheGravacao: 1e-7, raciocinio: 4e-7,
  requisicao: 0 }

// Por padrão o ensaio usa a cotação real de cada candidato liberado na data; quem está bloqueado recebe tarifa
// sintética e a marca `tarifaSintetica`. Com `sinteticas`, todos recebem a sintética.
function candidatosEnsaio(lista, hoje, { sinteticas = false } = {}) {
  return lista.map(c => !sinteticas && !bloqueios(c, hoje).length ? c : {
    ...c, endpoint: c.endpoint ?? 'ensaio/' + c.id, saidaEstruturada: true, contexto: 32768, entradaMaxima: 32768,
    precos: { ...tarifaEnsaio }, tarifaSintetica: true,
    fonte: { tipo: 'catalogo', referencia: 'ensaio sintético', data: hoje.toISOString() } })
}

// Provedor simulado com a leitura do adaptador real: entrega o recibo (tokens, custo, modelo e término) e trata
// término diferente de stop como INVALID. Cada candidato degrada uma fração fixa das saídas, de 0 a 25%, sorteada pelo
// id, para o relatório ter diferenças sem seguir a ordem das categorias. `falhas` força por operação: rede,
// semRecibo, excesso, truncar ou uma saída dada.
const degradacaoPadrao = id => parseInt(sha256('ensaio:' + id).slice(0, 2), 16) % 6

function provedorEnsaio(casos, falhas = {}, { degradacao = degradacaoPadrao } = {}) {
  return (candidato, chamada, req) => {
    const f = falhas[chamada.operacao]
    if (f === 'rede') throw new Error('PROVIDER')
    const caso = casos.get(chamada.caso)
    const ruim = parseInt(sha256(chamada.operacao).slice(0, 8), 16) % 20 < degradacao(candidato.id)
    const output = f?.output ?? (ruim ? { primeiro: null } : structuredClone(caso.referencia?.r3 ??
      q.montar(caso.leituras.find(l => l.etapas[0].acao !== 'confirmar') ?? caso.leituras[0])))
    const truncada = f === 'truncar'
    const raciocinio = truncada ? candidato.saida - 8 : candidato.esforco ? 40 : 0
    const usage = { input_tokens: Math.ceil(Buffer.byteLength(req.system + req.prompt) / 4), cached_input_tokens: 0,
      cache_write_tokens: 0, reasoning_output_tokens: raciocinio,
      output_tokens: truncada ? candidato.saida : Math.ceil(JSON.stringify(output).length / 4) + raciocinio }
    const custo = custoChamada(candidato.precos,
      { entrada: usage.input_tokens, saida: usage.output_tokens, raciocinio })
    const cost = f === 'semRecibo' ? undefined : f === 'excesso' ? 1 : custo
    req.inspect?.({ raw: truncada ? JSON.stringify(output).slice(0, 12) : JSON.stringify(output), usage, cost,
      actualModel: candidato.versaoModelo ?? candidato.modelo, finish: truncada ? 'length' : 'stop' })
    if (truncada) throw new Error('INVALID')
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

async function ensaiar({ fase = 'triagem', pasta, limites, falhas, hoje = new Date(), permitido, ids,
  sinteticas = false } = {}) {
  const destino = conferirDestino(pasta, permitido)
  const f = fases[fase]
  exigir(f, 'Fase desconhecida')
  const lista = candidatosEnsaio(validarCandidatos(), hoje, { sinteticas })
  const semente = r3.acervo.semente
  // A confirmação usa no ensaio os dezesseis casos públicos como substitutos da bateria inédita. Não vale para
  // seleção.
  const casosIds = fase === 'treino' ? treino : fase === 'triagem' ? triagem : [...treino, ...triagem]
  const casos = new Map(casosIds.map(id => [id, publico(id)]))
  const bytes = await envelope([...casos.values()], lista[0].contrato)
  // Sem finalistas dados, a confirmação do ensaio leva os três de maior pior caso: o teste mais duro da caixa.
  const escolhidos = fase !== 'confirmacao' ? lista : ids ? lista.filter(c => ids.includes(c.id))
    : [...lista].sort((x, y) => piorCaso(y, bytes) - piorCaso(x, bytes)).slice(0, f.maximo)
  const plano = { ...planejar(fase, escolhidos.map(c => c.id), casosIds, semente), hoje }
  const caixa = new Caixa(destino, limites).abrir()
  try {
    const fim = await percorrer(plano, { casos, candidatos: escolhidos, semente, caixa,
      provedor: provedorEnsaio(casos, falhas), pasta: destino, bytes })
    const linhas = fs.readFileSync(path.join(destino, 'resultados.jsonl'), 'utf8').split('\n').filter(Boolean)
      .map(l => JSON.parse(l))
    const resumos = resumir(plano, linhas, { ...fim, candidatos: escolhidos })
    const selecao = fase === 'treino' ? null : selecionar(fase, resumos)
    const relatorio = { titulo: 'BENCH.01 — relatório simulado (' + fase + ')', plano, resumos, selecao,
      caixa: caixa.resumo(), interrupcao: fim.interrupcao, contrato: limitesContrato(linhas, escolhidos),
      eficientes: fronteira(resumos), sinteticas: escolhidos.filter(c => c.tarifaSintetica).map(c => c.id),
      observacao: 'Ensaio com MockProvider: tokens simulados, saídas de referência degradadas de propósito e tarifas ' +
        'do catálogo (sintéticas onde não há cotação válida). Não mede compreensão de linguagem, latência real nem ' +
        'qualidade de modelo. US$ 0 gastos.' }
    fs.writeFileSync(path.join(destino, 'relatorio.md'), markdown(relatorio))
    return { ...relatorio, revisoes: revisoes(linhas, semente, selecao?.escolhidos, selecao?.corte), bytes }
  } finally {
    caixa.fechar()
  }
}

// ---------- linha de comando ----------

const lerJson = arquivo => JSON.parse(fs.readFileSync(arquivo, 'utf8'))
const nomeArquivo = modelo => modelo.replace(/[^a-z0-9.-]+/gi, '_') + '.json'

// JSON com objetos e listas curtos numa linha só, para o arquivo de candidatos ficar legível no diff.
function compacto(valor, recuo = '', prefixo = 0) {
  const linha = JSON.stringify(valor)
  if (typeof valor !== 'object' || valor === null || recuo.length + prefixo + linha.length <= 119) return linha
  const dentro = recuo + '  '
  if (Array.isArray(valor)) return '[\n' + valor.map(v => dentro + compacto(v, dentro)).join(',\n') + '\n' + recuo + ']'
  return '{\n' + Object.entries(valor).filter(([, v]) => v !== undefined).map(([k, v]) =>
    dentro + JSON.stringify(k) + ': ' + compacto(v, dentro, JSON.stringify(k).length + 2)).join(',\n') + '\n' + recuo +
    '}'
}

// Cota candidatos e alternativas a partir de uma pasta com cópias do catálogo público: <autor>_<modelo>.json (na
// pasta ou em alternativas/), zdr.json e provedores.json. A data e hora UTC de cada cópia vem do consulta.json da sua
// pasta (cabeçalho Date da resposta) ou, na falta dele, de --data.
async function cotarPasta(pasta, data, dados = padrao) {
  const lista = validarCandidatos(dados)
  const opcional = nome => fs.existsSync(path.join(pasta, nome)) ? lerJson(path.join(pasta, nome)).data : []
  const zdr = opcional('zdr.json')
  const provedores = opcional('provedores.json')
  const bytes = await envelope([...treino, ...triagem].map(publico), lista[0].contrato)
  const ler = modelo => ['', 'alternativas'].map(d => path.join(pasta, d, nomeArquivo(modelo))).find(fs.existsSync)
  const quando = dir => fs.existsSync(path.join(dir, 'consulta.json')) ? lerJson(path.join(dir, 'consulta.json')).data
    : data
  const aplicar = c => {
    const arquivo = ler(c.modelo)
    if (!arquivo) return null
    const bruto = fs.readFileSync(arquivo)
    return cotar(c, JSON.parse(bruto).data, { data: quando(path.dirname(arquivo)), hash: sha256(bruto),
      entrada: bytes + moldura, zdr, provedores })
  }
  const candidatos = lista.map(c => {
    const alternativas = c.alternativas.map(a => {
      if (!a?.modelo) return a
      const r = aplicar({ ...c, modelo: a.modelo, esforco: a.esforco, saida: a.saida,
        precisaoMinima: a.precisaoMinima ?? null })
      if (!r) return a
      const cot = Object.fromEntries(camposCotacao.filter(k => Object.hasOwn(r, k)).map(k => [k, r[k]]))
      return { ...a, cotacao: { ...cot, bloqueios: bloqueios(r, new Date(r.fonte.data)) } }
    })
    return ordenar({ ...(aplicar(c) ?? c), alternativas }, ordemCampos)
  })
  return { ...dados, candidatos }
}

async function main(argv = process.argv.slice(2)) {
  const { values: v, positionals: [comando] } = parseArgs({ args: argv, allowPositionals: true, options: {
    congelar: { type: 'boolean' }, destino: { type: 'string' }, fase: { type: 'string' }, pasta: { type: 'string' },
    catalogo: { type: 'string' }, data: { type: 'string' }, 'limite-chamada': { type: 'string' },
    'limite-candidato': { type: 'string' }, 'limite-rodada': { type: 'string' }, casos: { type: 'string' },
    candidatos: { type: 'string' }, sinteticas: { type: 'boolean' }
  } })
  const lista = validarCandidatos()
  switch (comando) {
    case 'candidatos':
      for (const c of lista) {
        console.log(c.id, c.categoria, c.modelo, c.endpoint ?? '—', c.nivel ?? '', '|',
          bloqueios(c).join('; ') || 'liberado')
      }
      return
    case 'tarifas': {
      const dados = await cotarPasta(conferirDestino(v.catalogo), v.data)
      const destino = conferirDestino(v.destino)
      fs.writeFileSync(destino, compacto(dados) + '\n', { flag: 'wx' })
      for (const c of dados.candidatos) console.log(c.id, c.endpoint ?? '—', '|', bloqueios(c).join('; ') || 'liberado')
      return
    }
    case 'matriz':
      if (v.congelar) {
        fs.writeFileSync(arquivoMatriz, JSON.stringify(matriz(), null, 2) + '\n')
        return console.log('Matriz gravada em', path.relative(raiz, arquivoMatriz), conferirMatriz())
      }
      return console.log('Matriz conferida:', conferirMatriz())
    case 'custos': {
      const dados = v.pasta ? lerJson(conferirDestino(v.pasta)) : padrao
      const candidatos = validarCandidatos(dados)
      const bytes = await envelope([...treino, ...triagem].map(publico), candidatos[0].contrato)
      const opcoes = { casosConfirmacao: Number(v.casos ?? fases.confirmacao.minimoCasos) }
      const limites = v['limite-chamada'] ? { porChamada: Number(v['limite-chamada']),
        porCandidato: Number(v['limite-candidato']), porRodada: Number(v['limite-rodada']) } : limitesReferencia
      const pendentes = candidatos.filter(c => porChamada(c, bytes) === null)
      const cenarios = pendentes.filter(c => c.alternativas.some(a => a?.recomendada && a.cotacao)).map(c => {
        const trocada = cenario(candidatos, c.id)
        return { troca: c.id + ' por ' + trocada.find(x => x.id === c.id).modelo,
          custos: planoCustos(trocada, bytes, opcoes), limites: analisarLimites(trocada, bytes, limites, opcoes) }
      })
      return console.log(JSON.stringify({ custos: planoCustos(candidatos, bytes, opcoes),
        limites: analisarLimites(candidatos, bytes, limites, opcoes), cenarios, sensibilidade: sensibilidade(bytes) },
      null, 2))
    }
    case 'ensaio': {
      const limites = { porChamada: Number(v['limite-chamada']), porCandidato: Number(v['limite-candidato']),
        porRodada: Number(v['limite-rodada']) }
      const r = await ensaiar({ fase: v.fase, pasta: v.destino, limites, ids: v.candidatos?.split(','),
        sinteticas: v.sinteticas })
      console.log(markdown(r))
      return console.log(JSON.stringify({ revisoes: r.revisoes }, null, 2))
    }
    default:
      throw new Error('Comandos: candidatos, tarifas, matriz, custos, ensaio. Execução paga não existe nesta etapa.')
  }
}

if (require.main === module) {
  main().catch(e => {
    console.error(e.message)
    process.exitCode = 1
  })
}

module.exports = { versao, validarCandidatos, bloqueios, tarifar, cotar, cotarPasta, cenario, planejar, matriz,
  conferirMatriz, carregarBateria, custoChamada, piorCaso, envelope, porChamada, planoCustos, analisarLimites,
  limitesReferencia, sensibilidade, chamar, percorrer, resumir, reavaliar, exigirMesmaVersao, selecionar, revisoes,
  limitesContrato, fronteira, wilson, markdown, ensaiar, provedorEnsaio, candidatosEnsaio, fases, cobertura, treino,
  triagem, criterios, categorias, politica, moldura, main }
