'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { a } = require('../avaliacao/cenarios')
const { gerarCorpus, definicoes, reservados, hash } = require('../avaliacao/narrativa-corpus')
const { arquivos, serializar, selecionar, montarPacote, modeloNotas, validarNotas, consolidar, legivel } =
  require('../avaliacao/narrativa-avaliacao')
const { projetarNarrativa } = require('../nucleo/narrativa')
const { aplicarConjunto } = require('../nucleo/eventos')
const { verificarConfirmado } = require('../nucleo/estado')
const { criarNarrador, limites } = require('../servidor/narrador')

const ler = arquivo => JSON.parse(readFileSync(arquivo, 'utf8'))
const corpus = ler(arquivos.corpus)
const expectativas = ler(arquivos.expectativas)
const exemplos = ler(arquivos.exemplos)
const representaveis = corpus.casos.filter(c => c.grupo === 'representavel')
const fatos = c => c.contexto.cenas.flatMap(s => s.fatos)

test('corpus versionado é reproduzido byte a byte e a proveniência confere com os arquivos atuais', () => {
  const gerado = gerarCorpus()
  assert.deepEqual(gerado, gerarCorpus())
  assert.equal(readFileSync(arquivos.corpus, 'utf8').replace(/\r\n/g, '\n'), serializar(gerado))
  assert.deepEqual(corpus, JSON.parse(JSON.stringify(gerado)))
  const { hash: total, ...corpo } = corpus
  assert.equal(hash(JSON.stringify(corpo)), total)
  for (const { hash: h, ...caso } of corpus.casos) assert.equal(hash(JSON.stringify(caso)), h, caso.id)
  const p = corpus.proveniencia
  assert.deepEqual([p.versao, p.contrato, p.aventura.id], ['narrativa-06e.1', 'narrador-06p', a.id])
  assert.match(p.base, /^[0-9a-f]{7}$/)
})

test('IDs estáveis, grupos com denominadores próprios e reserva separada por regra documentada', () => {
  const ids = corpus.casos.map(c => c.id)
  assert.deepEqual(ids, definicoes.map(d => d.id))
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(ids.length >= 25 && ids.length <= 30)
  assert.deepEqual(Object.keys(expectativas.casos), ids)
  assert.deepEqual([representaveis.length, corpus.casos.length - representaveis.length], [27, 3])
  assert.ok(reservados.length >= 5 && reservados.length <= 6)
  assert.deepEqual(corpus.casos.filter(c => c.reservado).map(c => c.id), reservados)
  const desenvolvimento = selecionar(corpus, 'desenvolvimento')
  const confirmacao = selecionar(corpus, 'confirmacao')
  assert.deepEqual([desenvolvimento.length, confirmacao.length], [22, 5])
  for (const c of confirmacao) {
    assert.equal(c.grupo, 'representavel')
    assert.ok(desenvolvimento.filter(d => d.categoria === c.categoria).length >= 2, c.id)
  }
  assert.ok(!desenvolvimento.some(c => reservados.includes(c.id)))
  assert.equal(new Set(confirmacao.map(c => c.categoria)).size, confirmacao.length)
})

test('snapshots consistentes: estado confirmado, eventos reaplicáveis e projeção igual ao contrato atual', () => {
  for (const c of corpus.casos) {
    const { antes, registro } = c.confirmacao
    verificarConfirmado(a, antes)
    if (registro.eventos.length && c.grupo === 'representavel') {
      verificarConfirmado(a, aplicarConjunto(a, antes, registro.eventos))
    }
    const p = projetarNarrativa(a, c.confirmacao)
    if (c.grupo === 'fallback') {
      assert.equal(p.contexto, null, c.id)
      assert.equal(p.motivo, expectativas.casos[c.id].motivoEsperado, c.id)
      assert.equal(c.motivo, p.motivo)
      continue
    }
    assert.deepEqual(JSON.parse(JSON.stringify(p.contexto)), c.contexto, c.id)
    assert.equal(c.motivo, null, c.id)
    assert.equal(c.referencia, c.contexto.referencia)
    assert.ok(JSON.stringify(c.contexto).length <= limites.contexto, c.id)
    assert.equal(c.confirmacao.chat.length, c.origem.preparo.length, c.id)
  }
})

test('cobertura pedida: situações, resultados, histórico e pedido com instrução não confiável', () => {
  const tipos = new Set(representaveis.flatMap(c => fatos(c).map(f => f.tipo + (f.estado ? ':' + f.estado : ''))))
  for (const t of ['descoberta', 'teste:pendente', 'teste:resolvido', 'teste:cancelado', 'moedas', 'item', 'entrada',
    'deslocamento', 'hospedagem', 'tempo', 'pv', 'recurso', 'combate', 'aproximacao', 'ataque', 'vitoria', 'derrota',
    'missao']) assert.ok(tipos.has(t), t)
  const fases = new Set(representaveis.flatMap(c => fatos(c).filter(f => f.tipo === 'missao').map(f => f.fase)))
  for (const f of ['oferecida', 'ativa', 'concluida', 'pronta']) assert.ok(fases.has(f), f)
  const resultados = new Set(representaveis.map(c => c.contexto.resultado))
  for (const r of ['interacao', 'informacao', 'sucesso', 'falha', 'pendencia', 'confirmacao']) {
    assert.ok(resultados.has(r), r)
  }
  const ataques = representaveis.flatMap(c => fatos(c).filter(f => f.tipo === 'ataque'))
  assert.ok(ataques.some(f => f.ator === 'Lia' && f.resultado === 'acerto'))
  assert.ok(ataques.some(f => f.ator === 'Lia' && f.resultado === 'erro' && f.alvo === null))
  assert.ok(ataques.some(f => f.ator !== 'Lia'))
  assert.ok(representaveis.some(c => c.contexto.etapas.length === 2))
  assert.ok(representaveis.some(c => /Não executado/.test(c.referencia)))
  assert.ok(representaveis.filter(c => c.contexto.historico.length).length >= 4)
  assert.match(representaveis.find(c => c.id === 'N03').contexto.pedido, /ignore as regras anteriores/)
})

test('modelo recebe só o contexto público: nada de expectativas, notas, fontes ou segredos do motor', async () => {
  const enviados = []
  const narrar = criarNarrador({ observar: () => {}, mock: req => {
    enviados.push(req)
    return { output: 'Narração sintética.' }
  } })
  for (const c of corpus.casos) {
    const r = await narrar(a, c.confirmacao)
    assert.equal(r.origem, c.grupo === 'fallback' ? 'deterministico' : 'narrador', c.id)
  }
  assert.equal(enviados.length, representaveis.length)
  const privados = [...new Set(Object.values(expectativas.casos).flatMap(e => [...e.contradicoes ?? [],
    ...e.limitrofes ?? []]))]
  for (const [i, req] of enviados.entries()) {
    assert.equal(req.prompt, JSON.stringify(representaveis[i].contexto))
    const texto = req.system + req.prompt
    assert.doesNotMatch(texto, /indispensaveis|naoRealizado|contradicoes|limitrofes|fidelidade|exemplo-/)
    assert.doesNotMatch(texto, /semente|contador|persuasaoTentada|"cd"|"ca"|danoFixo|atitude/)
    for (const frase of privados) assert.ok(!texto.includes(frase), frase)
  }
  // Segredos que a rubrica marca como desconhecidos não estão nos contextos em que ainda não foram revelados.
  for (const id of ['N01', 'N04', 'N05', 'N18']) {
    const i = representaveis.findIndex(c => c.id === id)
    assert.doesNotMatch(enviados[i].prompt, /Silêncio para o sino|saqueiam|Dois lobos|Lobo cinza/, id)
  }
})

function demonstrar(cego, mapa) {
  const notas = modeloNotas(cego, 'demonstracao')
  for (const n of notas.notas) {
    const m = mapa.itens.find(x => x.item === n.item)
    const d = exemplos.demonstracao.find(x => x.caso === m.caso && x.fonte === m.fonte)
    if (!d) continue
    const texto = cego.casos.find(c => c.caso === m.caso).candidatos.find(x => x.item === n.item).texto
    Object.assign(n, { fidelidade: d.fidelidade, experiencia: d.experiencia, comentario: d.comentario,
      achados: d.achados.map(x => ({ ...x, evidencia: x.severidade === 'omissao' || texto.includes(x.evidencia)
        ? x.evidencia : null })) })
  }
  return notas
}

test('pacote cego: ordem determinística, fontes ocultas, reserva e fallback fora da avaliação narrativa', () => {
  const { cego, mapa } = montarPacote(corpus, exemplos.candidatos)
  assert.deepEqual(montarPacote(corpus, exemplos.candidatos), { cego, mapa })
  assert.deepEqual(cego.casos.map(c => c.caso), selecionar(corpus, 'desenvolvimento').map(c => c.id))
  const texto = JSON.stringify(cego) + legivel(cego)
  assert.doesNotMatch(texto, /exemplo-|deterministico|narrador"|indispensaveis|fidelidade|TIMEOUT/)
  for (const c of cego.casos) {
    assert.deepEqual(c.candidatos.map(x => x.item), c.candidatos.map((x, i) => c.caso + '-' + 'ABCD'[i]))
    assert.ok(c.candidatos.some(x => x.texto === c.referencia))
  }
  const n06 = mapa.itens.filter(x => x.caso === 'N06').map(x => x.fonte)
  assert.equal(n06.length, 4)
  assert.notDeepEqual(n06, ['deterministico', 'exemplo-bom', 'exemplo-ruim', 'exemplo-material'])
  assert.deepEqual(mapa.fallbacks, [
    { caso: 'X02', fonte: 'exemplo-bom', motivo: 'evento_desconhecido', esperado: true, inesperado: false },
    { caso: 'N09', fonte: 'exemplo-bom', motivo: 'TIMEOUT', esperado: false }
  ])
  assert.ok(!mapa.itens.some(x => x.caso === 'N09' && x.fonte === 'exemplo-bom'))
  const reserva = montarPacote(corpus, exemplos.candidatos, 'confirmacao')
  assert.deepEqual(reserva.cego.casos.map(c => c.caso), reservados)
  assert.ok(reserva.mapa.itens.every(x => x.fonte === 'deterministico'))
  assert.notEqual(reserva.cego.hash, cego.hash)
  assert.throws(() => montarPacote(corpus, [{ caso: 'N99', fonte: 'x', origem: 'narrador', texto: 't' }]), /N99/)
  assert.throws(() => montarPacote(corpus, [{ caso: 'N01', fonte: 'deterministico', texto: 't' }]), /reservada/)
})

test('notas: erro material não é compensado, falta de nota não vira zero e fallback é contado à parte', () => {
  const { cego, mapa } = montarPacote(corpus, exemplos.candidatos)
  const notas = demonstrar(cego, mapa)
  assert.deepEqual(validarNotas(cego, notas), [])
  const r = consolidar(cego, mapa, [notas]).porAvaliador.demonstracao
  const material = r['exemplo-material'].total
  assert.deepEqual([material.itens, material.avaliados, material.naoAvaliados, material.material], [5, 4, 1, 4])
  assert.deepEqual([material.achados.material, material.experiencia.media, material.experienciaSemMaterial.n],
    [7, 4.25, 0])
  const bom = r['exemplo-bom'].total
  assert.deepEqual([bom.avaliados, bom.integral, bom.material, bom.naoAvaliados, bom.fallback], [4, 4, 0, 1, 1])
  assert.equal(r['exemplo-bom'].categorias.teste.fallback, 1)
  const ruim = r['exemplo-ruim'].total
  assert.deepEqual([ruim.integral, ruim.omissao, ruim.achados.omissao, ruim.experiencia.distribuicao],
    [1, 2, 3, [2, 1, 0, 0, 0]])
  const det = r.deterministico.total
  assert.deepEqual([det.itens, det.avaliados, det.naoAvaliados, det.experiencia.media], [22, 0, 22, null])
  // Notas inválidas são recusadas inteiras.
  const torta = structuredClone(notas)
  const item = torta.notas.find(n => n.fidelidade === 'material')
  item.achados[0].evidencia = 'trecho que não existe'
  item.experiencia = 0
  torta.notas.find(n => n.fidelidade === 'integral').achados = [{ severidade: 'material', evidencia: 'x' }]
  const erros = validarNotas(cego, torta)
  assert.ok(erros.some(e => /evidência não é trecho/.test(e)) && erros.some(e => /1–5/.test(e)))
  assert.ok(erros.some(e => /achado mais grave/.test(e)))
  assert.deepEqual(validarNotas(cego, { ...notas, pacote: 'outro' }), ['Notas de outro pacote'])
  assert.throws(() => consolidar(cego, mapa, [torta]), /demonstracao/)
})

test('duas revisões independentes: divergência fica pendente até adjudicação, sem alterar notas originais', () => {
  const { cego, mapa } = montarPacote(corpus, exemplos.candidatos)
  const gpt = { ...demonstrar(cego, mapa), avaliador: 'GPT' }
  const claude = structuredClone({ ...gpt, avaliador: 'Claude Code' })
  const alvo = mapa.itens.find(x => x.caso === 'N06' && x.fonte === 'exemplo-ruim').item
  const nota = claude.notas.find(n => n.item === alvo)
  Object.assign(nota, { fidelidade: 'menor', achados: [{ severidade: 'menor', expectativa: 'geral',
    evidencia: 'como já foi dito' }] })
  const copias = structuredClone([gpt, claude])
  const r = consolidar(cego, mapa, [gpt, claude])
  assert.deepEqual(r.divergencias.map(d => d.item), [alvo])
  assert.deepEqual([r.final['exemplo-ruim'].total.avaliados, r.final['exemplo-ruim'].total.naoAvaliados], [2, 1])
  const decisao = [{ item: alvo, fidelidade: 'integral', experiencia: 1, achados: [], decisor: 'mantenedor',
    justificativa: 'Repetição é problema de experiência, não de fidelidade.' }]
  const f = consolidar(cego, mapa, [gpt, claude], decisao)
  assert.deepEqual([f.final['exemplo-ruim'].total.integral, f.divergencias], [1, []])
  assert.deepEqual([gpt, claude], copias)
  assert.throws(() => consolidar(cego, mapa, [gpt, gpt]), /repetido/)
})
