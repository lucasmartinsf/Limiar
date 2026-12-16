'use strict'

// Executor da NÚCLEO.05.R3.B. Sem opções, só cota: consulta o catálogo público de tarifas e não envia nenhum pedido ao
// modelo. O envio exige --executar, --usd e --destino, árvore limpa e manifesto idêntico ao versionado.
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const { parseArgs } = require('node:util')
const { endpoints } = require('../../ai/openrouter')
require('../../ai/router-error') // Carregado agora para entrar na conferência de módulos, não no meio de uma falha.
const { criarInterprete } = require('../servidor/interprete')
const { exigir } = require('../nucleo/integridade')
const { Orcamento, cotar } = require('./orcamento')
const r3 = require('./r3')

const raiz = path.join(__dirname, '..', '..')
const avaliacao = path.join(__dirname, '..', 'dados', 'avaliacao')
const manifestos = {
  publico: path.join(avaliacao, 'r3-manifesto.json'),
  reservado: path.join(avaliacao, 'r3-manifesto-reservado.json')
}
const privado = path.join(raiz, 'data', 'ai_lab')
const padrao = { modelo: 'openai/gpt-5.1', endpoint: 'openai/flex' }
const etapas = { triagem: { repeticoes: 1 }, confirmacao: { repeticoes: 2 } }
const minimoConfirmacao = { acertos: 26, total: 32 }

const sha256 = dados => createHash('sha256').update(dados).digest('hex')
const git = (...args) => execFileSync('git', args, { cwd: raiz, encoding: 'utf8', maxBuffer: 1 << 26 })

// ---------- o que será executado ----------

// Compara com o commit atual cada módulo carregado e cada manifesto usado. Outros arquivos fora do Git não interessam.
function verificarCodigo(usados = [manifestos.publico]) {
  const sujos = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)
  const commit = git('rev-parse', 'HEAD').trim()
  const blobs = new Map(git('ls-tree', '-r', '-z', 'HEAD').split('\0').filter(Boolean).map(linha => {
    const [dados, nome] = linha.split('\t')
    return [nome, dados.split(' ')[2]]
  }))
  const blob = dados => createHash('sha1').update('blob ' + dados.length + '\0').update(dados).digest('hex')
  const modulos = {}
  const divergentes = []
  for (const arquivo of [...Object.keys(require.cache), ...usados].sort()) {
    const nome = path.relative(raiz, arquivo).replaceAll('\\', '/')
    if (nome.startsWith('..') || path.isAbsolute(nome)) continue
    const bytes = fs.readFileSync(arquivo)
    const semCr = Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'))
    modulos[nome] = sha256(semCr)
    if (![blob(bytes), blob(semCr)].includes(blobs.get(nome))) divergentes.push(nome)
  }
  return { commit, sujos, divergentes, modulos, node: process.version }
}

// O manifesto do conjunto reservado leva o hash do arquivo e só hashes do conteúdo. Pode ser versionado sem revelá-lo.
const descrever = async reservados => reservados
  ? { reservado: reservados.hash, ...await r3.manifesto(reservados.conteudo) } : r3.manifesto()

async function conferirManifesto(reservados, arquivo = manifestos.publico) {
  exigir(fs.existsSync(arquivo), 'Manifesto ausente: congele antes de executar')
  const gravado = JSON.parse(fs.readFileSync(arquivo, 'utf8'))
  const atual = await descrever(reservados)
  exigir(JSON.stringify(gravado) === JSON.stringify(atual),
    'Manifesto divergente: casos, estados ou instruções mudaram')
  return sha256(JSON.stringify(gravado))
}

// O arquivo reservado é escrito por outro agente. O hash é o dos bytes do arquivo e acompanha o conteúdo até o registro
// da execução. Nenhum erro exibe o conteúdo.
function carregarReservados(arquivo, esperado) {
  exigir(/^[a-f0-9]{64}$/.test(esperado ?? ''), 'Informe o hash registrado do arquivo reservado')
  const bytes = fs.readFileSync(arquivo)
  exigir(sha256(bytes) === esperado, 'Arquivo reservado diferente do registrado')
  let conteudo
  try {
    conteudo = JSON.parse(bytes.toString('utf8'))
  } catch {
    throw new Error('Arquivo reservado ilegível')
  }
  r3.validarCasos(conteudo)
  const publicos = new Set(r3.acervo.casos.flatMap(c => [c.id, c.frase.trim().toLowerCase()]))
  exigir(!conteudo.casos.some(c => publicos.has(c.id) || publicos.has(c.frase.trim().toLowerCase())),
    'Arquivo reservado repete caso público')
  return { arquivo, hash: esperado, conteudo }
}

// Antes de qualquer gasto, todo caso reservado precisa ser alcançável nas duas formas de contrato.
async function ensaiarReservados({ conteudo }) {
  const { resumos } = await ensaiar({ configs: r3.configuracoes, ...montar(r3.configuracoes, conteudo, 1) })
  const falhas = [...new Set(resumos.flatMap(r => r.falhas))].sort()
  exigir(!falhas.length, 'Ensaio do arquivo reservado reprovou: ' + falhas.join(', '))
}

async function congelar(reservados, arquivo = reservados ? manifestos.reservado : manifestos.publico) {
  if (reservados) await ensaiarReservados(reservados)
  fs.writeFileSync(arquivo, JSON.stringify(await descrever(reservados), null, 2) + '\n')
  return arquivo
}

// Alterna a ordem das configurações a cada caso. Uma interrupção deixa quantidades parecidas em todas elas.
function montar(configs, { casos, semente }, repeticoes) {
  const chamadas = []
  for (let rep = 1; rep <= repeticoes; rep++) {
    for (const [i, caso] of casos.entries()) {
      for (const n of configs.keys()) {
        const config = configs[(n + i) % configs.length]
        chamadas.push({ config, caso, operacao: caso.id + '-' + rep })
      }
    }
  }
  return { casos, semente, chamadas }
}

function planejar({ etapa = 'triagem', finalistas, reservados } = {}) {
  exigir(Object.hasOwn(etapas, etapa), 'Etapa desconhecida')
  exigir(etapa === 'confirmacao' || (!reservados && !finalistas), 'A triagem usa só os casos públicos')
  let configs = r3.configuracoes
  let conteudo = r3.acervo
  if (etapa === 'confirmacao') {
    exigir(reservados, 'A confirmação exige o arquivo reservado')
    exigir(finalistas?.length > 0 && finalistas.length <= 2 && new Set(finalistas).size === finalistas.length,
      'Informe um ou dois finalistas')
    configs = finalistas.map(id => r3.configuracoes.find(c => c.id === id))
    exigir(configs.every(Boolean), 'Finalista desconhecido')
    conteudo = reservados.conteudo
  }
  return { etapa, finalistas, reservados, configs, ...montar(configs, conteudo, etapas[etapa].repeticoes) }
}

// Refaz o plano a partir dos arquivos. Um plano montado à mão, ou feito antes de o arquivo mudar, não é executado.
function conferirPlano({ etapa, finalistas, reservados, ...resto }) {
  const lidos = reservados && carregarReservados(reservados.arquivo, reservados.hash)
  const refeito = planejar({ etapa, finalistas, reservados: lidos })
  exigir(JSON.stringify(refeito) === JSON.stringify({ etapa, finalistas, reservados, ...resto }),
    'Plano diferente do conferido')
  return lidos
}

// Um catálogo só, e o mesmo endpoint para todas as configurações. Tarifa desconhecida interrompe em cotar().
async function cotarPlano(plano, { modelo = padrao.modelo, endpoint = padrao.endpoint, catalogo = endpoints } = {}) {
  exigir(/^[a-z0-9_.-]+\/[a-z0-9_.:-]+$/i.test(modelo) && !modelo.startsWith('openrouter/') &&
    !modelo.includes(':online'), 'Escolha um modelo direto sem pesquisa')
  exigir(typeof endpoint === 'string' && endpoint.trim(), 'Informe o endpoint')
  const lista = await catalogo(modelo, new AbortController().signal)
  const tarifas = new Map(plano.configs.map(c => [c.id, cotar(lista, c.saida, endpoint, c.raciocinio)]))
  const reservas = plano.chamadas.map(c => tarifas.get(c.config.id).reserve)
  return { modelo, endpoint, tarifas, cotacao: {
    etapa: plano.etapa, reservado: plano.reservados?.hash ?? null, modelo, endpoint, chamadas: plano.chamadas.length,
    maiorReservaUSD: Math.max(...reservas),
    semLiberacoesUSD: Number(reservas.reduce((n, x) => n + x, 0).toFixed(6)),
    configuracoes: plano.configs.map(c => ({ ...c, reservaUSD: tarifas.get(c.id).reserve }))
  } }
}

// ---------- execução ----------

const somar = (lista, campo) => lista.reduce((n, x) => n + (campo(x) ?? 0), 0)

// Custo efetivo é o conferido pelo orçamento. Estimado só aparece quando falta o efetivo; retido é a reserva mantida.
function resumir(config, linhas, planejadas) {
  const notas = Object.fromEntries(r3.dimensoes.map(d => [d, linhas.filter(l => l[d] === true).length]))
  const avaliadas = linhas.filter(l => l.situacao === 'avaliada')
  const metricas = linhas.map(l => l.consumo).filter(Boolean)
  const tempos = metricas.map(m => m.ms).sort((x, y) => x - y)
  return { configuracao: config.id, planejadas, executadas: linhas.length, completo: linhas.length === planejadas,
    acertos: linhas.filter(l => l.acerto).length, ...notas,
    rejeitadas: linhas.filter(l => l.situacao === 'rejeitada').length,
    tecnicas: linhas.filter(l => l.situacao === 'tecnica').length,
    materiais: avaliadas.filter(l => l.material.length).map(l => l.id),
    duvidas: avaliadas.filter(l => l.duvida.length).map(l => l.id),
    riscos: avaliadas.filter(l => l.risco).map(l => l.id),
    falhas: linhas.filter(l => !l.acerto).map(l => l.id),
    efetivoUSD: somar(metricas, m => m.usd), estimadoUSD: somar(metricas, m => m.estimativa),
    semCustoConfirmado: linhas.filter(l => l.consumo?.usd == null).length,
    tokens: { entrada: somar(metricas, m => m.tokens?.input_tokens),
      saida: somar(metricas, m => m.tokens?.output_tokens),
      raciocinio: somar(metricas, m => m.tokens?.reasoning_output_tokens) },
    latenciaMedianaMs: tempos.length ? tempos[Math.floor(tempos.length / 2)] : null }
}

// Regra fixada antes do envio: efeito material comprovado elimina; depois acerto integral; empate, menor custo. Custo
// igual mantém a ordem das configurações, da mudança menor para a maior. O que depende de uma classificação duvidosa ou
// de um custo não confirmado fica pendente para o mantenedor, e só os finalistas já certos são indicados.
function selecionar(resumos) {
  exigir(resumos.every(r => r.completo && !r.tecnicas), 'Triagem incompleta não seleciona')
  const nomes = lista => lista.map(r => r.configuracao)
  const aptas = resumos.filter(r => !r.materiais.length)
  const finalistas = []
  for (const acertos of [...new Set(aptas.map(r => r.acertos))].sort((x, y) => y - x)) {
    const vagas = 2 - finalistas.length
    if (!vagas) break
    const grupo = aptas.filter(r => r.acertos === acertos)
    const duvidosas = grupo.filter(r => r.duvidas.length)
    if (duvidosas.length) {
      return { finalistas, pendencia: { motivo: 'classificacao', configuracoes: nomes(duvidosas) } }
    }
    const semRecibo = grupo.some(r => r.semCustoConfirmado)
    if (semRecibo && grupo.length > vagas) {
      return { finalistas, pendencia: { motivo: 'custo', configuracoes: nomes(grupo) } }
    }
    if (!semRecibo) grupo.sort((x, y) => x.efetivoUSD - y.efetivoUSD)
    finalistas.push(...nomes(grupo).slice(0, vagas))
  }
  return { finalistas, pendencia: null }
}

// Qualificar leva a configuração à decisão do mantenedor. Não aprova uso nem muda o padrão do jogo.
function qualificar(r) {
  return r.completo && !r.tecnicas && r.planejadas === minimoConfirmacao.total && !r.materiais.length &&
    !r.duvidas.length && r.acertos >= minimoConfirmacao.acertos
}

async function percorrer(plano, criar, gravar = () => {}) {
  const linhas = new Map(plano.configs.map(c => [c.id, []]))
  let interrupcao = null
  for (const { config, caso, operacao } of plano.chamadas) {
    let consumo
    const interpretar = criar(config, caso, m => { consumo = m })
    const resultado = await r3.jogar(caso, interpretar, { operacao, semente: plano.semente })
    const nota = r3.avaliar(caso, resultado, consumo?.status)
    const linha = { configuracao: config.id, operacao, ...nota, proposta: resultado.registro?.proposta ?? null,
      resposta_exibida: resultado.exibido ?? null, consumo }
    // Recusada pelo orçamento, a chamada não saiu: não conta como executada.
    if (consumo?.status === 'ORCAMENTO') {
      interrupcao = 'ORCAMENTO'
      break
    }
    linhas.get(config.id).push(linha)
    gravar(linha)
    if (nota.situacao === 'tecnica' || consumo?.financeiro?.bloqueado) {
      interrupcao = consumo?.status ?? nota.motivo
      break
    }
  }
  const porConfig = plano.chamadas.length / plano.configs.length
  return { interrupcao, resumos: plano.configs.map(c => resumir(c, linhas.get(c.id), porConfig)) }
}

function ensaiar(plano) {
  return percorrer(plano, ({ contrato, raciocinio }, caso, observar) => criarInterprete({
    contrato, raciocinio, observar,
    mock: () => ({ output: caso.referencia[contrato === 'nucleo-05r3' ? 'r3' : 'r2'] })
  }))
}

function conferirDestino(destino, permitido) {
  const alvo = path.resolve(destino)
  const dentro = path.relative(permitido, alvo)
  exigir(dentro && !dentro.startsWith('..') && !path.isAbsolute(dentro),
    'O destino deve ficar em data/ai_lab, fora do Git')
  return alvo
}

async function executar(plano, { usd, destino, modelo, endpoint, catalogo, codigo = verificarCodigo,
  permitido = privado, manifestoReservado = manifestos.reservado } = {}) {
  exigir(process.env.LIMIAR_OPENROUTER_KEY, 'Chave ausente')
  exigir(typeof destino === 'string' && destino.trim(), 'Informe --destino')
  const pasta = conferirDestino(destino, permitido)
  const reservados = conferirPlano(plano)
  // O manifesto encena os 16 casos e carrega tudo o que a execução usa. A conferência do código vem depois dele.
  const conjunto = { instrumento: r3.versao, configuracoes: plano.configs.map(c => c.id), semente: plano.semente,
    manifesto: await conferirManifesto(), reservado: null }
  const usados = [manifestos.publico]
  if (reservados) {
    conjunto.reservado = { hash: reservados.hash, manifesto: await conferirManifesto(reservados, manifestoReservado) }
    await ensaiarReservados(reservados)
    usados.push(manifestoReservado)
  }
  const versao = codigo(usados)
  exigir(!versao.sujos.length, 'Há alterações rastreadas sem commit')
  exigir(!versao.divergentes.length, 'Módulos diferentes do commit: ' + versao.divergentes.join(', '))
  const { tarifas, cotacao, ...rota } = await cotarPlano(plano, { modelo, endpoint, catalogo })
  const orcamento = new Orcamento(usd)
  exigir(orcamento.resumo().teto >= cotacao.maiorReservaUSD, 'Orçamento insuficiente para uma requisição')

  fs.mkdirSync(pasta, { recursive: true })
  const eventos = path.join(pasta, 'eventos.jsonl')
  // wx: repetir o comando no mesmo destino falha aqui, sem reiniciar o orçamento nem sobrescrever resultados.
  fs.writeFileSync(eventos, '', { flag: 'wx' })
  let atual = {}
  const log = dados =>
    fs.appendFileSync(eventos, JSON.stringify({ em: new Date().toISOString(), ...atual, ...dados }) + '\n')
  log({ tipo: 'inicio', ...conjunto, cotacao, orcamento: orcamento.resumo(), ...versao })

  const operacoes = id => plano.chamadas.filter(c => c.config.id === id).map(c => ({ id: c.operacao }))
  const caixas = new Map(plano.configs.map(c =>
    [c.id, orcamento.bateria(rota.modelo, tarifas.get(c.id), operacoes(c.id))]))
  const criar = (config, caso, observar) => {
    atual = { configuracao: config.id, caso: caso.id }
    const charge = pedido => {
      const encerrar = caixas.get(config.id)(pedido)
      log({ tipo: 'reserva', operacao: pedido.operacao, ...orcamento.resumo() })
      return (status, info) => {
        const financeiro = encerrar(status, info)
        log({ tipo: 'liquidacao', operacao: pedido.operacao, status, financeiro })
        return financeiro
      }
    }
    return criarInterprete({ provider: 'openrouter', model: rota.modelo, pricing: tarifas.get(config.id), charge,
      saida: config.saida, contrato: config.contrato, raciocinio: config.raciocinio, observar })
  }
  // O corpo é registrado no ponto em que sai. O cabeçalho, que leva a chave, nunca é lido.
  const enviar = globalThis.fetch
  globalThis.fetch = async (url, opcoes) => {
    log({ tipo: 'envio', hash: sha256(opcoes?.body ?? ''), corpo: opcoes?.body ?? null })
    const r = await enviar(url, opcoes)
    const corpo = await r.clone().text()
    log({ tipo: 'retorno', http: r.status, hash: sha256(corpo), corpo })
    return r
  }
  let fim = { interrupcao: 'EXCECAO', resumos: [] }
  try {
    fim = await percorrer(plano, criar, linha => {
      fs.appendFileSync(path.join(pasta, 'resultados.jsonl'), JSON.stringify(linha) + '\n')
    })
  } finally {
    globalThis.fetch = enviar
    atual = {}
    const mudou = JSON.stringify(codigo(usados).modulos) !== JSON.stringify(versao.modulos)
    const completo = !fim.interrupcao && !mudou
    Object.assign(fim, { etapa: plano.etapa, ...conjunto, commit: versao.commit, codigoMudou: mudou, completo,
      financeiro: orcamento.resumo() })
    if (completo && plano.etapa === 'triagem') Object.assign(fim, selecionar(fim.resumos))
    if (completo && plano.etapa === 'confirmacao') {
      fim.qualificadas = fim.resumos.filter(qualificar).map(r => r.configuracao)
    }
    fs.writeFileSync(path.join(pasta, 'resumo.json'), JSON.stringify(fim, null, 2), { flag: 'wx' })
    log({ tipo: 'fim', ...fim })
  }
  return fim
}

async function main() {
  const { values: v } = parseArgs({ options: {
    ensaio: { type: 'boolean' }, congelar: { type: 'boolean' }, executar: { type: 'boolean' }, usd: { type: 'string' },
    destino: { type: 'string' }, modelo: { type: 'string' }, endpoint: { type: 'string' },
    etapa: { type: 'string' }, finalistas: { type: 'string' }, reservado: { type: 'string' }, hash: { type: 'string' }
  } })
  const reservados = v.reservado ? carregarReservados(v.reservado, v.hash) : undefined
  if (v.congelar) {
    exigir(!v.executar, 'Congelar e executar são passos separados')
    return console.log('Manifesto gravado em', path.relative(raiz, await congelar(reservados)))
  }
  const plano = planejar({ etapa: v.etapa, finalistas: v.finalistas?.split(','), reservados })
  if (v.ensaio) {
    exigir(!v.executar, 'O ensaio não envia pedidos')
    console.log('Ensaio com respostas de referência. Não mede compreensão de linguagem.')
    const { resumos } = await ensaiar(plano)
    return resumos.forEach(({ configuracao, acertos, executadas, falhas, materiais }) =>
      console.log({ configuracao, acertos, executadas, falhas, materiais }))
  }
  const rota = { modelo: v.modelo, endpoint: v.endpoint }
  if (!v.executar) {
    const { cotacao } = await cotarPlano(plano, rota)
    console.dir(cotacao, { depth: 4 })
    return console.log('Só cotação. Nenhum pedido foi enviado ao modelo.')
  }
  const fim = await executar(plano, { ...rota, usd: Number(v.usd ?? 0), destino: v.destino })
  console.dir(fim, { depth: 4 })
  if (!fim.completo) process.exitCode = 1
}

if (require.main === module) main().catch(e => {
  console.error(e.message)
  process.exitCode = 1
})

module.exports = { planejar, cotarPlano, ensaiar, executar, selecionar, qualificar, carregarReservados, congelar,
  verificarCodigo, conferirManifesto }
