'use strict'

// NÚCLEO.06.E. Instrumento mínimo de avaliação narrativa humana. Monta o pacote cego, o mapa separado e o modelo
// de notas, valida notas e consolida resultados. Não chama modelos, não julga texto e não usa regex de fidelidade.
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const path = require('node:path')
const { gerarCorpus, hash } = require('./narrativa-corpus')

const pasta = path.join(__dirname, '..', 'dados', 'avaliacao', 'narrativa')
const arquivos = {
  corpus: path.join(pasta, 'corpus.json'), expectativas: path.join(pasta, 'expectativas.json'),
  exemplos: path.join(pasta, 'exemplos.json')
}
// Rótulo do item: o achado mais grave nesta ordem. Os achados também são contados por severidade, à parte.
const fidelidades = ['integral', 'omissao', 'menor', 'material']
const conjuntos = ['desenvolvimento', 'confirmacao']
const deterministico = 'deterministico'
const versaoPacote = 'pacote-06e.3'

// Um caso por linha: diffs legíveis e JSON válido.
function serializar(corpus) {
  const linhas = corpus.casos.map(c => JSON.stringify(c))
  return '{"proveniencia":' + JSON.stringify(corpus.proveniencia) + ',\n"casos":[\n' + linhas.join(',\n') +
    '\n],\n"hash":"' + corpus.hash + '"}\n'
}

const lerJson = arquivo => JSON.parse(readFileSync(arquivo, 'utf8'))
const selado = objeto => ({ ...objeto, hash: hash(JSON.stringify(objeto)) })
const conferirSelo = ({ hash: h, ...resto }) => typeof h === 'string' && hash(JSON.stringify(resto)) === h
const preenchido = x => typeof x === 'string' && x.trim().length > 0

function selecionar(corpus, conjunto) {
  if (!conjuntos.includes(conjunto)) throw new Error('Conjunto inválido: ' + conjunto)
  return corpus.casos.filter(c => c.grupo === 'representavel' && c.reservado === (conjunto === 'confirmacao'))
}

// Fallback técnico previsto (X01–X03): origem determinística, motivo e texto iguais ao corpus, zero chamadas.
function conferirTecnico(caso, x) {
  const problemas = []
  if (x.origem !== deterministico) problemas.push('origem')
  if ((x.motivo ?? null) !== caso.motivo) problemas.push('motivo')
  if ((x.texto ?? null) !== caso.referencia) problemas.push('texto')
  if (x.chamadas !== undefined && x.chamadas !== 0) problemas.push('chamadas')
  return problemas
}

// candidatos: [{ caso, fonte, texto, origem, motivo, chamadas }], a saída de narrar() mais caso e fonte.
// fontes: fontes planejadas, declaradas antes. A resposta determinística entra sempre como fonte própria.
// Candidato de caso fora do conjunto é ignorado; os reservados nunca entram no desenvolvimento.
function montarPacote(corpus, candidatos, { conjunto = 'desenvolvimento', fontes,
  expectativas = lerJson(arquivos.expectativas) } = {}) {
  if (!Array.isArray(fontes) || !fontes.length || !fontes.every(preenchido)) {
    throw new Error('Declare as fontes planejadas')
  }
  if (new Set(fontes).size !== fontes.length || fontes.includes(deterministico)) throw new Error('Fontes inválidas')
  const porId = new Map(corpus.casos.map(c => [c.id, c]))
  const chaves = new Set()
  for (const x of candidatos) {
    if (!porId.has(x.caso)) throw new Error('Caso desconhecido: ' + x.caso)
    if (!fontes.includes(x.fonte)) throw new Error('Fonte não planejada: ' + x.fonte)
    const chave = x.caso + ':' + x.fonte
    if (chaves.has(chave)) throw new Error('Candidato repetido: ' + chave)
    chaves.add(chave)
  }
  const achar = (caso, fonte) => candidatos.find(x => x.caso === caso && x.fonte === fonte)
  const semente = corpus.hash + ':' + conjunto
  const casos = []
  const situacoes = []
  for (const caso of selecionar(corpus, conjunto)) {
    const validos = [{ fonte: deterministico, texto: caso.referencia }]
    for (const fonte of fontes) {
      const x = achar(caso.id, fonte)
      if (!x) situacoes.push({ caso: caso.id, fonte, situacao: 'ausente' })
      else if (x.origem === 'narrador' && preenchido(x.texto)) validos.push(x)
      else if (x.origem === deterministico) {
        situacoes.push({ caso: caso.id, fonte, situacao: 'fallback', motivo: x.motivo ?? null,
          regular: x.texto === caso.referencia && preenchido(x.motivo) })
      } else situacoes.push({ caso: caso.id, fonte, situacao: 'invalido' })
    }
    const ordenados = validos.map(x => ({ x, chave: hash(semente + ':' + caso.id + ':' + x.fonte) }))
      .sort((p, q) => p.chave < q.chave ? -1 : 1)
    const candidatosCegos = ordenados.map(({ x }, i) => {
      const item = caso.id + '-' + String.fromCharCode(65 + i)
      situacoes.push({ caso: caso.id, fonte: x.fonte, situacao: 'item', item, textoHash: hash(x.texto) })
      return { item, texto: x.texto }
    })
    casos.push({ caso: caso.id, categoria: caso.categoria, situacao: caso.situacao, contexto: caso.contexto,
      referencia: caso.referencia, candidatos: candidatosCegos })
  }
  const tecnicos = []
  for (const caso of corpus.casos.filter(c => c.grupo === 'fallback')) {
    for (const fonte of fontes) {
      const x = achar(caso.id, fonte)
      const problemas = x ? conferirTecnico(caso, x) : []
      tecnicos.push({ caso: caso.id, fonte, situacao: !x ? 'ausente' : problemas.length ? 'incorreto' : 'correto',
        esperado: caso.motivo, motivo: x ? x.motivo ?? null : null, problemas })
    }
  }
  // Compromisso do mapa: hash do seu conteúdo sem o vínculo final. Entra no pacote cego sem revelar fontes; assim
  // lotes com o mesmo conteúdo visível e fontes ou situações diferentes geram pacotes distintos.
  const conteudo = { versao: versaoPacote, conjunto, fontes: [deterministico, ...fontes], situacoes, tecnicos }
  const cego = selado({ versao: versaoPacote, corpus: corpus.proveniencia.versao, corpusHash: corpus.hash,
    expectativas: { versao: expectativas.versao, hash: hash(JSON.stringify(expectativas)) }, conjunto,
    mapa: compromisso(conteudo), casos })
  return { cego, mapa: selado({ ...conteudo, pacote: cego.hash }) }
}

function compromisso({ versao, conjunto, fontes, situacoes, tecnicos }) {
  return hash(JSON.stringify({ versao, conjunto, fontes, situacoes, tecnicos }))
}

const itensDoMapa = mapa => mapa.situacoes.filter(s => s.situacao === 'item')

// Integridade mínima: selos, vínculo mapa-pacote, itens únicos e associados ao caso e ao texto certos.
function validarPacote(cego, mapa) {
  const erros = []
  if (!conferirSelo(cego)) erros.push('Pacote alterado')
  if (!conferirSelo(mapa)) erros.push('Mapa alterado')
  if (mapa.pacote !== cego.hash || mapa.conjunto !== cego.conjunto || cego.mapa !== compromisso(mapa)) {
    erros.push('Mapa de outro pacote')
  }
  const textos = new Map(cego.casos.flatMap(c => c.candidatos.map(x => [x.item, { caso: c.caso, texto: x.texto }])))
  const vistos = new Set()
  const pares = new Set()
  for (const s of mapa.situacoes ?? []) {
    const par = s.caso + ':' + s.fonte
    if (pares.has(par)) erros.push('Associação repetida: ' + par)
    pares.add(par)
    if (s.situacao !== 'item') continue
    const alvo = textos.get(s.item)
    if (!alvo || alvo.caso !== s.caso) erros.push('Item sem vínculo: ' + s.item)
    else if (hash(alvo.texto) !== s.textoHash) erros.push('Texto não confere: ' + s.item)
    if (vistos.has(s.item)) erros.push('Item repetido: ' + s.item)
    vistos.add(s.item)
  }
  for (const item of textos.keys()) if (!vistos.has(item)) erros.push('Item fora do mapa: ' + item)
  for (const c of cego.casos) {
    for (const fonte of mapa.fontes ?? []) if (!pares.has(c.caso + ':' + fonte)) erros.push('Sem situação: ' + c.caso)
  }
  if (!(mapa.fontes ?? []).includes(deterministico)) erros.push('Fonte determinística ausente')
  return erros
}

// Uma nota ou decisão segue a mesma rubrica. Achado: { severidade, expectativa, evidencia }. A evidência é trecho
// literal do candidato (ou, na omissão, o fato ausente). Nota nula é pendente, nunca zero.
function validarNota(n, texto) {
  const erros = []
  if (!fidelidades.includes(n.fidelidade)) erros.push('fidelidade inválida')
  if (n.experiencia !== null && !(Number.isInteger(n.experiencia) && n.experiencia >= 1 && n.experiencia <= 5)) {
    erros.push('experiência fora de 1–5')
  }
  const achados = Array.isArray(n.achados) ? n.achados : []
  if (!Array.isArray(n.achados)) erros.push('achados ausentes')
  for (const x of achados) {
    if (!fidelidades.slice(1).includes(x.severidade)) erros.push('severidade inválida')
    if (!preenchido(x.evidencia)) erros.push('achado sem evidência')
    else if (x.severidade !== 'omissao' && !texto?.includes(x.evidencia)) {
      erros.push('evidência não é trecho do candidato')
    }
  }
  const pior = achados.reduce((m, x) => Math.max(m, fidelidades.indexOf(x.severidade)), 0)
  if (fidelidades[pior] !== n.fidelidade) erros.push('fidelidade difere do achado mais grave')
  return erros
}

const textosDe = cego => new Map(cego.casos.flatMap(c => c.candidatos.map(x => [x.item, x.texto])))

function validarNotas(cego, notas) {
  const erros = []
  const itens = textosDe(cego)
  if (notas.pacote !== cego.hash) erros.push('Notas de outro pacote')
  if (!preenchido(notas.avaliador)) erros.push('Avaliador ausente')
  const vistos = new Set()
  for (const n of notas.notas ?? []) {
    const onde = n.item + ': '
    if (!itens.has(n.item)) erros.push(onde + 'item desconhecido')
    if (vistos.has(n.item)) erros.push(onde + 'item repetido')
    vistos.add(n.item)
    if (n.fidelidade === null && n.experiencia === null) continue
    for (const e of validarNota(n, itens.get(n.item))) erros.push(onde + e)
  }
  return erros
}

function modeloNotas(cego, avaliador = null) {
  return { versao: 'notas-06e.2', pacote: cego.hash, avaliador, notas: cego.casos.flatMap(c => c.candidatos.map(x => ({
    item: x.item, fidelidade: null, achados: [], experiencia: null, comentario: ''
  }))) }
}

const vazio = () => ({ planejados: 0, recebidos: 0, avaliados: 0, pendentes: 0, fallback: 0, fallbackIrregular: 0,
  invalidos: 0, ausentes: 0, integral: 0, omissao: 0, menor: 0, material: 0,
  achados: { omissao: 0, menor: 0, material: 0 }, experiencia: { n: 0, soma: 0, distribuicao: [0, 0, 0, 0, 0] },
  experienciaSemMaterial: { n: 0, soma: 0 } })

function somar(r, s, n) {
  r.planejados++
  if (s.situacao === 'ausente') return r.ausentes++
  if (s.situacao === 'invalido') return r.invalidos++
  if (s.situacao === 'fallback') {
    r.fallback++
    if (!s.regular) r.fallbackIrregular++
    return
  }
  r.recebidos++
  if (!n || n.fidelidade === null) return r.pendentes++
  r.avaliados++
  r[n.fidelidade]++
  for (const x of n.achados) r.achados[x.severidade]++
  if (n.experiencia === null) return
  r.experiencia.n++
  r.experiencia.soma += n.experiencia
  r.experiencia.distribuicao[n.experiencia - 1]++
  if (n.fidelidade !== 'material') {
    r.experienciaSemMaterial.n++
    r.experienciaSemMaterial.soma += n.experiencia
  }
}

function fechar(r) {
  const media = ({ n, soma }) => n ? Math.round(soma / n * 100) / 100 : null
  // Reconciliação: planejados = recebidos + fallback + inválidos + ausentes; recebidos = avaliados + pendentes.
  const fecha = r.planejados === r.recebidos + r.fallback + r.invalidos + r.ausentes &&
    r.recebidos === r.avaliados + r.pendentes
  if (!fecha) throw new Error('Totais não reconciliam')
  return { ...r, completo: r.ausentes === 0 && r.invalidos === 0 && r.pendentes === 0,
    experiencia: { n: r.experiencia.n, media: media(r.experiencia), distribuicao: r.experiencia.distribuicao },
    experienciaSemMaterial: { n: r.experienciaSemMaterial.n, media: media(r.experienciaSemMaterial) } }
}

// Resumo por fonte planejada e categoria. O denominador é sempre o conjunto inteiro (22 ou 5 casos por fonte).
function resumir(cego, mapa, porItem) {
  const categorias = new Map(cego.casos.map(c => [c.caso, c.categoria]))
  const fontes = Object.fromEntries(mapa.fontes.map(f => [f, { total: vazio(), categorias: {} }]))
  for (const s of mapa.situacoes) {
    const f = fontes[s.fonte]
    const n = s.item && porItem.get(s.item)
    somar(f.total, s, n)
    somar(f.categorias[categorias.get(s.caso)] ??= vazio(), s, n)
  }
  for (const f of Object.values(fontes)) {
    f.total = fechar(f.total)
    for (const k of Object.keys(f.categorias)) f.categorias[k] = fechar(f.categorias[k])
  }
  return fontes
}

function resumirTecnicos(mapa) {
  const fontes = {}
  for (const t of mapa.tecnicos) {
    const r = fontes[t.fonte] ??= { previstos: 0, executados: 0, faltantes: 0, corretos: 0, incorretos: [] }
    r.previstos++
    if (t.situacao === 'ausente') r.faltantes++
    else r.executados++
    if (t.situacao === 'correto') r.corretos++
    if (t.situacao === 'incorreto') r.incorretos.push({ caso: t.caso, problemas: t.problemas })
  }
  return fontes
}

function divergenciasDe(itens, listas) {
  const divergencias = []
  const consenso = new Map()
  for (const { item } of itens) {
    const notas = listas.map(l => l.notas.find(x => x.item === item))
    if (!notas.length || notas.some(n => !n || n.fidelidade === null)) continue
    const exp = notas.map(n => n.experiencia)
    const definidas = exp.filter(x => x !== null)
    const diverge = new Set(notas.map(n => n.fidelidade)).size > 1 ||
      (definidas.length && definidas.length !== exp.length) ||
      (definidas.length && Math.max(...definidas) - Math.min(...definidas) >= 2)
    if (diverge) {
      divergencias.push({ item, notas: notas.map((n, i) => ({ avaliador: listas[i].avaliador,
        fidelidade: n.fidelidade, experiencia: n.experiencia })) })
    } else {
      // Consenso. Diferença de 1 ponto usa a nota menor (regra conservadora provisória).
      consenso.set(item, { fidelidade: notas[0].fidelidade, achados: notas[0].achados,
        experiencia: definidas.length ? Math.min(...definidas) : null })
    }
  }
  return { divergencias, consenso }
}

// adjudicacao: { pacote, decisoes: [{ item, fidelidade, experiencia, achados, decisor, justificativa }] }.
// Só decide divergências efetivas deste pacote; as notas originais não mudam.
function validarAdjudicacao(cego, adjudicacao, divergentes) {
  const erros = []
  if (adjudicacao.pacote !== cego.hash) erros.push('Adjudicação de outro pacote')
  const textos = textosDe(cego)
  const vistos = new Set()
  for (const d of adjudicacao.decisoes ?? []) {
    const onde = d.item + ': '
    if (vistos.has(d.item)) erros.push(onde + 'decisão repetida')
    vistos.add(d.item)
    if (!textos.has(d.item)) erros.push(onde + 'item desconhecido')
    else if (!divergentes.has(d.item)) erros.push(onde + 'sem divergência a decidir')
    if (!preenchido(d.decisor) || !preenchido(d.justificativa)) erros.push(onde + 'decisor e justificativa exigidos')
    for (const e of validarNota(d, textos.get(d.item))) erros.push(onde + e)
  }
  if (!Array.isArray(adjudicacao.decisoes)) erros.push('Decisões ausentes')
  return erros
}

function consolidar(cego, mapa, listas, adjudicacao = null) {
  const falhas = validarPacote(cego, mapa)
  if (falhas.length) throw new Error(falhas.join('; '))
  for (const notas of listas) {
    const erros = validarNotas(cego, notas)
    if (erros.length) throw new Error(notas.avaliador + ': ' + erros.join('; '))
  }
  const avaliadores = listas.map(n => n.avaliador)
  if (new Set(avaliadores).size !== avaliadores.length) throw new Error('Avaliador repetido')
  const itens = itensDoMapa(mapa)
  const porAvaliador = Object.fromEntries(listas.map(n => [n.avaliador,
    resumir(cego, mapa, new Map(n.notas.map(x => [x.item, x])))]))
  const { divergencias, consenso } = divergenciasDe(itens, listas)
  const final = new Map(consenso)
  if (adjudicacao) {
    const erros = validarAdjudicacao(cego, adjudicacao, new Set(divergencias.map(d => d.item)))
    if (erros.length) throw new Error('Adjudicação: ' + erros.join('; '))
    for (const d of adjudicacao.decisoes) final.set(d.item, d)
  }
  const decididos = new Set(adjudicacao?.decisoes.map(d => d.item))
  return { pacote: cego.hash, conjunto: cego.conjunto, expectativas: cego.expectativas, avaliadores, porAvaliador,
    divergencias: divergencias.map(d => ({ ...d, decidida: decididos.has(d.item) })),
    final: resumir(cego, mapa, final), tecnicos: resumirTecnicos(mapa) }
}

// Material legível: resumo e o contexto público completo de cada caso (o mesmo JSON que o narrador recebe), a
// resposta oficial e os candidatos cegos. Sem expectativas e sem fontes. cego.json continua sendo a referência.
function legivel(cego) {
  const partes = ['# Pacote cego ' + cego.conjunto, '', 'Corpus ' + cego.corpus + ' · hash ' + cego.corpusHash +
    ' · expectativas ' + cego.expectativas.versao + ' · pacote ' + cego.hash, '']
  for (const c of cego.casos) {
    const k = c.contexto
    const fatos = k.cenas.flatMap(s => s.fatos.map(({ etapa, ...f }) => JSON.stringify(f)))
    const historico = k.historico.map(h => h.pedido + ' → ' + h.texto.replace(/\n/g, ' / ')).join(' | ')
    const cenas = k.cenas.map(s => s.lugar + ' (presentes: ' +
      (s.inicio.presentes.map(p => p.nome).join(', ') || 'ninguém') + ')').join(' → ')
    partes.push('## ' + c.caso + ' · ' + c.categoria + ' · ' + c.situacao, '',
      '- Pedido (' + k.origem + '): ' + k.pedido, '- Histórico: ' + (historico || 'nenhum'), '- Cenas: ' + cenas,
      '- Fatos: ' + (fatos.join('; ') || 'nenhum'),
      '- Fim: pendente ' + (k.fim.pendente ?? 'nenhum') + ', proposta ' + JSON.stringify(k.fim.proposta) +
        ', resultado ' + k.resultado, '',
      'Contexto público completo:', '', '```json', JSON.stringify(k, null, 1), '```', '',
      'Resposta oficial:', '', '> ' + c.referencia.replace(/\n/g, '\n> '), '')
    for (const x of c.candidatos) partes.push('### ' + x.item, '', x.texto, '')
  }
  return partes.join('\n')
}

function gravar(destino, nome, dados) {
  writeFileSync(path.join(destino, nome), typeof dados === 'string' ? dados : JSON.stringify(dados, null, 2) + '\n')
}

function principal([comando, ...args]) {
  if (comando === 'exportar') {
    writeFileSync(args[0] ?? arquivos.corpus, serializar(gerarCorpus()))
  } else if (comando === 'validar') {
    const atual = readFileSync(arquivos.corpus, 'utf8').replace(/\r\n/g, '\n')
    if (atual !== serializar(gerarCorpus())) throw new Error('corpus.json difere da geração atual')
    console.log('Corpus reproduzido: ' + lerJson(arquivos.corpus).hash)
  } else if (comando === 'pacote') {
    const [candidatos, destino, fontes, conjunto = 'desenvolvimento'] = args
    const { cego, mapa } = montarPacote(lerJson(arquivos.corpus), lerJson(candidatos),
      { conjunto, fontes: (fontes ?? '').split(',').filter(Boolean) })
    mkdirSync(destino, { recursive: true })
    gravar(destino, 'cego.json', cego)
    gravar(destino, 'cego.md', legivel(cego))
    gravar(destino, 'mapa.json', mapa)
    gravar(destino, 'notas-modelo.json', modeloNotas(cego))
  } else if (comando === 'consolidar') {
    const [origem, ...notas] = args
    const ler = nome => lerJson(path.join(origem, nome))
    const adjudicacao = notas.at(-1)?.endsWith('adjudicacoes.json') ? lerJson(notas.pop()) : null
    console.log(JSON.stringify(consolidar(ler('cego.json'), ler('mapa.json'), notas.map(lerJson), adjudicacao),
      null, 2))
  } else {
    console.log('Uso: exportar [arquivo] | validar | pacote <candidatos.json> <pasta> <fonte1,fonte2>' +
      ' [desenvolvimento|confirmacao] | consolidar <pasta> <notas.json...> [adjudicacoes.json]')
  }
}

if (require.main === module) principal(process.argv.slice(2))
module.exports = { arquivos, fidelidades, serializar, selecionar, montarPacote, validarPacote, modeloNotas,
  validarNotas, consolidar, legivel, itensDoMapa }
