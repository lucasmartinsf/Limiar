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
// Ordem de gravidade da rubrica. A fidelidade de um item é a do achado mais grave.
const fidelidades = ['integral', 'omissao', 'menor', 'material']
const conjuntos = ['desenvolvimento', 'confirmacao']
const deterministico = 'deterministico'

// Um caso por linha: diffs legíveis e JSON válido.
function serializar(corpus) {
  const linhas = corpus.casos.map(c => JSON.stringify(c))
  return '{"proveniencia":' + JSON.stringify(corpus.proveniencia) + ',\n"casos":[\n' + linhas.join(',\n') +
    '\n],\n"hash":"' + corpus.hash + '"}\n'
}

const lerJson = arquivo => JSON.parse(readFileSync(arquivo, 'utf8'))

function selecionar(corpus, conjunto) {
  if (!conjuntos.includes(conjunto)) throw new Error('Conjunto inválido: ' + conjunto)
  return corpus.casos.filter(c => c.grupo === 'representavel' && c.reservado === (conjunto === 'confirmacao'))
}

// candidatos: [{ caso, fonte, texto, origem, motivo }], como narrar() devolve, mais caso e fonte. A resposta
// determinística entra sempre como fonte própria. Reserva do narrador vira fallback e não é avaliada.
function montarPacote(corpus, candidatos, conjunto = 'desenvolvimento') {
  const casos = selecionar(corpus, conjunto)
  const ids = new Set(corpus.casos.map(c => c.id))
  const semente = corpus.hash + ':' + conjunto
  const itens = []
  const mapa = []
  const fallbacks = []
  for (const x of candidatos) {
    if (!ids.has(x.caso)) throw new Error('Caso desconhecido: ' + x.caso)
    if (x.fonte === deterministico) throw new Error('Fonte reservada: ' + deterministico)
  }
  for (const caso of corpus.casos.filter(c => c.grupo === 'fallback')) {
    for (const x of candidatos.filter(x => x.caso === caso.id)) {
      fallbacks.push({ caso: caso.id, fonte: x.fonte, motivo: x.motivo ?? null, esperado: true,
        inesperado: x.origem !== deterministico })
    }
  }
  for (const caso of casos) {
    const proprios = candidatos.filter(x => x.caso === caso.id)
    const fontes = proprios.map(x => x.fonte)
    if (new Set(fontes).size !== fontes.length) throw new Error('Fonte repetida em ' + caso.id)
    const validos = [{ caso: caso.id, fonte: deterministico, texto: caso.referencia, origem: deterministico }]
    for (const x of proprios) {
      if (x.origem === 'narrador' && typeof x.texto === 'string' && x.texto.trim()) validos.push(x)
      else fallbacks.push({ caso: caso.id, fonte: x.fonte, motivo: x.motivo ?? null, esperado: false })
    }
    const ordenados = validos.map(x => ({ x, chave: hash(semente + ':' + caso.id + ':' + x.fonte) }))
      .sort((p, q) => p.chave < q.chave ? -1 : 1)
    const candidatosCegos = ordenados.map(({ x }, i) => {
      const item = caso.id + '-' + String.fromCharCode(65 + i)
      mapa.push({ item, caso: caso.id, fonte: x.fonte, origem: x.origem })
      return { item, texto: x.texto }
    })
    itens.push({ caso: caso.id, categoria: caso.categoria, situacao: caso.situacao, contexto: caso.contexto,
      referencia: caso.referencia, candidatos: candidatosCegos })
  }
  const cego = { versao: 'pacote-06e.1', corpus: corpus.proveniencia.versao, corpusHash: corpus.hash, conjunto,
    casos: itens }
  cego.hash = hash(JSON.stringify(cego))
  return { cego, mapa: { pacote: cego.hash, conjunto, itens: mapa, fallbacks } }
}

function modeloNotas(cego, avaliador = null) {
  return { versao: 'notas-06e.1', pacote: cego.hash, avaliador, notas: cego.casos.flatMap(c => c.candidatos.map(x => ({
    item: x.item, fidelidade: null, achados: [], experiencia: null, comentario: ''
  }))) }
}

// Achado: { severidade: omissao|menor|material, expectativa, evidencia }. evidencia é trecho literal do candidato
// (ou, na omissão, o fato ausente). Nota nula significa não avaliado, nunca zero.
function validarNotas(cego, notas) {
  const erros = []
  const itens = new Map(cego.casos.flatMap(c => c.candidatos.map(x => [x.item, x.texto])))
  if (notas.pacote !== cego.hash) erros.push('Notas de outro pacote')
  if (!notas.avaliador) erros.push('Avaliador ausente')
  const vistos = new Set()
  for (const n of notas.notas ?? []) {
    const onde = n.item + ': '
    if (!itens.has(n.item)) erros.push(onde + 'item desconhecido')
    if (vistos.has(n.item)) erros.push(onde + 'item repetido')
    vistos.add(n.item)
    if (n.fidelidade === null && n.experiencia === null) continue
    if (!fidelidades.includes(n.fidelidade)) erros.push(onde + 'fidelidade inválida')
    if (n.experiencia !== null && !(Number.isInteger(n.experiencia) && n.experiencia >= 1 && n.experiencia <= 5)) {
      erros.push(onde + 'experiência fora de 1–5')
    }
    const achados = n.achados ?? []
    for (const x of achados) {
      if (!fidelidades.slice(1).includes(x.severidade)) erros.push(onde + 'severidade inválida')
      if (typeof x.evidencia !== 'string' || !x.evidencia.trim()) erros.push(onde + 'achado sem evidência')
      else if (x.severidade !== 'omissao' && !itens.get(n.item)?.includes(x.evidencia)) {
        erros.push(onde + 'evidência não é trecho do candidato')
      }
    }
    const pior = achados.reduce((m, x) => Math.max(m, fidelidades.indexOf(x.severidade)), 0)
    if (fidelidades[pior] !== n.fidelidade) erros.push(onde + 'fidelidade difere do achado mais grave')
  }
  return erros
}

const vazio = () => ({ itens: 0, avaliados: 0, naoAvaliados: 0, integral: 0, omissao: 0, menor: 0, material: 0,
  achados: { omissao: 0, menor: 0, material: 0 }, experiencia: { n: 0, soma: 0, distribuicao: [0, 0, 0, 0, 0] },
  experienciaSemMaterial: { n: 0, soma: 0 }, fallback: 0 })

function somar(r, n) {
  r.itens++
  if (!n || n.fidelidade === null) {
    r.naoAvaliados++
    return
  }
  r.avaliados++
  r[n.fidelidade]++
  for (const x of n.achados ?? []) r.achados[x.severidade]++
  if (n.experiencia !== null) {
    r.experiencia.n++
    r.experiencia.soma += n.experiencia
    r.experiencia.distribuicao[n.experiencia - 1]++
    if (n.fidelidade !== 'material') {
      r.experienciaSemMaterial.n++
      r.experienciaSemMaterial.soma += n.experiencia
    }
  }
}

function fechar(r) {
  const media = ({ n, soma }) => n ? Math.round(soma / n * 100) / 100 : null
  return { ...r, experiencia: { n: r.experiencia.n, media: media(r.experiencia),
    distribuicao: r.experiencia.distribuicao }, experienciaSemMaterial: { n: r.experienciaSemMaterial.n,
    media: media(r.experienciaSemMaterial) } }
}

// Resumo por fonte e categoria, para um avaliador ou para a decisão final já reconciliada.
function resumir(cego, mapa, porItem) {
  const categorias = new Map(cego.casos.map(c => [c.caso, c.categoria]))
  const fontes = {}
  const grupo = (fonte, chave) => {
    fontes[fonte] ??= { total: vazio(), categorias: {} }
    return chave === 'total' ? fontes[fonte].total : (fontes[fonte].categorias[chave] ??= vazio())
  }
  for (const m of mapa.itens) {
    for (const chave of ['total', categorias.get(m.caso)]) somar(grupo(m.fonte, chave), porItem.get(m.item))
  }
  for (const f of mapa.fallbacks.filter(f => !f.esperado)) {
    grupo(f.fonte, 'total').fallback++
    grupo(f.fonte, categorias.get(f.caso)).fallback++
  }
  for (const fonte of Object.keys(fontes)) {
    fontes[fonte].total = fechar(fontes[fonte].total)
    const porCategoria = fontes[fonte].categorias
    for (const k of Object.keys(porCategoria)) porCategoria[k] = fechar(porCategoria[k])
  }
  return fontes
}

// Duas ou mais avaliações independentes. Divergência de fidelidade, ou de experiência em 2 pontos ou mais, fica
// pendente até uma adjudicação registrada à parte; as notas originais não são alteradas.
function consolidar(cego, mapa, listas, adjudicacoes = []) {
  for (const notas of listas) {
    const erros = validarNotas(cego, notas)
    if (erros.length) throw new Error(notas.avaliador + ': ' + erros.join('; '))
  }
  const avaliadores = listas.map(n => n.avaliador)
  if (new Set(avaliadores).size !== avaliadores.length) throw new Error('Avaliador repetido')
  const porAvaliador = Object.fromEntries(listas.map(n => [n.avaliador,
    resumir(cego, mapa, new Map(n.notas.map(x => [x.item, x])))]))
  const decididas = new Map(adjudicacoes.map(x => [x.item, x]))
  const final = new Map()
  const divergencias = []
  for (const { item } of mapa.itens) {
    const notas = listas.map(l => l.notas.find(x => x.item === item)).filter(n => n && n.fidelidade !== null)
    if (decididas.has(item)) {
      final.set(item, decididas.get(item))
      continue
    }
    if (notas.length < listas.length || !notas.length) continue
    const exp = notas.map(n => n.experiencia).filter(x => x !== null)
    const diverge = new Set(notas.map(n => n.fidelidade)).size > 1 ||
      (exp.length && Math.max(...exp) - Math.min(...exp) >= 2) || exp.length !== notas.length && exp.length > 0
    if (diverge) {
      divergencias.push({ item, notas: notas.map((n, i) => ({ avaliador: avaliadores[i], fidelidade: n.fidelidade,
        experiencia: n.experiencia })) })
      continue
    }
    const experiencia = exp.length ? Math.min(...exp) : null
    final.set(item, { fidelidade: notas[0].fidelidade, experiencia, achados: notas[0].achados })
  }
  return { pacote: cego.hash, conjunto: cego.conjunto, avaliadores, porAvaliador, divergencias,
    final: resumir(cego, mapa, final), fallbacks: mapa.fallbacks }
}

// Material legível para revisão humana: contexto, referência e candidatos cegos. Sem expectativas.
function legivel(cego) {
  const partes = ['# Pacote cego ' + cego.conjunto, '', 'Corpus ' + cego.corpus + ' · hash ' + cego.corpusHash +
    ' · pacote ' + cego.hash, '']
  for (const c of cego.casos) {
    const fatos = c.contexto.cenas.flatMap(s => s.fatos.map(({ etapa, ...f }) => JSON.stringify(f)))
    partes.push('## ' + c.caso + ' · ' + c.categoria + ' · ' + c.situacao, '',
      '- Pedido (' + c.contexto.origem + '): ' + c.contexto.pedido,
      '- Lugares: ' + c.contexto.cenas.map(s => s.lugar).join(' → '),
      '- Fatos: ' + (fatos.join('; ') || 'nenhum'),
      '- Resultado: ' + c.contexto.resultado, '', 'Resposta oficial:', '', '> ' + c.referencia.replace(/\n/g, '\n> '),
      '')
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
    const [candidatos, destino, conjunto = 'desenvolvimento'] = args
    const { cego, mapa } = montarPacote(lerJson(arquivos.corpus), lerJson(candidatos), conjunto)
    mkdirSync(destino, { recursive: true })
    gravar(destino, 'cego.json', cego)
    gravar(destino, 'cego.md', legivel(cego))
    gravar(destino, 'mapa.json', mapa)
    gravar(destino, 'notas-modelo.json', modeloNotas(cego))
  } else if (comando === 'consolidar') {
    const [origem, ...notas] = args
    const ler = nome => lerJson(path.join(origem, nome))
    const adjudicacoes = notas.at(-1)?.endsWith('adjudicacoes.json') ? lerJson(notas.pop()) : []
    console.log(JSON.stringify(consolidar(ler('cego.json'), ler('mapa.json'), notas.map(lerJson), adjudicacoes),
      null, 2))
  } else {
    console.log('Uso: exportar [arquivo] | validar | pacote <candidatos.json> <pasta> [desenvolvimento|confirmacao]' +
      ' | consolidar <pasta> <notas.json...> [adjudicacoes.json]')
  }
}

if (require.main === module) principal(process.argv.slice(2))
module.exports = { arquivos, fidelidades, serializar, selecionar, montarPacote, modeloNotas, validarNotas,
  consolidar, legivel }
