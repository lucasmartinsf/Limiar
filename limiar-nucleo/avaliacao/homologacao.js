'use strict'

// NÚCLEO.05.QA. Homologação do instrumento r3b.2, só offline. Reproduz as respostas já gravadas, monta o pacote cego
// para julgamento humano e guarda à parte o mapa com as notas automáticas. Não chama modelos e não altera r3.js, casos,
// manifestos ou registros de origem. Com o conjunto reservado, nenhuma saída ou erro mostra conteúdo.
const fs = require('node:fs')
const path = require('node:path')
const { createHash, randomBytes } = require('node:crypto')
const { isDeepStrictEqual: iguais, parseArgs } = require('node:util')
const { valid } = require('../../ai/gateway')
const { criarInterprete } = require('../servidor/interprete')
const r3 = require('./r3')
const x = require('./experimento-r3')
const votos = require('./homologacao-votos')

const raiz = path.join(__dirname, '..', '..')
const privado = path.join(raiz, 'data', 'ai_lab')
const dados = path.join(__dirname, '..', 'dados', 'avaliacao')
const versaoPacote = 'pacote-qa.2'

// Hashes publicados em TRIAGEM-R3C.md e CONFIRMACAO-R3D.md. Um registro diferente não é o que foi avaliado.
const registros = {
  publico: {
    etapa: 'triagem', pasta: path.join(privado, 'nucleo-05r3c', 'triagem-20261216'),
    manifesto: path.join(dados, 'r3-manifesto.json'),
    arquivos: {
      'eventos.jsonl': '5521536c73038454aa2de61b63ddaf9cf289647f0025341f13328f6bd0d8ffd9',
      'resultados.jsonl': 'fc9a535117d24c0af687b7ba0f3a35d9003d9380df0a8e9b6533ae6f056eae0c',
      'resumo.json': '8c86833f8885e25678d52cbcf61a102a538b24ae5694570d1edff0d5350080aa'
    }
  },
  reservado: {
    etapa: 'confirmacao', pasta: path.join(privado, 'nucleo-05r3d', 'confirmacao-20261216'),
    manifesto: path.join(dados, 'r3-manifesto-reservado.json'),
    casos: { arquivo: path.join(privado, 'limiar-r3-reservado.json'),
      hash: '967ac9e4383b41a663ddf15af3fc0224b993a926f2ae37aa3bd8959b8fb04892' },
    arquivos: {
      'eventos.jsonl': '7a9821aba15e78c1a0753333ad36a39e8a6e333a3d07f6c66ebbe338dd8257e9',
      'resultados.jsonl': '532cce46270eb7ebd9686c0f4b1acbfd279e995e4a880ae35c2c4e0c822f4bf0',
      'resumo.json': 'df6efa7871a680e96b062af397e683b0b32d99b5fcaf27499bb3859a75dc9517'
    }
  }
}

// Só as mensagens desta classe são exibidas. Elas são escritas aqui e nunca levam conteúdo de caso ou resposta.
const { Falha, exigir, sha256, selar } = votos

// ---------- registros ----------

function lerRegistros({ pasta, arquivos }) {
  const textos = {}
  for (const [nome, esperado] of Object.entries(arquivos)) {
    const arquivo = path.join(pasta, nome)
    exigir(fs.existsSync(arquivo), 'Registro ausente: ' + nome)
    const bytes = fs.readFileSync(arquivo)
    exigir(sha256(bytes) === esperado, 'Registro diferente do publicado: ' + nome)
    textos[nome] = bytes.toString('utf8')
  }
  // O erro de JSON.parse cita um trecho do texto, então não pode subir.
  const ler = (texto, nome) => {
    try {
      return JSON.parse(texto)
    } catch {
      throw new Falha('Registro ilegível: ' + nome)
    }
  }
  const linhas = nome => textos[nome].split('\n').filter(Boolean).map(l => ler(l, nome))
  return { eventos: linhas('eventos.jsonl'), resultados: linhas('resultados.jsonl'),
    resumo: ler(textos['resumo.json'], 'resumo.json') }
}

const chaveDe = (configuracao, operacao) => configuracao + ' ' + operacao

// Um evento de cada tipo por chamada, na ordem do plano. Falta, repetição ou troca interrompe.
function parear({ eventos, resultados }, plano) {
  const [inicio, ...meio] = eventos
  const fim = meio.pop()
  exigir(inicio?.tipo === 'inicio' && fim?.tipo === 'fim', 'Registro sem início ou fim')
  const tipos = ['reserva', 'envio', 'retorno', 'liquidacao']
  const total = plano.chamadas.length
  exigir(meio.length === total * tipos.length, 'Eventos faltantes ou duplicados: ' + meio.length)
  exigir(resultados.length === total, 'Resultados faltantes ou duplicados: ' + resultados.length)
  const porChave = new Map(resultados.map(r => [chaveDe(r.configuracao, r.operacao), r]))
  exigir(porChave.size === total, 'Resultado duplicado')
  return plano.chamadas.map((chamada, i) => {
    const { config, caso, operacao } = chamada
    const onde = chaveDe(config.id, operacao)
    const grupo = meio.slice(i * tipos.length, (i + 1) * tipos.length)
    exigir(grupo.every((e, n) => e.tipo === tipos[n] && e.configuracao === config.id && e.caso === caso.id),
      'Evento fora do plano em ' + onde)
    const [reserva, envio, retorno, liquidacao] = grupo
    exigir(reserva.operacao === operacao && liquidacao.operacao === operacao, 'Operação trocada em ' + onde)
    exigir([envio, retorno].every(e => sha256(e.corpo) === e.hash), 'Corpo diferente do hash em ' + onde)
    const gravado = porChave.get(onde)
    exigir(gravado && gravado.id === caso.id, 'Resultado ausente: ' + onde)
    return { ...chamada, onde, envio, retorno, liquidacao, gravado }
  })
}

// O executor carregou estes módulos. Com outro código, uma nota igual não provaria nada.
function conferirModulos({ modulos }) {
  const diferentes = Object.entries(modulos).filter(([nome, esperado]) => {
    const arquivo = path.join(raiz, nome)
    return !fs.existsSync(arquivo) || sha256(fs.readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n')) !== esperado
  })
  exigir(!diferentes.length, 'Código diferente do executado: ' + diferentes.map(([nome]) => nome).join(', '))
  return Object.keys(modulos).length
}

function interpretarCorpo({ corpo }) {
  try {
    return JSON.parse(corpo)
  } catch {
    return null
  }
}

// ---------- replay ----------

// A mesma leitura do adaptador do provedor, sem rede: término anormal ou texto ilegível é INVALID.
function responderGravado(retorno) {
  const corpo = interpretarCorpo(retorno)
  const escolha = corpo?.choices?.[0]
  const bruto = escolha?.message?.content
  // Nomes neutros, sem o texto do provedor. Cortada ou vazia, a saída não mostra o que o intérprete entendeu.
  const termino = retorno.http !== 200 || !escolha ? 'sem_resposta'
    : { stop: 'completo', length: 'limite', content_filter: 'filtro' }[escolha.finish_reason] ?? 'outro'
  return { termino, bruto: typeof bruto === 'string' ? bruto : null, mock: () => {
    if (retorno.http !== 200) throw new Error('PROVIDER')
    if (escolha?.finish_reason !== 'stop' || typeof bruto !== 'string' || !bruto.trim()) throw new Error('INVALID')
    return { output: JSON.parse(bruto) }
  } }
}

// O que a pessoa precisa saber de uma saída que não foi executada: se chegou inteira e por que foi recusada. Não usa a
// nota do instrumento, só o registro da chamada e o mesmo validador de esquema do jogo.
function descreverSaida({ bruto, termino }, esquema) {
  let saida = bruto
  let motivo
  try {
    saida = JSON.parse(bruto)
  } catch {
    motivo = 'nao_json' // O texto segue como veio.
  }
  if (termino !== 'completo' || !bruto?.trim()) return { saida, situacao: 'interrompida', motivo: null }
  motivo ??= valid(saida, esquema) ? 'regra_da_forma' : 'fora_do_esquema'
  return { saida, situacao: 'recusada', motivo }
}

async function semRede(executar) {
  const anterior = globalThis.fetch
  globalThis.fetch = async () => { throw new Error('Rede bloqueada na homologação') }
  try {
    return await executar()
  } finally {
    globalThis.fetch = anterior
  }
}

const resumirPedido = corpo => {
  const { messages: [sistema, usuario], response_format: { json_schema: { schema } } } = JSON.parse(corpo)
  return sha256(JSON.stringify({ system: sistema.content, prompt: usuario.content, schema }))
}

async function repetir({ config, caso, operacao, onde, envio, retorno, gravado }, { semente, manifesto }) {
  exigir(resumirPedido(envio.corpo) === manifesto.configuracoes[config.id].pedidos[caso.id],
    'Pedido diferente do manifesto em ' + onde)
  const { bruto, mock, termino } = responderGravado(retorno)
  let status
  const interpretar = criarInterprete({ contrato: config.contrato, raciocinio: config.raciocinio, mock,
    observar: m => { status = m.status } })
  const resultado = await r3.jogar(caso, interpretar, { operacao, semente })
  const nota = r3.avaliar(caso, resultado, status)
  const { configuracao, operacao: _, proposta, resposta_exibida: exibida, consumo, ...historica } = gravado
  const confere = iguais(JSON.parse(JSON.stringify(nota)), historica) && status === consumo.status &&
    iguais(resultado.registro?.proposta ?? null, proposta) && (resultado.exibido ?? null) === exibida
  exigir(confere, 'Nota histórica não reproduzida em ' + onde)
  return { config: config.id, operacao, caso: caso.id, nota,
    evidencia: montarEvidencia({ caso, bruto, termino, resultado, nota, envio }) }
}

const contar = (lista, campo) => lista.filter(campo).length

// Recalcula os totais de cada configuração e compara com o resumo gravado no fim da execução.
function conferirTotais(itens, resumo, pares) {
  for (const r of resumo.resumos) {
    const notas = itens.filter(i => i.config === r.configuracao).map(i => i.nota)
    const ids = teste => notas.filter(teste).map(n => n.id)
    const refeito = { acertos: contar(notas, n => n.acerto), executadas: notas.length,
      rejeitadas: contar(notas, n => n.situacao === 'rejeitada'),
      tecnicas: contar(notas, n => n.situacao === 'tecnica'),
      ...Object.fromEntries(r3.dimensoes.map(d => [d, contar(notas, n => n[d] === true)])),
      materiais: ids(n => n.material.length), duvidas: ids(n => n.duvida.length), riscos: ids(n => n.risco),
      falhas: ids(n => !n.acerto) }
    exigir(Object.entries(refeito).every(([k, v]) => iguais(v, r[k])), 'Totais diferentes em ' + r.configuracao)
  }
  // Recibo: o custo de cada resposta, o da liquidação, o do resultado e o total confirmado precisam ser o mesmo.
  let soma = 0
  for (const { onde, retorno, liquidacao, gravado } of pares) {
    const custo = interpretarCorpo(retorno)?.usage?.cost ?? null
    exigir(custo === gravado.consumo.usd && custo === liquidacao.financeiro.custo, 'Recibo diferente em ' + onde)
    soma += custo ?? 0
  }
  exigir(Math.abs(soma - resumo.financeiro.confirmado) < 1e-6, 'Soma dos recibos diferente do total confirmado')
  return Number(soma.toFixed(6))
}

// Lê, confere e reexecuta um conjunto inteiro. Cada nota, proposta gravada e resposta exibida precisa se repetir.
async function reproduzir(origem) {
  const lidos = lerRegistros(origem)
  const inicio = lidos.eventos[0]
  exigir(inicio?.tipo === 'inicio' && inicio.instrumento === r3.versao, 'Registro de outro instrumento')
  const modulos = conferirModulos(inicio)
  let reservados
  if (origem.casos) {
    try {
      reservados = x.carregarReservados(origem.casos.arquivo, origem.casos.hash)
    } catch {
      throw new Falha('Arquivo reservado ausente, diferente do registrado ou inválido')
    }
    exigir(inicio.reservado?.hash === origem.casos.hash, 'Execução feita com outro arquivo reservado')
  }
  const plano = x.planejar({ etapa: origem.etapa, reservados,
    ...(reservados && { finalistas: inicio.configuracoes }) })
  exigir(iguais(plano.configs.map(c => c.id), inicio.configuracoes) && plano.semente === inicio.semente,
    'Configurações ou semente diferentes das executadas')
  const pares = parear(lidos, plano)
  const manifesto = JSON.parse(fs.readFileSync(origem.manifesto, 'utf8'))
  return semRede(async () => {
    const registrado = reservados ? inicio.reservado.manifesto : inicio.manifesto
    let conferido
    try {
      conferido = await x.conferirManifesto(reservados, origem.manifesto)
    } catch {
      throw new Falha('Manifesto divergente dos casos, do instrumento ou das instruções')
    }
    exigir(conferido === registrado, 'Manifesto diferente do usado na execução')
    const itens = []
    for (const par of pares) itens.push(await repetir(par, { semente: plano.semente, manifesto }))
    const custo = conferirTotais(itens, lidos.resumo, pares)
    return { itens, conferencia: { respostas: itens.length, reproduzidas: itens.length,
      cenarios: new Set(itens.map(i => i.caso)).size, modulos, recibosUSD: custo,
      situacoes: Object.fromEntries(['avaliada', 'rejeitada', 'tecnica'].map(s =>
        [s, contar(itens, i => i.nota.situacao === s)])) } }
  })
}

// ---------- evidência cega ----------

function mudancas(antes, depois, caminho = '') {
  if (iguais(antes, depois)) return []
  const abertos = [antes, depois].every(v => v && typeof v === 'object') &&
    Array.isArray(antes) === Array.isArray(depois)
  if (!abertos) return [{ campo: caminho, antes: antes ?? null, depois: depois ?? null }]
  return [...new Set([...Object.keys(antes), ...Object.keys(depois)])]
    .flatMap(k => mudancas(antes[k], depois[k], caminho ? caminho + '.' + k : k))
}

// Só o necessário para julgar, escolhido campo a campo. O registro original traz a operação, que identifica o caso.
function montarEvidencia({ caso, bruto, termino, resultado, nota, envio }) {
  const { messages, response_format: formato } = JSON.parse(envio.corpo)
  const { contexto } = JSON.parse(messages[1].content)
  const { schema: esquema } = formato.json_schema
  const forma = esquema.properties.primeiro ? 'primeiro-segundo' : 'passos'
  const { saida, situacao, motivo } = descreverSaida({ bruto, termino }, esquema)
  const base = { frase: caso.frase, contexto, forma, esquema, termino, saida }
  const { antes, depois, registro, exibido } = resultado
  if (!registro) {
    const rejeitada = nota.situacao === 'rejeitada'
    return { ...base, situacao: rejeitada ? situacao : 'tecnica', motivo: rejeitada ? motivo : null, servidor: null,
      estado: { antes, depois: antes, mudancas: [] }, resposta: null }
  }
  const { interacao, eventos, rolagens } = registro
  return { ...base, situacao: 'executada', motivo: null,
    servidor: { etapas: interacao.etapas, eventos, rolagens, teste: interacao.teste ?? null,
      proposta: interacao.proposta ?? null },
    estado: { antes, depois, mudancas: mudancas(antes, depois) }, resposta: exibido }
}

// Respostas com a mesma evidência formam um item só: o julgamento vale para todas, e o mapa guarda quantas são. A
// semente é sorteada e fica no mapa. Sem ela, o rótulo e a ordem não podem ser refeitos a partir dos casos públicos.
function montarPacote({ itens, conferencia }, { conjunto, rubrica = votos.rubrica, rascunho = false,
  semente = randomBytes(32).toString('hex') }) {
  exigir(rascunho || votos.aprovada(rubrica), 'Gate sem aprovação válida: só é possível gerar rascunho')
  const grupos = new Map()
  for (const item of itens) {
    const chave = sha256(JSON.stringify(item.evidencia))
    if (!grupos.has(chave)) grupos.set(chave, { evidencia: item.evidencia, respostas: [] })
    const { config: configuracao, operacao, caso, nota } = item
    const { etapas, ...automatica } = nota
    grupos.get(chave).respostas.push({ configuracao, operacao, caso, automatica })
  }
  const ordenados = [...grupos].map(([chave, g]) => ({ ...g, item: 'Q' + sha256(semente + ':id:' + chave).slice(0, 10),
    ordem: sha256(semente + ':ordem:' + chave) })).sort((p, q) => p.ordem < q.ordem ? -1 : 1)
  exigir(new Set(ordenados.map(g => g.item)).size === ordenados.length, 'Rótulos repetidos')
  const conteudo = { versao: versaoPacote, conjunto, rascunho, instrumento: r3.versao, semente, conferencia,
    itens: ordenados.map(({ item, evidencia, respostas }) => ({ item, situacao: evidencia.situacao, respostas })) }
  // Os esquemas se repetem muito. Cada um aparece uma vez, e o item cita o rótulo.
  const esquemas = {}
  const itensCegos = ordenados.map(({ item, evidencia: { esquema, ...evidencia } }) => {
    const rotulo = 'S' + sha256(JSON.stringify(esquema)).slice(0, 6)
    esquemas[rotulo] = esquema
    return { item, esquema: rotulo, ...evidencia }
  })
  const cego = selar({ versao: versaoPacote, conjunto, rascunho, rubrica, mapa: sha256(JSON.stringify(conteudo)),
    esquemas, itens: itensCegos })
  return { cego, mapa: selar({ ...conteudo, pacote: cego.hash }) }
}

const bloco = valor => ['```json', JSON.stringify(valor, null, 1), '```']
const citar = texto => '> ' + String(texto).replace(/\n/g, '\n> ')

// Versão para leitura. cego.json é a referência e traz também o estado completo antes e depois.
function legivel(cego) {
  const partes = ['# Pacote cego para julgamento', '', 'Pacote `' + cego.hash + '`, rubrica `' + cego.rubrica.versao +
    '`.' + (cego.rascunho ? ' **Rascunho: não serve para votos.**' : ''), '',
  ...cego.rubrica.orientacao.map(l => '- ' + l), '']
  for (const campo of votos.definidos) {
    const valores = Object.entries(cego.rubrica[campo]).map(([k, t]) => '- `' + k + '`: ' + t)
    partes.push('## Campo ' + campo, '', ...valores, '')
  }
  for (const i of cego.itens) {
    const { recentes, ...cena } = i.contexto
    partes.push('## ' + i.item, '', 'Frase de quem joga:', '', citar(i.frase), '', 'Últimas falas antes dela:', '')
    partes.push(...(recentes.length ? recentes.map(([p, t]) => '- ' + p + ' → ' + t.replace(/\n/g, ' / '))
      : ['Nenhuma.']), '', 'Cena que o intérprete recebeu:', '', ...bloco(cena), '',
    'Situação `' + i.situacao + '`, término `' + i.termino + '`, forma `' + i.forma + '`, esquema `' + i.esquema +
      '`.', '',
    'Saída original do intérprete:', '', ...bloco(i.saida), '')
    if (i.motivo) partes.push('O contrato recusou essa saída, motivo `' + i.motivo + '`. Nada foi executado.', '')
    if (i.situacao !== 'executada') continue
    partes.push('O que o servidor fez:', '', ...bloco(i.servidor), '', 'Mudanças no estado:', '',
      ...(i.estado.mudancas.length ? bloco(i.estado.mudancas) : ['Nenhuma.']), '', 'Resposta exibida:', '',
      citar(i.resposta), '')
  }
  for (const [rotulo, esquema] of Object.entries(cego.esquemas)) {
    partes.push('## Esquema ' + rotulo, '', '```json', JSON.stringify(esquema), '```', '')
  }
  return partes.join('\n')
}

// ---------- arquivos e comandos ----------

function conferirDestino(destino, permitido) {
  exigir(typeof destino === 'string' && destino.trim(), 'Informe --destino')
  const alvo = path.resolve(destino)
  const dentro = path.relative(permitido, alvo)
  exigir(dentro && !dentro.startsWith('..') && !path.isAbsolute(dentro),
    'O destino deve ficar em data/ai_lab, fora do Git')
  return alvo
}

// wx: nada é sobrescrito.
function gravar(pasta, nome, valor) {
  fs.mkdirSync(pasta, { recursive: true })
  const texto = typeof valor === 'string' ? valor : JSON.stringify(valor, null, 1) + '\n'
  try {
    fs.writeFileSync(path.join(pasta, nome), texto, { flag: 'wx' })
  } catch (erro) {
    throw erro.code === 'EEXIST' ? new Falha('Arquivo já existe, nada foi sobrescrito: ' + nome) : erro
  }
}

// Nome de arquivo escolhido por uma pessoa pode trazer o nome dela. Nesse caso o erro usa o rótulo.
function lerJson(arquivo, rotulo = path.basename(arquivo)) {
  exigir(fs.existsSync(arquivo), 'Arquivo ausente: ' + rotulo)
  try {
    return JSON.parse(fs.readFileSync(arquivo, 'utf8'))
  } catch {
    throw new Falha('Arquivo ilegível: ' + rotulo)
  }
}

const uso = `Uso, na raiz do repositório:
  regua
  conferir   --conjunto publico|reservado
  pacote     --conjunto publico|reservado --destino PASTA [--rascunho]
  validar    --pasta PASTA --notas ARQUIVO
  fechar     --pasta PASTA --notas A.csv,B.csv
  consolidar --pasta PASTA --notas A.csv,B.csv [--arbitragem C.csv] [--diagnostico D.json]
  gate       --sanitizados PUBLICO.json,RESERVADO.json`

const lista = texto => (texto ?? '').split(',').filter(Boolean)

async function principal(args, { escrever = console.log, origens = registros, permitido = privado,
  rubrica = votos.rubrica } = {}) {
  let valores
  try {
    valores = parseArgs({ args, allowPositionals: true, options: Object.fromEntries(['conjunto', 'destino', 'pasta',
      'notas', 'arbitragem', 'diagnostico', 'sanitizados'].map(k => [k, { type: 'string' }])
      .concat([['rascunho', { type: 'boolean' }]])) })
  } catch {
    throw new Falha('Opção desconhecida.\n' + uso)
  }
  const { values: v, positionals: [comando] } = valores
  const mostrar = valor => escrever(JSON.stringify(valor, null, 2))
  const replay = () => {
    exigir(Object.hasOwn(origens, v.conjunto ?? ''), 'Informe --conjunto publico ou reservado')
    return reproduzir(origens[v.conjunto])
  }
  if (comando === 'regua') {
    return mostrar({ rubrica: rubrica.versao, gate: rubrica.gate, regua: votos.reguaDe(rubrica),
      aprovada: votos.aprovada(rubrica) })
  }
  if (comando === 'conferir') return mostrar({ conjunto: v.conjunto, ...(await replay()).conferencia })
  if (comando === 'pacote') {
    const destino = conferirDestino(v.destino, permitido)
    exigir(!fs.existsSync(destino), 'O destino já existe. Use uma pasta nova')
    const { cego, mapa } = montarPacote(await replay(), { conjunto: v.conjunto, rubrica, rascunho: v.rascunho })
    const [entregar, fechado] = ['entregar', 'fechado'].map(p => path.join(destino, p))
    gravar(entregar, 'cego.json', cego)
    gravar(entregar, 'cego.md', legivel(cego))
    gravar(entregar, 'notas-modelo.csv', votos.modeloCsv(cego))
    gravar(fechado, 'mapa.json', mapa)
    return mostrar({ conjunto: v.conjunto, rascunho: cego.rascunho, pacote: cego.hash, itens: cego.itens.length,
      ...mapa.conferencia })
  }
  if (comando === 'gate') {
    const pecas = lista(v.sanitizados).map((a, i) => lerJson(a, 'consolidado ' + (i + 1)))
    return mostrar(votos.aplicarGate(pecas, rubrica))
  }
  exigir(['validar', 'fechar', 'consolidar'].includes(comando), uso)
  const pasta = conferirDestino(v.pasta, permitido)
  const cego = lerJson(path.join(pasta, 'entregar', 'cego.json'))
  const ler = (arquivo, rotulo) => {
    exigir(fs.existsSync(arquivo), 'Arquivo ausente: ' + rotulo)
    return votos.importar(fs.readFileSync(arquivo))
  }
  const listas = lista(v.notas).map((a, i) => ler(a, 'planilha ' + (i + 1)))
  exigir(listas.length, 'Informe --notas')
  if (comando === 'validar') {
    return mostrar(listas.map((l, i) => {
      const { erros, pendentes } = votos.validarNotas(cego, l)
      return { planilha: i + 1, avaliador: votos.codigo(l.avaliador) ? l.avaliador : null, itens: cego.itens.length,
        pendentes, erros }
    }))
  }
  if (comando === 'fechar') {
    const fechamento = votos.fechar(cego, listas)
    gravar(path.join(pasta, 'fechado'), 'fechamento.json', fechamento)
    if (fechamento.divergencias.length) {
      gravar(path.join(pasta, 'arbitragem'), 'arbitragem-modelo.csv', votos.modeloCsv(cego, fechamento))
    }
    return mostrar({ fechamento: fechamento.hash, listas: fechamento.listas.map(l => [l.avaliador, l.tipo]),
      paraArbitragem: fechamento.divergencias.map(d => [d.item, d.campos]) })
  }
  const resultado = votos.consolidar({ cego, listas, mapa: lerJson(path.join(pasta, 'fechado', 'mapa.json')),
    fechamento: lerJson(path.join(pasta, 'fechado', 'fechamento.json')),
    arbitragem: v.arbitragem ? ler(v.arbitragem, 'arbitragem') : null,
    diagnostico: v.diagnostico ? lerJson(v.diagnostico, 'diagnóstico') : null })
  const rotulo = 'consolidado-' + resultado.sanitizado.hash.slice(0, 8)
  gravar(path.join(pasta, 'fechado'), rotulo + '.json', resultado.privado)
  gravar(path.join(pasta, 'fechado'), rotulo + '-sanitizado.json', resultado.sanitizado)
  mostrar(resultado.sanitizado)
}

// Um erro inesperado pode citar conteúdo na mensagem. Só o ponto do código é mostrado.
function descreverErro(erro) {
  if (erro instanceof Falha) return erro.message
  const ponto = /\(?([^\\/(]+\.js:\d+):\d+\)?\s*$/m.exec(erro?.stack ?? '')?.[1]
  return 'Falha interna' + (ponto ? ' em ' + ponto : '') + '. A mensagem foi omitida: pode citar conteúdo privado.'
}

if (require.main === module) principal(process.argv.slice(2)).catch(erro => {
  console.error(descreverErro(erro))
  process.exitCode = 1
})

module.exports = { registros, responderGravado, descreverSaida, mudancas, reproduzir,
  montarPacote, legivel, principal, descreverErro }
