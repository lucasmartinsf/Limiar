'use strict'

// Executor real da NÚCLEO.BENCH.01, autorizado pelo mantenedor em 18/12/2026 (14:11 UTC) para implementação e testes
// offline. Usa sem mudança o caminho congelado na matriz aprovada: plano, caixa, chamada pelo caminho do jogo, dois
// avaliadores, relatório e seleção de bench01.js. Só acrescenta três coisas: a conferência do catálogo público antes
// de cada rodada, a ponte para o adaptador real (bench01-ponte.js) e o registro de cada envio e retorno.
//
// Antes de enviar qualquer pedido: matriz idêntica à aprovada; árvore limpa e módulos iguais ao commit; candidatos,
// plano, limites e bateria conferidos; catálogo consultado de novo, com o mesmo endpoint, as mesmas tarifas, a mesma
// versão do modelo e o mesmo fornecedor da cotação aprovada; teto da rodada confirmado na linha de comando; chave
// presente. Sem retry, sem fallback e sem gasto fora da caixa.
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { parseArgs } = require('node:util')
const { Worker, MessageChannel, receiveMessageOnPort } = require('node:worker_threads')
// Carregados aqui para entrarem na conferência de módulos: a ponte os usa em outra thread.
require('../../ai/openrouter')
require('../../ai/router-error')
const { exigir } = require('../nucleo/integridade')
const { verificarCodigo } = require('./experimento-r3')
const { Caixa, pico, operacionais } = require('./bench01-caixa')
const b = require('./bench01')
const r3 = require('./r3')
const padrao = require('../dados/avaliacao/bench01-candidatos.json')

const raiz = path.join(__dirname, '..', '..')
const privado = path.join(raiz, 'data', 'ai_lab')
const arquivoMatriz = path.join(__dirname, '..', 'dados', 'avaliacao', 'bench01-matriz.json')
// Preparação da triagem (Lucas, 19/12/2026 02:20 UTC): matriz recongelada com c01 e c04 sem esforço (saída 2048), a
// fase `compatibilidade` (uma chamada para cada configuração alterada) e o limite dela. Planos de treino e triagem
// iguais. A do treino era `ffa2f883…` (BENCH.01.2, b006fcc). Vale depois da revisão do GPT e da aprovação do
// mantenedor no PR; outra matriz exige nova aprovação.
const matrizAprovada = 'a47797dd3b0d794821c7980a034c0657d339a1878102d8e63639f4dd6de888cc'
// Único destino aprovado. LIMIAR_OPENROUTER_URL diferente dele é recusada antes de qualquer reserva ou envio, e a
// ponte recusa qualquer outro endereço.
const origemAprovada = 'https://openrouter.ai/api/v1'
const origemCatalogo = origemAprovada + '/models/'
const arquivoPonte = path.join(__dirname, 'bench01-ponte.js')
const pastaTestes = path.join(__dirname, '..', 'testes')
// O mesmo tempo do intérprete no jogo (servidor/interprete.js). A thread principal fica parada durante a espera, então
// é a ponte quem corta a chamada.
const tempoChamada = 45000
const precos = ['entrada', 'saida', 'cacheLeitura', 'cacheGravacao', 'raciocinio', 'requisicao']
const sha256 = dados => createHash('sha256').update(dados).digest('hex')
const lerJson = arquivo => JSON.parse(fs.readFileSync(arquivo, 'utf8'))
const nomeArquivo = modelo => modelo.replace(/[^a-z0-9.-]+/gi, '_') + '.json'
const semMs = d => d.toISOString().replace(/\.\d{3}Z$/, 'Z')

function conferirDestino(destino, permitido = privado) {
  exigir(typeof destino === 'string' && destino.trim(), 'Informe --destino')
  const alvo = path.resolve(destino)
  const dentro = path.relative(permitido, alvo)
  exigir(dentro && !dentro.startsWith('..') && !path.isAbsolute(dentro),
    'O destino deve ficar em data/ai_lab, fora do Git')
  return alvo
}

// ---------- catálogo antes de cada rodada ----------

// GET público, sem chave e sem cabeçalho de autorização. Devolve os bytes exatos e a hora do cabeçalho Date.
async function obterCatalogo(modelo) {
  const url = origemCatalogo + modelo.split('/').map(encodeURIComponent).join('/') + '/endpoints'
  const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) })
  exigir(r.ok, 'Catálogo indisponível para ' + modelo + ' (HTTP ' + r.status + ')')
  const data = new Date(r.headers.get('date') ?? NaN)
  exigir(Number.isFinite(data.getTime()), 'Catálogo sem cabeçalho Date: ' + modelo)
  return { bytes: Buffer.from(await r.arrayBuffer()), data: semMs(data) }
}

// Confere um candidato aprovado contra uma cópia nova do catálogo. Divergência bloqueia: endpoint ausente ou fora das
// eliminatórias da política, tarifa diferente da aprovada, outra versão do modelo ou outro fornecedor. As preferências
// da política não são refeitas (dependem da lista ZDR do dia): o endpoint aprovado é mantido, e disponibilidade baixa
// vira aviso.
function conferirCandidato(c, { bytes, data }, entrada) {
  const divergencias = []
  const avisos = []
  const hash = sha256(bytes)
  let catalogo
  try {
    catalogo = JSON.parse(bytes.toString('utf8')).data
  } catch {
    return { id: c.id, data, hash, divergencias: ['catálogo ilegível'], avisos }
  }
  let r = null
  try {
    r = b.cotar(c, catalogo, { data, hash, entrada })
  } catch (e) {
    divergencias.push(e.message)
  }
  const e = r && catalogo.endpoints.find(x => x.tag === c.endpoint)
  if (r && !e) divergencias.push('endpoint aprovado ausente: ' + c.endpoint)
  if (e) {
    for (const d of r.cotacao.descartados.filter(x => x.tag === c.endpoint)) divergencias.push(...d.motivos)
    const t = b.tarifar(e.pricing, entrada)
    if (t.motivo) divergencias.push(t.motivo)
    else {
      for (const k of precos) {
        if (t.precos[k] === c.precos[k]) continue
        divergencias.push('tarifa ' + k + ': ' + c.precos[k] + ' aprovada, ' + t.precos[k])
      }
    }
    const versao = String(e.name ?? '').split(' | ')[1] ?? null
    if (versao !== c.versaoModelo) divergencias.push('versão do modelo: ' + c.versaoModelo + ' aprovada, ' + versao)
    if ((e.provider_name ?? null) !== c.provedor) {
      divergencias.push('fornecedor: ' + c.provedor + ' aprovado, ' + e.provider_name)
    }
    if (typeof e.uptime_last_1d === 'number' && e.uptime_last_1d < 95) {
      avisos.push('disponibilidade de ' + e.uptime_last_1d + '% no último dia')
    }
  }
  return { id: c.id, endpoint: c.endpoint, data, hash, divergencias, avisos }
}

// Consulta cada candidato da rodada, guarda as cópias (com hash e hora) e devolve os candidatos com a fonte renovada.
// Só a data e o hash da fonte mudam; endpoint, tarifas e configuração são os aprovados.
async function verificarCatalogo(candidatos, { obter = obterCatalogo, entrada, pasta } = {}) {
  const itens = []
  const renovados = []
  for (const c of candidatos) {
    const copia = await obter(c.modelo)
    const item = conferirCandidato(c, copia, entrada)
    if (pasta) {
      fs.mkdirSync(pasta, { recursive: true })
      fs.writeFileSync(path.join(pasta, nomeArquivo(c.modelo)), copia.bytes)
    }
    itens.push(item)
    renovados.push({ ...c, fonte: { ...c.fonte, data: copia.data, hash: item.hash } })
  }
  if (pasta) {
    fs.writeFileSync(path.join(pasta, 'consulta.json'),
      JSON.stringify({ origem: origemCatalogo, metodo: 'GET sem chave', itens }, null, 2) + '\n')
  }
  return { ok: itens.every(i => !i.divergencias.length), itens, renovados }
}

// ---------- ponte síncrona para o adaptador real ----------

// Uma thread com o adaptador real. `chamar` bloqueia a thread principal até a resposta, que chega por uma porta
// própria.
// Resposta de chamada antiga (depois de um corte por tempo) é descartada pelo número.
function criarPonte({ env = process.env, preparar, cenario, tempo = tempoChamada } = {}) {
  // A rede falsa só entra pelos testes: o arquivo precisa estar em limiar-nucleo/testes, e a linha de comando nunca a
  // passa.
  exigir(!preparar || !path.relative(pastaTestes, path.resolve(preparar)).startsWith('..'),
    'A rede falsa só pode vir de limiar-nucleo/testes')
  const sinal = new SharedArrayBuffer(4)
  const marca = new Int32Array(sinal)
  const { port1, port2 } = new MessageChannel()
  // A thread nunca recebe outro endereço: o adaptador usa o padrão, que é o aprovado.
  const { LIMIAR_OPENROUTER_URL: _, ...limpo } = env
  const worker = new Worker(arquivoPonte, {
    env: limpo, workerData: { sinal, porta: port2, preparar, cenario, origem: origemAprovada }, transferList: [port2] })
  worker.unref()
  let ultimo = 0
  return {
    // Com `captura`, o corpo é montado pelo adaptador e devolvido só como hash: nada sai da thread.
    chamar(pedido, { captura = false } = {}) {
      const id = ++ultimo
      worker.postMessage({ id, pedido, tempo, captura: captura === true })
      const limite = Date.now() + tempo + 5000
      while (Atomics.load(marca, 0) < id) {
        const resta = limite - Date.now()
        if (resta <= 0) return { ok: false, mensagem: 'TIMEOUT', infos: [], eventos: [], semResposta: true }
        Atomics.wait(marca, 0, Atomics.load(marca, 0), resta)
      }
      for (let m = receiveMessageOnPort(port1); m; m = receiveMessageOnPort(port1)) {
        if (m.message.id === id) return m.message
      }
      return { ok: false, mensagem: 'PROVIDER', infos: [], eventos: [], semResposta: true }
    },
    fechar() {
      port1.close()
      return worker.terminate()
    }
  }
}

// Provedor no formato que bench01.js espera: síncrono, entrega o recibo por `inspect` e devolve saída, tokens e custo.
// Um retorno de outro fornecedor (fallback) é registrado, e nenhum pedido sai depois dele: a chamada seguinte fica sem
// recibo e a caixa encerra a rodada.
const montarPedido = (candidato, req) => ({ model: candidato.modelo, system: req.system, prompt: req.prompt,
  schema: req.schema, limit: req.limit, effort: req.effort,
  pricing: { tag: candidato.endpoint, input: candidato.precos.entrada, output: candidato.precos.saida,
    fee: candidato.precos.requisicao } })

// ---------- classificação central das falhas (BENCH.01.2) ----------
//
// Única regra que decide se uma chamada sem recibo é falha operacional do candidato. Usada na execução (com a
// resposta da ponte) e na continuação (com os eventos gravados da origem). Devolve o status que a caixa aceita, ou
// null quando não há classificação segura, e então a ausência de recibo bloqueia a rodada inteira.
//
// - TIMEOUT: um envio, nenhum retorno e o corte de 45 s da ponte (na execução, a mensagem TIMEOUT da própria thread;
//   numa rodada anterior à BENCH.01.1, que não a gravava, pelo menos 45 s medidos).
// - RATE_LIMIT: um envio e um retorno HTTP 429 com erro estruturado e sem uso nem custo.
// - PROVIDER_5XX: um envio e um retorno HTTP 5xx com erro estruturado e sem uso nem custo.
// Erro de autenticação, autorização ou saldo (401, 402, 403), outro 4xx, 2xx com erro, corpo ilegível, thread sem
// resposta, recusa local, fallback ou erro que aponte outro fornecedor: null.
// Formato (revisão do GPT no PR #21): o corpo, `error` e, se vier, `error.metadata` precisam ser objetos (não nulos,
// não arrays); `error.code`, se vier, igual ao HTTP; `provider_name`, se vier, texto. Uso ou cobrança em qualquer
// dos três níveis (chave que fale de uso, custo, tokens, cobrança ou crédito, e `choices`) torna a evidência
// financeira ambígua: null, e a ausência de recibo bloqueia a rodada.
const objeto = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const chaveFinanceira = /usage|cost|token|billing|charge|credit|price|amount|choices/i
const temFinanceiro = o => Object.keys(o).some(k => chaveFinanceira.test(k))

function classificarFalha({ eventos, mensagem = null, semResposta = false, ms = null, provedor = null }) {
  if (semResposta) return null
  if (eventos.some(e => ['recusa_destino', 'recusa_local', 'fallback', 'captura'].includes(e.tipo))) return null
  const envios = eventos.filter(e => e.tipo === 'envio')
  const retornos = eventos.filter(e => e.tipo === 'retorno')
  if (envios.length !== 1 || retornos.length > 1) return null
  if (!retornos.length) {
    const corte = mensagem === null ? Number.isFinite(ms) && ms >= tempoChamada : mensagem === 'TIMEOUT'
    return corte ? 'TIMEOUT' : null
  }
  const { http, corpo } = retornos[0]
  let j = null
  try {
    j = JSON.parse(corpo)
  } catch {
    return null
  }
  if (!objeto(j) || !objeto(j.error)) return null
  const erro = j.error
  if (!(typeof erro.message === 'string' || Number.isFinite(erro.code))) return null
  if (erro.code !== undefined && erro.code !== http) return null
  if (erro.metadata !== undefined && !objeto(erro.metadata)) return null
  const metadata = erro.metadata ?? {}
  if ([j, erro, metadata].some(temFinanceiro)) return null
  const nome = metadata.provider_name
  if (nome !== undefined && nome !== null && typeof nome !== 'string') return null
  if (typeof nome === 'string' && provedor && nome.toLowerCase() !== provedor.toLowerCase()) return null
  if (http === 429) return 'RATE_LIMIT'
  if (Number.isInteger(http) && http >= 500 && http <= 599) return 'PROVIDER_5XX'
  return null
}

function criarProvedor(ponte, registrar) {
  let fallback = null
  let semFornecedor = 0
  const provedor = (candidato, chamada, req) => {
    const base = { operacao: chamada.operacao, candidato: candidato.id }
    if (fallback) {
      registrar({ ...base, tipo: 'recusa_local', motivo: 'fallback detectado em ' + fallback + '; nada enviado' })
      throw new Error('PROVIDER')
    }
    const r = ponte.chamar(montarPedido(candidato, req))
    for (const evento of r.eventos) registrar({ ...base, ...evento })
    if (r.semResposta) registrar({ ...base, tipo: 'sem_resposta', motivo: r.mensagem })
    const retorno = r.eventos.findLast(e => e.tipo === 'retorno')
    if (retorno && !retorno.provedor) semFornecedor++
    if (retorno?.provedor && retorno.provedor !== candidato.provedor) {
      fallback = chamada.operacao
      registrar({ ...base, tipo: 'fallback', esperado: candidato.provedor, recebido: retorno.provedor })
    }
    for (const info of r.infos) req.inspect?.(info)
    if (!r.ok && !r.infos.some(i => Number.isFinite(i.cost))) {
      // Toda falha sem recibo recebe classificação registrada; só as isoláveis chegam à caixa como falha operacional.
      const falha = classificarFalha({ eventos: r.eventos, mensagem: r.mensagem, semResposta: r.semResposta,
        provedor: candidato.provedor })
      registrar({ ...base, tipo: 'classificacao_falha', falha: falha ?? 'nao_isolavel', mensagem: r.mensagem,
        http: retorno?.http ?? null })
      if (falha) req.inspect?.({ falhaOperacional: falha })
    }
    if (!r.ok) throw r.sintaxe ? new SyntaxError(r.mensagem) : new Error(r.mensagem)
    return { output: r.output, usage: r.usage, cost: r.cost }
  }
  provedor.fallback = () => fallback
  // Retornos sem o campo provider: a ausência de fallback fica sem prova direta nessas chamadas.
  provedor.semFornecedor = () => semFornecedor
  return provedor
}

// ---------- rodada ----------

const manifestoCampos = ['fase', 'candidatos', 'plano', 'matriz', 'limites', 'teto', 'bateria']
const lerLinhas = arquivo => fs.existsSync(arquivo)
  ? fs.readFileSync(arquivo, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const decisoesValidas = ['confirmado', 'rejeitado']

// Erros críticos já gravados nesta rodada e as decisões humanas sobre eles, uma por ocorrência. Sem decisão, o
// candidato segue suspenso; confirmado, fica eliminado; só rejeitado (falso positivo) libera. Uma retomada nunca solta
// um candidato por conta própria.
function situacaoCriticos(pasta, manifesto) {
  const criticos = lerLinhas(path.join(pasta, 'resultados.jsonl')).filter(l => l.critico)
  const decididas = new Map()
  for (const d of lerLinhas(path.join(pasta, 'decisoes.jsonl'))) {
    exigir(d.plano === manifesto.plano && d.matriz === manifesto.matriz, 'Decisão de outra rodada: ' + d.operacao)
    exigir(criticos.some(l => l.operacao === d.operacao && l.candidato === d.candidato),
      'Decisão sem erro crítico registrado: ' + d.operacao)
    exigir(decisoesValidas.includes(d.decisao) && !decididas.has(d.operacao), 'Decisão inválida ou repetida: ' +
      d.operacao)
    decididas.set(d.operacao, d.decisao)
  }
  const suspensos = {}
  for (const l of criticos) {
    const d = decididas.get(l.operacao)
    if (d === 'confirmado') suspensos[l.candidato] = 'erro crítico confirmado: ' + l.operacao
    else if (!d && !suspensos[l.candidato]?.startsWith('erro crítico confirmado')) {
      suspensos[l.candidato] = 'erro crítico sem decisão: ' + l.operacao
    }
  }
  const com = valor => [...decididas].filter(([, d]) => d === valor).map(([op]) => op)
  return { suspensos, confirmados: com('confirmado'), rejeitados: com('rejeitado') }
}

// Registra a decisão de uma pessoa sobre um erro crítico desta rodada. Não reescreve decisão anterior nem age com a
// rodada em andamento.
function decidir({ destino, operacao, decisao, responsavel, nota = null, permitido = privado,
  hoje = () => new Date() } = {}) {
  const pasta = conferirDestino(destino, permitido)
  const arquivoManifesto = path.join(pasta, 'execucao.json')
  exigir(fs.existsSync(arquivoManifesto), 'Pasta sem rodada')
  exigir(!fs.existsSync(path.join(pasta, 'trava')), 'Rodada em andamento nesta pasta')
  exigir(decisoesValidas.includes(decisao), 'Decisão: confirmado ou rejeitado')
  exigir(typeof responsavel === 'string' && responsavel.trim(), 'Informe --responsavel')
  const manifesto = lerJson(arquivoManifesto)
  const linha = lerLinhas(path.join(pasta, 'resultados.jsonl')).find(l => l.operacao === operacao && l.critico)
  exigir(linha, 'Operação sem erro crítico nesta rodada')
  const arquivo = path.join(pasta, 'decisoes.jsonl')
  exigir(!lerLinhas(arquivo).some(d => d.operacao === operacao), 'Já decidida: decisões não são reescritas')
  const registro = { em: hoje().toISOString(), operacao, candidato: linha.candidato, decisao,
    responsavel: responsavel.trim(), nota, plano: manifesto.plano, matriz: manifesto.matriz }
  fs.appendFileSync(arquivo, JSON.stringify(registro) + '\n')
  return registro
}

// ---------- continuação de uma rodada anterior (BENCH.01.1 e BENCH.01.2) ----------

// Rodada de origem válida: a da matriz aprovada ou a de uma anterior aprovada: 8a51af2b (26aa721, a do treino
// interrompido em 18/12/2026) e 4624b3ff (BENCH.01.1, ea1f165, a da continuação interrompida pelo HTTP 429 da c08).
// Delas para esta, só os módulos abaixo mudaram; que o pedido enviado não muda é provado pela captura de cada operação
// reaproveitada (conferirEquivalencia). Qualquer outro módulo diferente recusa a continuação.
const matrizAnterior = '8a51af2b327c0d8ba12395db8742f9c1dec464e6e65ebf4c99321f090daa2ffe'
const matrizBench011 = '4624b3ff9087e64a3647c81b90ea20d953e21cfb6d73c1a54d2ff111601dae49'
const alteradosBench011 = ['limiar-nucleo/avaliacao/bench01.js', 'limiar-nucleo/avaliacao/bench01-caixa.js',
  'limiar-nucleo/avaliacao/bench01-executor.js', 'limiar-nucleo/avaliacao/bench01-ponte.js',
  'limiar-nucleo/dados/avaliacao/bench01-matriz.json']
const matrizesOrigem = { [matrizAnterior]: alteradosBench011, [matrizBench011]: alteradosBench011 }
const arquivosRodada = ['execucao.json', 'diario.jsonl', 'resultados.jsonl', 'eventos.jsonl']
const relativo = (base, alvo) => path.relative(base, alvo).replaceAll('\\', '/')

// Rodadas já gravadas em `permitido` com a mesma fase e o mesmo plano. Uma rodada nova do mesmo plano reenviaria o que
// já foi pago: só pode continuar a última delas.
function rodadasDoPlano(permitido, fase, plano) {
  if (!fs.existsSync(permitido)) return []
  return fs.readdirSync(permitido, { recursive: true }).map(String)
    .filter(n => path.basename(n) === 'execucao.json')
    .map(n => path.dirname(path.join(permitido, n)))
    .map(pasta => ({ pasta, manifesto: lerJson(path.join(pasta, 'execucao.json')) }))
    .filter(r => r.manifesto.fase === fase && r.manifesto.plano === plano)
}

// Confere a rodada de origem sem mudar nada nela: mesma rodada (fase, candidatos, plano, limites, teto e bateria),
// matriz aprovada, código igual fora da lista acima, diário, resultados e eventos coerentes entre si, sem fallback,
// recusa, thread sem resposta, erro crítico ou reserva em aberto. Toda ausência de recibo precisa ser falha
// operacional isolável: já registrada como tal, ou classificada agora por classificarFalha a partir dos eventos
// gravados (tempo esgotado de uma rodada anterior à BENCH.01.1, HTTP 429 ou 5xx de uma anterior à BENCH.01.2). Qualquer
// outra bloqueia, como antes.
function conferirOrigem(pasta, manifesto, permitido, candidatos = []) {
  const em = n => path.join(pasta, n)
  exigir(!fs.existsSync(em('trava')), 'Rodada de origem em andamento ou com trava órfã')
  const m = lerJson(em('execucao.json'))
  exigir(manifestoCampos.filter(k => k !== 'matriz').every(k => JSON.stringify(m[k]) === JSON.stringify(manifesto[k])),
    'A origem precisa da mesma fase, candidatos, plano, limites, teto e bateria')
  exigir(m.matriz === matrizAprovada || Object.hasOwn(matrizesOrigem, m.matriz), 'Origem com matriz não aprovada')
  const livres = matrizesOrigem[m.matriz] ?? []
  const provedores = new Map(candidatos.map(c => [c.id, c.provedor]))
  const nomes = new Set([...Object.keys(m.modulos ?? {}), ...Object.keys(manifesto.modulos)])
  const diferentes = [...nomes].filter(k => !livres.includes(k) && m.modulos?.[k] !== manifesto.modulos[k])
  exigir(!diferentes.length, 'Código diferente do usado na origem: ' + diferentes.join(', '))

  const diario = lerLinhas(em('diario.jsonl'))
  const resultados = lerLinhas(em('resultados.jsonl'))
  const eventos = lerLinhas(em('eventos.jsonl'))
  exigir(diario.some(l => l.tipo === 'abertura'), 'Diário de origem sem abertura')
  const reservas = new Map()
  const liquidacoes = new Map()
  for (const l of diario) {
    if (l.tipo === 'reserva') {
      exigir(!reservas.has(l.operacao), 'Reserva repetida na origem: ' + l.operacao)
      reservas.set(l.operacao, l)
    } else if (l.tipo === 'liquidacao') {
      exigir(reservas.has(l.operacao) && !liquidacoes.has(l.operacao), 'Liquidação incoerente na origem: ' + l.operacao)
      liquidacoes.set(l.operacao, l)
    }
  }
  exigir([...reservas.keys()].every(op => liquidacoes.has(op)), 'Reserva sem liquidação na origem')
  const proibidos = eventos.filter(e => ['fallback', 'recusa_local', 'recusa_destino', 'sem_resposta'].includes(e.tipo))
  exigir(!proibidos.length, 'Origem com ' + [...new Set(proibidos.map(e => e.tipo))].join(', '))
  // Envios desta origem e, se ela própria continuou outra, os que ela importou com a prova de equivalência.
  const envios = new Map(Object.entries(eventos.find(e => e.tipo === 'importacao')?.envios ?? {}))
  for (const e of eventos.filter(x => x.tipo === 'envio')) {
    exigir(!envios.has(e.operacao), 'Envio repetido na origem: ' + e.operacao)
    envios.set(e.operacao, e.hash)
  }
  exigir(resultados.length === liquidacoes.size && resultados.every(l => liquidacoes.has(l.operacao)) &&
    new Set(resultados.map(l => l.operacao)).size === resultados.length, 'Resultados e diário da origem divergem')
  const reaproveitadas = []
  const isoladas = []
  const falhas = {}
  for (const l of resultados) {
    const liq = liquidacoes.get(l.operacao)
    exigir(envios.has(l.operacao), 'Operação da origem sem envio registrado: ' + l.operacao)
    exigir(!l.critico, 'Erro crítico na origem: a continuação não leva decisões (' + l.operacao + ')')
    if (Number.isFinite(liq.custo)) {
      exigir(l.liquidacao === 'confirmada' && l.custo === liq.custo &&
        pico(liq.custo) <= reservas.get(l.operacao).reserva, 'Recibo incoerente na origem: ' + l.operacao)
      reaproveitadas.push(l.operacao)
    } else if (Object.hasOwn(operacionais, liq.status)) {
      exigir(l.liquidacao === operacionais[liq.status] && l.origem === operacionais[liq.status],
        'Falha operacional incoerente na origem: ' + l.operacao)
      isoladas.push(l.operacao)
    } else {
      // Os eventos gravados desta operação; o envio de uma importada está na importação, com o hash.
      const proprios = eventos.filter(e => e.operacao === l.operacao && e.tipo !== 'importacao')
      const lista = proprios.some(e => e.tipo === 'envio') ? proprios : [{ tipo: 'envio' }, ...proprios]
      const status = l.status === 'PROVIDER' && l.liquidacao === 'sem_recibo' && l.custo === null
        ? classificarFalha({ eventos: lista, ms: l.ms, provedor: provedores.get(l.candidato) ?? null }) : null
      exigir(status, 'Ausência de recibo na origem sem classificação segura: ' + l.operacao + '. Nada foi enviado.')
      const retorno = lista.find(e => e.tipo === 'retorno')
      falhas[l.operacao] = { status, evidencia: { ms: l.ms, limiteMs: tempoChamada, envio: envios.get(l.operacao),
        retorno: retorno ? { http: retorno.http, hash: retorno.hash } : false } }
      isoladas.push(l.operacao)
    }
  }
  const hashes = Object.fromEntries(arquivosRodada.map(n => [n, sha256(fs.readFileSync(em(n)))]))
  return { pasta, relativa: relativo(permitido, pasta), matriz: m.matriz, commit: m.commit ?? null, hashes, diario,
    resultados, envios: Object.fromEntries([...envios].filter(([op]) => liquidacoes.has(op))), reaproveitadas,
    isoladas, falhas }
}

// Prova de equivalência: para cada operação da origem, o código desta rodada monta o pedido pelo mesmo caminho
// (intérprete, contrato e adaptador real na ponte) e o corpo é comparado, por hash, ao enviado na origem. Nada sai da
// ponte, nada passa pela caixa. Uma diferença recusa a continuação inteira.
async function conferirEquivalencia(origem, p, candidatos, ponte) {
  const porId = new Map(candidatos.map(c => [c.id, c]))
  const casos = new Map(p.casos.map(c => [c.id, c]))
  const simulada = { reservar: () => ({ ok: true }), liquidar: () => ({}), registrada: () => false }
  const diferentes = []
  for (const [operacao, enviado] of Object.entries(origem.envios)) {
    const chamada = p.plano.chamadas.find(c => c.operacao === operacao)
    exigir(chamada, 'Operação da origem fora do plano: ' + operacao)
    const candidato = porId.get(chamada.candidato)
    let capturado = null
    const provedor = (c, ch, req) => {
      const r = ponte.chamar(montarPedido(c, req), { captura: true })
      const tipos = r.eventos.map(e => e.tipo)
      capturado = tipos.length === 1 && tipos[0] === 'captura' ? r.eventos[0].hash : null
      throw new Error('CAPTURA')
    }
    await b.chamar({ chamada, caso: casos.get(chamada.caso), candidato, semente: p.semente, caixa: simulada,
      reserva: b.piorCaso(candidato, p.bytes), provedor })
    if (capturado !== enviado) diferentes.push(operacao)
  }
  exigir(!diferentes.length, 'Pedido diferente do enviado na origem em ' + diferentes.join(', ') +
    ': condições experimentais não equivalentes. Nada foi enviado.')
  return Object.keys(origem.envios).length
}

// Leva a origem para a caixa nova (diário importado, falhas operacionais classificadas reclassificadas) e para os
// resultados (linhas copiadas; falha operacional sem nota). A pasta de origem não é tocada.
function importarOrigem(origem, caixa, pasta) {
  const resumo = caixa.importar(origem.diario, { origem: origem.relativa, hash: origem.hashes['diario.jsonl'],
    falhas: origem.falhas })
  const linhas = origem.resultados.map(l => {
    const falha = origem.falhas[l.operacao]
    if (!falha) return { ...l, importado: origem.relativa }
    const situacao = operacionais[falha.status]
    return { ...l, origem: situacao, liquidacao: situacao, custo: null, proposta: null, saida: null, notas: null,
      critico: false, importado: origem.relativa,
      reclassificado: { origem: l.origem, liquidacao: l.liquidacao, falha: falha.status, prova: falha.evidencia } }
  })
  fs.appendFileSync(path.join(pasta, 'resultados.jsonl'), linhas.map(l => JSON.stringify(l) + '\n').join(''))
  return resumo
}

// Prepara tudo o que não gasta: matriz, candidatos, plano, limites, bateria, destino e código.
async function preparar({ fase, destino, candidatos: ids, bateria, hashBateria, teto, limiteRodada, retomar = false,
  continuarDe, dados = padrao, permitido = privado, codigo = verificarCodigo, matriz = arquivoMatriz }) {
  const f = b.fases[fase]
  exigir(f, 'Fase desconhecida: use treino, compatibilidade, triagem ou confirmacao')
  const hashMatriz = b.conferirMatriz(dados, matriz)
  exigir(hashMatriz === matrizAprovada, 'Matriz diferente da aprovada: ' + hashMatriz)
  const lista = b.validarCandidatos(dados)
  const congelada = lerJson(matriz)

  let escolhidos = lista
  let casos
  let semente = r3.acervo.semente
  let hashBateriaUsada = null
  if (fase === 'confirmacao') {
    exigir(Array.isArray(ids) && ids.length >= 1 && ids.length <= f.maximo &&
      ids.every(id => lista.some(c => c.id === id)),
      'Informe de 1 a 3 finalistas com --candidatos, escolhidos por uma pessoa depois da triagem')
    exigir(bateria, 'A confirmação exige --bateria e --hash da bateria inédita registrada')
    const carregada = await b.carregarBateria(bateria, hashBateria)
    escolhidos = lista.filter(c => ids.includes(c.id))
    casos = carregada.casos
    semente = carregada.semente
    hashBateriaUsada = carregada.hash
  } else {
    exigir(!ids, 'Treino e triagem levam os doze candidatos da matriz; a compatibilidade, os fixados nela')
    exigir(!bateria, 'A bateria só entra na confirmação')
    // Compatibilidade: só os candidatos de configuração alterada, fixados na matriz.
    if (f.candidatos) escolhidos = lista.filter(c => f.candidatos.includes(c.id))
    casos = f.casos.map(id => r3.acervo.casos.find(c => c.id === id))
  }
  const plano = b.planejar(fase, escolhidos.map(c => c.id), casos.map(c => c.id), semente)
  if (fase !== 'confirmacao') exigir(plano.hash === congelada.planos[fase], 'Plano diferente do congelado na matriz')

  const aprovados = dados.limites
  exigir(aprovados && Number.isFinite(aprovados.porRodada?.[fase]), 'Limites aprovados ausentes')
  let porRodada = aprovados.porRodada[fase]
  if (limiteRodada !== undefined) {
    exigir(Number.isFinite(limiteRodada) && limiteRodada > 0 && limiteRodada <= porRodada,
      'O limite da rodada só pode baixar: o aprovado é ' + porRodada)
    porRodada = limiteRodada
  }
  const limites = { porChamada: aprovados.porChamada, porCandidato: aprovados.porCandidato, porRodada }
  exigir(teto === porRodada, 'Confirme o teto desta rodada com --teto ' + porRodada)

  const pasta = conferirDestino(destino, permitido)
  // Os módulos carregados, a ponte (que roda em outra thread) e a matriz, com o hash de cada um.
  const versao = codigo([matriz, arquivoPonte])
  exigir(!versao.sujos.length, 'Há alterações rastreadas sem commit')
  exigir(!versao.divergentes.length, 'Módulos diferentes do commit: ' + versao.divergentes.join(', '))

  const arquivoManifesto = path.join(pasta, 'execucao.json')
  const manifesto = { fase, candidatos: plano.candidatos, plano: plano.hash, matriz: hashMatriz, limites, teto,
    bateria: hashBateriaUsada, modulos: versao.modulos }
  // Trava da fase e do plano, para todas as pastas, antes de qualquer conferência de duplicidade: duas execuções do
  // mesmo plano (pastas diferentes, retomada e continuação) nunca correm juntas. Fica até o fim da rodada.
  const liberar = travarPlano(permitido, fase, plano.hash, pasta)
  try {
    return await prepararTravado({ fase, pasta, arquivoManifesto, manifesto, plano, escolhidos, casos, semente,
      limites, versao, retomar, continuarDe, permitido, liberar })
  } catch (erro) {
    liberar()
    throw erro
  }
}

// Trava exclusiva por fase e hash do plano, em `permitido/bench01-travas`. Criada com `wx`: só um processo a obtém.
// Trava órfã (processo morto à força) é removida por uma pessoa depois de conferir os diários, como a da caixa.
function travarPlano(permitido, fase, plano, pasta) {
  const dir = path.join(permitido, 'bench01-travas')
  fs.mkdirSync(dir, { recursive: true })
  const arquivo = path.join(dir, fase + '-' + plano + '.trava')
  try {
    fs.writeFileSync(arquivo, JSON.stringify({ pid: process.pid, pasta: relativo(permitido, pasta),
      em: new Date().toISOString() }) + '\n', { flag: 'wx' })
  } catch (erro) {
    if (erro.code !== 'EEXIST') throw erro
    throw new Error('Outra execução desta fase e deste plano está em andamento, ou há trava órfã em ' +
      relativo(raiz, arquivo) + '. Nada foi enviado.')
  }
  let ativa = true
  return () => {
    if (!ativa) return
    ativa = false
    fs.rmSync(arquivo, { force: true })
  }
}

async function prepararTravado({ fase, pasta, arquivoManifesto, manifesto, plano, escolhidos, casos, semente,
  limites, versao, retomar, continuarDe, permitido, liberar }) {
  let origem = null
  let continuacao = null
  if (fs.existsSync(arquivoManifesto)) {
    exigir(retomar, 'Pasta já usada: para continuar a mesma rodada, use --retomar')
    exigir(continuarDe === undefined, 'Use --retomar ou --continuar-de, não os dois')
    // Rodada já continuada em outra pasta: a continuação a importou, e retomá-la enviaria fora da cadeia. Conferido
    // antes de tudo, valha a rodada a matriz que valer.
    const continuadaEm = rodadasDoPlano(permitido, fase, plano.hash)
      .filter(r => r.manifesto.continuacaoDe?.pasta === relativo(permitido, pasta))
    exigir(!continuadaEm.length, 'Esta rodada já foi continuada em ' +
      continuadaEm.map(r => relativo(raiz, r.pasta)).join(', ') + ': retome a continuação mais recente')
    const anterior = lerJson(arquivoManifesto)
    exigir(manifestoCampos.every(k => JSON.stringify(anterior[k]) === JSON.stringify(manifesto[k])),
      'A retomada precisa da mesma fase, candidatos, plano, matriz, limites, teto e bateria')
    // Mudança só de documentação não altera estes hashes; código diferente não se mistura na mesma rodada.
    exigir(JSON.stringify(anterior.modulos) === JSON.stringify(manifesto.modulos),
      'Código diferente do usado nesta rodada: a retomada exige os mesmos módulos')
    continuacao = anterior.continuacaoDe ?? null
  } else {
    exigir(!retomar, 'Nada a retomar nesta pasta')
    // Só cópias do catálogo de uma conferência recusada podem estar na pasta.
    exigir(!fs.existsSync(pasta) || fs.readdirSync(pasta).every(n => n.startsWith('catalogo-')),
      'Use uma pasta nova para cada rodada')
    // Prevenção de cobrança duplicada: o que uma rodada do mesmo plano já enviou não sai de novo por uma pasta nova.
    const anteriores = rodadasDoPlano(permitido, fase, plano.hash).filter(r => r.pasta !== pasta)
    const continuadas = new Set(anteriores.map(r => r.manifesto.continuacaoDe?.pasta).filter(Boolean))
    if (continuarDe === undefined) {
      exigir(!anteriores.length, 'Já existe rodada desta fase e deste plano em ' +
        anteriores.map(r => relativo(raiz, r.pasta)).join(', ') +
        ': continue a última com --continuar-de, para não reenviar o que já foi pago')
    } else {
      const pastaOrigem = conferirDestino(continuarDe, permitido)
      exigir(anteriores.some(r => r.pasta === pastaOrigem), 'A origem não é uma rodada desta fase e deste plano')
      exigir(!continuadas.has(relativo(permitido, pastaOrigem)),
        'Esta origem já foi continuada: continue a rodada mais recente')
      origem = conferirOrigem(pastaOrigem, manifesto, permitido, escolhidos)
    }
  }

  const contrato = escolhidos[0].contrato
  const bytes = await b.envelope(casos, contrato, semente)
  // A cotação aprovada mediu o maior pedido dos dezesseis casos públicos; a bateria pode ter pedido maior.
  const publicos = await b.envelope([...b.treino, ...b.triagem].map(id => r3.acervo.casos.find(c => c.id === id)),
    contrato)
  return { fase, pasta, arquivoManifesto, manifesto, plano, escolhidos, casos, semente, limites, bytes,
    entrada: Math.max(bytes, publicos) + b.moldura, versao, origem, continuacao, permitido, liberar }
}

async function executar(opcoes = {}) {
  const { obter = obterCatalogo, env = process.env, ponte: fabricar = criarPonte, hoje: relogio = () => new Date(),
    codigo = verificarCodigo, matriz = arquivoMatriz } = opcoes
  // Antes de tudo: nenhum endereço além do aprovado. O valor não é mostrado (poderia conter credencial).
  exigir(env.LIMIAR_OPENROUTER_URL === undefined || env.LIMIAR_OPENROUTER_URL === origemAprovada,
    'LIMIAR_OPENROUTER_URL aponta para endereço não aprovado: a BENCH.01 só envia a ' + origemAprovada +
    '. Nada foi enviado.')
  const p = await preparar(opcoes)
  // A trava do plano, obtida na preparação, só é solta no fim da rodada, com sucesso ou não.
  try {
    return await executarTravado(p, { obter, env, fabricar, relogio, codigo, matriz })
  } finally {
    p.liberar()
  }
}

async function executarTravado(p, { obter, env, fabricar, relogio, codigo, matriz }) {
  exigir(env.LIMIAR_OPENROUTER_KEY, 'Chave ausente: defina LIMIAR_OPENROUTER_KEY')
  const criticos = situacaoCriticos(p.pasta, p.manifesto)
  const quando = semMs(relogio()).replace(/[-:]/g, '')
  const verificacao = await verificarCatalogo(p.escolhidos, { obter, entrada: p.entrada,
    pasta: path.join(p.pasta, 'catalogo-' + quando) })
  if (!verificacao.ok) {
    const lista = verificacao.itens.filter(i => i.divergencias.length)
      .map(i => i.id + ': ' + i.divergencias.join('; ')).join(' | ')
    throw new Error('Catálogo diferente da cotação aprovada. Nada foi enviado. ' + lista)
  }
  // A hora do servidor do catálogo pode estar segundos à frente do relógio local.
  const hoje = new Date(Math.max(relogio().getTime(), ...verificacao.renovados.map(c => Date.parse(c.fonte.data))))
  for (const c of verificacao.renovados) {
    const motivos = b.bloqueios(c, hoje)
    exigir(!motivos.length, 'Candidato bloqueado ' + c.id + ': ' + motivos.join(', '))
  }

  const eventos = path.join(p.pasta, 'eventos.jsonl')
  const registrar = e => fs.appendFileSync(eventos, JSON.stringify({ em: new Date().toISOString(), ...e }) + '\n')
  const ponte = fabricar({ env })
  let caixa = null
  const plano = { ...p.plano, hoje }
  let fim = { interrupcao: 'exceção', suspensos: {} }
  let provedor
  try {
    // Continuação: a equivalência é provada antes de qualquer gravação; a importação vem antes do manifesto, para que
    // uma falha no meio não marque a origem como continuada.
    const equivalentes = p.origem ? await conferirEquivalencia(p.origem, p, verificacao.renovados, ponte) : 0
    caixa = new Caixa(p.pasta, p.limites).abrir()
    if (p.origem) importarOrigem(p.origem, caixa, p.pasta)
    else exigir(!p.continuacao || caixa.importacao(), 'Continuação sem importação registrada: use uma pasta nova')
    const continuacaoDe = p.origem && { pasta: p.origem.relativa, matriz: p.origem.matriz, commit: p.origem.commit,
      hashes: p.origem.hashes, reaproveitadas: p.origem.reaproveitadas, isoladas: p.origem.isoladas,
      falhas: p.origem.falhas }
    if (!fs.existsSync(p.arquivoManifesto)) {
      fs.writeFileSync(p.arquivoManifesto, JSON.stringify({ ...p.manifesto, commit: p.versao.commit,
        node: p.versao.node, inicio: relogio().toISOString(), ...(continuacaoDe && { continuacaoDe }) }, null, 2) +
        '\n', { flag: 'wx' })
    }
    registrar({ tipo: 'inicio', ...p.manifesto, modulos: undefined, commit: p.versao.commit,
      catalogo: 'catalogo-' + quando, suspensosAntes: criticos.suspensos,
      avisos: verificacao.itens.filter(i => i.avisos.length).map(i => ({ id: i.id, avisos: i.avisos })) })
    if (p.origem) {
      registrar({ tipo: 'importacao', ...continuacaoDe, envios: p.origem.envios,
        equivalencia: { metodo: 'captura do corpo pelo adaptador, sem envio', operacoes: equivalentes } })
    }
    provedor = criarProvedor(ponte, registrar)
    // Candidato com erro crítico sem decisão ou confirmado não recebe pedido nenhum nesta execução.
    const enviaveis = { ...plano, chamadas: plano.chamadas.filter(c => !criticos.suspensos[c.candidato]) }
    fim = await b.percorrer(enviaveis, { casos: new Map(p.casos.map(c => [c.id, c])),
      candidatos: verificacao.renovados, semente: p.semente, caixa, provedor, pasta: p.pasta, bytes: p.bytes })
  } finally {
    await ponte.fechar()
    caixa?.fechar()
  }
  const suspensos = { ...criticos.suspensos, ...fim.suspensos }
  const linhas = lerLinhas(path.join(p.pasta, 'resultados.jsonl'))
  const resumos = b.resumir(plano, linhas, { suspensos, candidatos: verificacao.renovados })
  const completo = !fim.interrupcao && !Object.keys(suspensos).length && !provedor.fallback() &&
    linhas.length === plano.chamadas.length
  // Concluída: sem interrupção nem fallback, e cada chamada do plano registrada ou de um candidato suspenso. Não é
  // "completa": o suspenso fica incompleto e nomeado.
  const feitas = new Set(linhas.map(l => l.operacao))
  const concluida = !fim.interrupcao && !provedor.fallback() &&
    plano.chamadas.every(c => feitas.has(c.operacao) || suspensos[c.candidato])
  // Seleção é só proposta: avaliador não homologado, nenhuma promoção automática; uma pessoa decide quem avança.
  const selecao = b.fases[p.fase].pontua === false ? null : b.selecionar(p.fase, resumos,
    { criticosConfirmados: criticos.confirmados, criticosRejeitados: criticos.rejeitados })
  // Só os módulos conferidos no início: um módulo carregado depois não é mudança de código.
  const depois = codigo([matriz, arquivoPonte]).modulos
  const codigoMudou = Object.entries(p.versao.modulos).some(([k, v]) => depois[k] !== v)
  const relatorio = { titulo: 'BENCH.01 — execução real (' + p.fase + ')', plano, resumos, selecao,
    caixa: caixa.resumo(), interrupcao: fim.interrupcao ?? (provedor.fallback() ? 'fallback detectado' : null),
    contrato: b.limitesContrato(linhas, verificacao.renovados), eficientes: b.fronteira(resumos), sinteticas: [],
    observacao: 'Execução real, exploratória e supervisionada. Avaliador qa02.2 não homologado; a seleção é uma ' +
      'proposta para revisão humana e nenhum modelo é promovido automaticamente. Matriz ' + matrizAprovada + '.' }
  fs.writeFileSync(path.join(p.pasta, 'relatorio.md'), b.markdown(relatorio))
  const revisoes = b.revisoes(linhas, p.semente, selecao?.escolhidos, selecao?.corte)
  const resumo = { fase: p.fase, completo: completo && !codigoMudou, concluida: concluida && !codigoMudou, codigoMudou,
    interrupcao: relatorio.interrupcao,
    suspensos, criticos: { confirmados: criticos.confirmados, rejeitados: criticos.rejeitados },
    fallback: provedor.fallback(), semFornecedor: provedor.semFornecedor(),
    chamadas: { planejadas: plano.chamadas.length, registradas: linhas.length }, caixa: relatorio.caixa,
    selecaoProposta: selecao, revisoes }
  fs.writeFileSync(path.join(p.pasta, 'resumo.json'), JSON.stringify(resumo, null, 2) + '\n')
  registrar({ tipo: 'fim', completo: resumo.completo, concluida: resumo.concluida, interrupcao: resumo.interrupcao,
    comprometido: relatorio.caixa.comprometido, semRecibo: relatorio.caixa.semRecibo })
  return { ...resumo, pasta: p.pasta, relatorio }
}

// ---------- linha de comando ----------

async function main(argv = process.argv.slice(2)) {
  const { values: v, positionals: [comando] } = parseArgs({ args: argv, allowPositionals: true, options: {
    fase: { type: 'string' }, destino: { type: 'string' }, candidatos: { type: 'string' }, bateria: { type: 'string' },
    hash: { type: 'string' }, teto: { type: 'string' }, 'limite-rodada': { type: 'string' },
    retomar: { type: 'boolean' }, 'continuar-de': { type: 'string' }, catalogo: { type: 'string' },
    operacao: { type: 'string' },
    decisao: { type: 'string' }, responsavel: { type: 'string' }, nota: { type: 'string' }
  } })
  const ids = v.candidatos?.split(',')
  switch (comando) {
    case 'verificar': {
      // Só o catálogo público (ou uma cópia local com --catalogo). Nenhum pedido ao modelo, nenhuma chave.
      const lista = b.validarCandidatos()
      const escolhidos = ids ? lista.filter(c => ids.includes(c.id)) : lista
      const publicos = [...b.treino, ...b.triagem].map(id => r3.acervo.casos.find(c => c.id === id))
      const entrada = await b.envelope(publicos, lista[0].contrato) + b.moldura
      const pasta = v.catalogo ? conferirDestino(v.catalogo) : null
      const obter = pasta ? async modelo => {
        const arquivo = ['', 'alternativas'].map(d => path.join(pasta, d, nomeArquivo(modelo))).find(fs.existsSync)
        exigir(arquivo, 'Sem cópia para ' + modelo)
        const consulta = lerJson(path.join(path.dirname(arquivo), 'consulta.json'))
        return { bytes: fs.readFileSync(arquivo), data: consulta.data }
      } : obterCatalogo
      const r = await verificarCatalogo(escolhidos, { obter, entrada })
      for (const i of r.itens) {
        const vence = new Date(Date.parse(i.data) + padrao.validadeHoras * 3600000).toISOString()
        console.log(i.id, i.endpoint, i.data, 'vale até', vence, '|',
          i.divergencias.join('; ') || 'igual à cotação aprovada',
          i.avisos.length ? '| avisos: ' + i.avisos.join('; ') : '')
      }
      if (!r.ok) process.exitCode = 1
      return r
    }
    case 'executar': {
      const r = await executar({ fase: v.fase, destino: v.destino, candidatos: ids, bateria: v.bateria,
        hashBateria: v.hash, teto: v.teto === undefined ? undefined : Number(v.teto),
        limiteRodada: v['limite-rodada'] === undefined ? undefined : Number(v['limite-rodada']), retomar: v.retomar,
        continuarDe: v['continuar-de'] })
      console.log(b.markdown(r.relatorio))
      console.log(JSON.stringify({ completo: r.completo, concluida: r.concluida, interrupcao: r.interrupcao,
        suspensos: r.suspensos, comprometido: r.caixa.comprometido, confirmado: r.caixa.confirmado,
        semRecibo: r.caixa.semRecibo, pasta: path.relative(raiz, r.pasta) }, null, 2))
      if (!r.completo) process.exitCode = 1
      return r
    }
    case 'decidir': {
      // Decisão de uma pessoa sobre um erro crítico; não envia nada.
      const d = decidir({ destino: v.destino, operacao: v.operacao, decisao: v.decisao, responsavel: v.responsavel,
        nota: v.nota ?? null })
      console.log('Decisão registrada:', d.operacao, d.decisao, 'por', d.responsavel)
      return d
    }
    default:
      throw new Error('Comandos: verificar, executar, decidir')
  }
}

if (require.main === module) {
  main().catch(e => {
    console.error(e.message)
    process.exitCode = 1
  })
}

module.exports = { matrizAprovada, matrizAnterior, matrizBench011, origemAprovada, tempoChamada, situacaoCriticos,
  decidir, conferirCandidato, verificarCatalogo, obterCatalogo, criarPonte, criarProvedor, classificarFalha,
  conferirOrigem,
  conferirEquivalencia, travarPlano, preparar, executar,
  main }
