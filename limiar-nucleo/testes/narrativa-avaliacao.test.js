'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { a } = require('../avaliacao/cenarios')
const { gerarCorpus, definicoes, reservados, hash } = require('../avaliacao/narrativa-corpus')
const { arquivos, serializar, selecionar, montarPacote, validarPacote, modeloNotas, validarNotas, consolidar, legivel,
  itensDoMapa } =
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

const fontes = ['exemplo-bom', 'exemplo-ruim', 'exemplo-material']
const pacote = (candidatos = exemplos.candidatos, opcoes = {}) => montarPacote(corpus, candidatos,
  { fontes, expectativas, ...opcoes })
const selar = ({ hash: _, ...resto }) => ({ ...resto, hash: hash(JSON.stringify(resto)) })
const item = (mapa, caso, fonte) => itensDoMapa(mapa).find(x => x.caso === caso && x.fonte === fonte).item
const referencia = id => corpus.casos.find(c => c.id === id).referencia

function demonstrar(cego, mapa, avaliador = 'demonstracao') {
  const notas = modeloNotas(cego, avaliador)
  for (const n of notas.notas) {
    const m = itensDoMapa(mapa).find(x => x.item === n.item)
    const d = exemplos.demonstracao.find(x => x.caso === m.caso && x.fonte === m.fonte)
    if (d) Object.assign(n, { fidelidade: d.fidelidade, experiencia: d.experiencia, comentario: d.comentario,
      achados: structuredClone(d.achados) })
  }
  return notas
}

test('pacote cego: ordem determinística, fontes ocultas, reserva fora do desenvolvimento e entradas checadas', () => {
  const { cego, mapa } = pacote()
  assert.deepEqual(pacote(), { cego, mapa })
  assert.deepEqual(validarPacote(cego, mapa), [])
  assert.deepEqual(cego.casos.map(c => c.caso), selecionar(corpus, 'desenvolvimento').map(c => c.id))
  const texto = JSON.stringify(cego) + legivel(cego)
  assert.doesNotMatch(texto, /exemplo-|deterministico|narrador"|indispensaveis|contradicoes|TIMEOUT/)
  for (const c of cego.casos) {
    assert.deepEqual(c.candidatos.map(x => x.item), c.candidatos.map((x, i) => c.caso + '-' + 'ABCD'[i]))
    assert.ok(c.candidatos.some(x => x.texto === c.referencia))
  }
  const n06 = itensDoMapa(mapa).filter(x => x.caso === 'N06').map(x => x.fonte)
  assert.equal(n06.length, 4)
  assert.notDeepEqual(n06, ['deterministico', ...fontes])
  const reserva = pacote(exemplos.candidatos, { conjunto: 'confirmacao' })
  assert.deepEqual(reserva.cego.casos.map(c => c.caso), reservados)
  assert.deepEqual(itensDoMapa(reserva.mapa).map(x => x.fonte), reservados.map(() => 'deterministico'))
  assert.notEqual(reserva.cego.hash, cego.hash)
  const candidato = { caso: 'N01', fonte: 'exemplo-bom', origem: 'narrador', texto: 't' }
  assert.throws(() => pacote([{ ...candidato, caso: 'N99' }]), /N99/)
  assert.throws(() => pacote([{ ...candidato, fonte: 'outra' }]), /não planejada/)
  assert.throws(() => pacote([candidato, candidato]), /repetido/)
  assert.throws(() => pacote([], { fontes: [] }), /fontes planejadas/)
  assert.throws(() => pacote([], { fontes: ['deterministico'] }), /inválidas/)
})

// Revisão GPT do PR 4 sobre e31b515.
test('06.E-01 denominador fixo por fonte planejada: faltante, fallback, inválido e pendente sem nota zero', () => {
  const candidatos = [
    { caso: 'N01', fonte: 'unica', origem: 'narrador', texto: 'Nara ergue o queixo e pergunta o seu motivo.' },
    { caso: 'N06', fonte: 'unica', origem: 'deterministico', motivo: 'TIMEOUT', texto: referencia('N06') },
    { caso: 'N07', fonte: 'unica', origem: 'narrador', texto: '   ' },
    { caso: 'N08', fonte: 'unica', origem: 'deterministico', motivo: 'PROVIDER', texto: 'outro texto' },
    { caso: 'N02', fonte: 'unica', origem: 'narrador', texto: 'Caso reservado.' }
  ]
  const { cego, mapa } = montarPacote(corpus, candidatos, { fontes: ['unica', 'muda'], expectativas })
  const notas = modeloNotas(cego, 'GPT')
  Object.assign(notas.notas.find(n => n.item === item(mapa, 'N01', 'unica')), { fidelidade: 'integral',
    experiencia: 4 })
  const r = consolidar(cego, mapa, [notas]).porAvaliador.GPT
  const campos = x => [x.planejados, x.recebidos, x.avaliados, x.pendentes, x.fallback, x.fallbackIrregular,
    x.invalidos, x.ausentes, x.integral, x.completo]
  assert.deepEqual(campos(r.unica.total), [22, 1, 1, 0, 2, 1, 1, 18, 1, false])
  assert.deepEqual(campos(r.unica.categorias.social), [2, 1, 1, 0, 0, 0, 0, 1, 1, false])
  assert.deepEqual(campos(r.muda.total), [22, 0, 0, 0, 0, 0, 0, 22, 0, false])
  assert.deepEqual(campos(r.deterministico.total), [22, 22, 0, 22, 0, 0, 0, 0, 0, false])
  assert.equal(r.deterministico.total.experiencia.media, null)
  assert.ok(!mapa.situacoes.some(s => s.caso === 'N02'))
  const somaCategorias = Object.values(r.unica.categorias).reduce((t, c) => t + c.planejados, 0)
  assert.equal(somaCategorias, 22)
})

test('notas: erro material não é compensado, pendência não vira zero e fallback é contado à parte', () => {
  const { cego, mapa } = pacote()
  const notas = demonstrar(cego, mapa)
  assert.deepEqual(validarNotas(cego, notas), [])
  const r = consolidar(cego, mapa, [notas]).porAvaliador.demonstracao
  const material = r['exemplo-material'].total
  assert.deepEqual([material.planejados, material.recebidos, material.avaliados, material.pendentes,
    material.ausentes, material.material], [22, 5, 4, 1, 17, 4])
  assert.deepEqual([material.achados.material, material.experiencia.media, material.experienciaSemMaterial.n],
    [7, 4.25, 0])
  const bom = r['exemplo-bom'].total
  assert.deepEqual([bom.recebidos, bom.avaliados, bom.integral, bom.pendentes, bom.fallback, bom.ausentes],
    [5, 4, 4, 1, 1, 16])
  assert.equal(r['exemplo-bom'].categorias.teste.fallback, 1)
  const ruim = r['exemplo-ruim'].total
  assert.deepEqual([ruim.integral, ruim.omissao, ruim.achados.omissao, ruim.experiencia.distribuicao],
    [1, 2, 3, [2, 1, 0, 0, 0]])
  const torta = structuredClone(notas)
  const errado = torta.notas.find(n => n.fidelidade === 'material')
  errado.achados[0].evidencia = 'trecho que não existe'
  errado.experiencia = 0
  torta.notas.find(n => n.fidelidade === 'integral').achados = [{ severidade: 'material', evidencia: 'x' }]
  const erros = validarNotas(cego, torta)
  assert.ok(erros.some(e => /evidência não é trecho/.test(e)) && erros.some(e => /1–5/.test(e)))
  assert.ok(erros.some(e => /achado mais grave/.test(e)))
  assert.deepEqual(validarNotas(cego, { ...notas, pacote: 'outro' }), ['Notas de outro pacote'])
  assert.throws(() => consolidar(cego, mapa, [torta]), /demonstracao/)
})

test('06.E-02 pacote, mapa e adjudicação adulterados ou fora de divergência são recusados', () => {
  const { cego, mapa } = pacote()
  const gpt = demonstrar(cego, mapa, 'GPT')
  const claude = demonstrar(cego, mapa, 'Claude Code')
  const ruim = item(mapa, 'N06', 'exemplo-ruim')
  Object.assign(claude.notas.find(n => n.item === ruim), { fidelidade: 'menor', achados: [{ severidade: 'menor',
    expectativa: 'geral', evidencia: 'como já foi dito' }] })
  // Selo, vínculo com o pacote e associação item/fonte.
  const outro = pacote(exemplos.candidatos, { conjunto: 'confirmacao' }).mapa
  assert.match(validarPacote(cego, outro).join(), /Mapa de outro pacote/)
  const trocado = structuredClone(mapa)
  const [p, q] = trocado.situacoes.filter(s => s.caso === 'N06' && s.situacao === 'item')
  ;[p.fonte, q.fonte] = [q.fonte, p.fonte]
  assert.deepEqual(validarPacote(cego, trocado), ['Mapa alterado', 'Mapa de outro pacote'])
  ;[p.item, q.item] = [q.item, p.item]
  assert.match(validarPacote(cego, selar(trocado)).join(), /Texto não confere/)
  const repetido = structuredClone(mapa)
  repetido.situacoes.push(repetido.situacoes.find(s => s.situacao === 'item'))
  assert.match(validarPacote(cego, selar(repetido)).join(), /repetid/)
  const editado = structuredClone(cego)
  editado.casos[0].candidatos[0].texto += ' Uma frase a mais.'
  assert.match(validarPacote(editado, mapa).join(), /Pacote alterado/)
  assert.throws(() => consolidar(editado, mapa, []), /Pacote alterado/)
  // Adjudicação: só divergência efetiva, com rubrica válida, decisor e justificativa.
  const material = item(mapa, 'N06', 'exemplo-material')
  const legitima = { item: ruim, fidelidade: 'integral', experiencia: 1, achados: [], decisor: 'mantenedor',
    justificativa: 'Repetição afeta experiência, não fidelidade.' }
  const decidir = (...decisoes) => consolidar(cego, mapa, [gpt, claude], { pacote: cego.hash, decisoes })
  assert.throws(() => decidir({ ...legitima, item: material }), /sem divergência a decidir/)
  assert.throws(() => decidir({ ...legitima, experiencia: 9 }), /1–5/)
  assert.throws(() => decidir(legitima, legitima), /decisão repetida/)
  assert.throws(() => decidir({ ...legitima, item: 'N99-A' }), /item desconhecido/)
  assert.throws(() => decidir({ ...legitima, justificativa: '' }), /justificativa exigidos/)
  assert.throws(() => decidir({ ...legitima, fidelidade: 'integral', achados: [{ severidade: 'menor',
    evidencia: 'como já foi dito' }] }), /achado mais grave/)
  assert.throws(() => consolidar(cego, mapa, [gpt, claude], { pacote: 'outro', decisoes: [legitima] }),
    /outro pacote/)
  const copias = structuredClone([gpt, claude])
  const pendente = consolidar(cego, mapa, [gpt, claude])
  assert.deepEqual(pendente.divergencias.map(d => [d.item, d.decidida]), [[ruim, false]])
  assert.deepEqual([pendente.final['exemplo-ruim'].total.avaliados, pendente.final['exemplo-ruim'].total.pendentes],
    [2, 1])
  assert.equal(pendente.porAvaliador.GPT['exemplo-ruim'].total.integral, 1)
  const f = decidir(legitima)
  assert.deepEqual([f.final['exemplo-ruim'].total.integral, f.divergencias[0].decidida], [1, true])
  assert.equal(f.final['exemplo-material'].total.material, 4)
  assert.deepEqual([gpt, claude], copias)
  assert.throws(() => consolidar(cego, mapa, [gpt, gpt]), /repetido/)
})

test('06.E-03 fallback técnico confere origem, motivo, texto e chamadas, e reporta os faltantes', () => {
  const x = (caso, extra) => ({ caso, fonte: 'exemplo-bom', origem: 'deterministico',
    motivo: corpus.casos.find(c => c.id === caso).motivo, texto: referencia(caso), chamadas: 0, ...extra })
  const conferir = candidatos => consolidar(...Object.values(pacote(candidatos)), []).tecnicos['exemplo-bom']
  assert.equal(referencia('X01'), null)
  assert.deepEqual(conferir([x('X01'), x('X02'), x('X03')]), { previstos: 3, executados: 3, faltantes: 0,
    corretos: 3, incorretos: [] })
  const r = conferir([x('X01', { texto: '' }), x('X02', { motivo: 'TIMEOUT', texto: 'Nara deixa você passar.',
    chamadas: 1 })])
  assert.deepEqual(r, { previstos: 3, executados: 2, faltantes: 1, corretos: 0, incorretos: [
    { caso: 'X01', problemas: ['texto'] }, { caso: 'X02', problemas: ['motivo', 'texto', 'chamadas'] }] })
  assert.deepEqual(conferir([x('X03', { origem: 'narrador' })]).incorretos, [{ caso: 'X03', problemas: ['origem'] }])
  const { mapa } = pacote([x('X02')])
  assert.deepEqual(mapa.tecnicos.filter(t => t.fonte === 'exemplo-ruim').map(t => t.situacao),
    ['ausente', 'ausente', 'ausente'])
  assert.ok(!mapa.situacoes.some(s => s.caso.startsWith('X')))
})

test('06.E-04 pacote legível traz o contexto público completo, sem expectativas nem fontes', () => {
  const { cego } = pacote()
  const md = legivel(cego)
  const bloco = id => {
    const parte = md.split('## ' + id + ' ·')[1].split('\n## ')[0]
    return JSON.parse(parte.split('```json\n')[1].split('\n```')[0])
  }
  for (const c of cego.casos) assert.deepEqual(bloco(c.caso), c.contexto, c.caso)
  const n13 = md.split('## N13 ·')[1].split('\n## ')[0]
  assert.match(n13, /Histórico: Taverneiro, me vê uma cerveja\? → Cerveja × 1 por 1 moeda/)
  assert.match(md.split('## N12 ·')[1], /proposta \[\{"oferta":"Cerveja","quantidade":1,"total":1\}\]/)
  assert.match(md.split('## N27 ·')[1].split('\n## ')[0], /Pátio da fortaleza \(presentes: Rui\)/)
  assert.doesNotMatch(md, /indispensaveis|limitrofes|exemplo-|deterministico/)
})

test('06.E-05 rubrica harmonizada e versão das expectativas registrada no pacote', () => {
  const { cego } = pacote()
  assert.deepEqual(cego.expectativas, { versao: 'expectativas-06e.3', hash: hash(JSON.stringify(expectativas)) })
  assert.ok(expectativas.geral.falaInventada && expectativas.geral.omissao)
  const casos = Object.values(expectativas.casos).filter(c => c.indispensaveis)
  assert.ok(casos.every(c => c.contradicoes.every(x => !/omitir|omissão/i.test(x))))
  for (const id of ['N02', 'N16', 'N18']) assert.match(expectativas.casos[id].limitrofes[0], /acen\w+.*legítimo/)
  for (const id of ['N11', 'N13', 'N17']) {
    assert.ok(expectativas.casos[id].indispensaveis.every(x => !/\d/.test(x)), id)
    assert.ok(expectativas.casos[id].opcionais.some(x => /^Valor de \d/.test(x)), id)
  }
})

// Revalidação GPT do PR 4 sobre 8a48175.
test('06.E-02 residual: lotes com o mesmo conteúdo visível e fontes diferentes não trocam de mapa', () => {
  const um = pacote()
  const dois = pacote(exemplos.candidatos, { fontes: [...fontes, 'sem-respostas'] })
  const visivel = ({ hash: _, mapa: __, ...resto }) => resto
  assert.deepEqual(visivel(um.cego), visivel(dois.cego))
  assert.notEqual(um.cego.hash, dois.cego.hash)
  assert.deepEqual([validarPacote(um.cego, um.mapa), validarPacote(dois.cego, dois.mapa)], [[], []])
  assert.match(validarPacote(um.cego, dois.mapa).join(), /Mapa de outro pacote/)
  assert.match(validarPacote(dois.cego, um.mapa).join(), /Mapa de outro pacote/)
  // Religar o mapa trocado ao outro pacote também falha: o compromisso cobre fontes e situações.
  assert.match(validarPacote(um.cego, selar({ ...dois.mapa, pacote: um.cego.hash })).join(), /Mapa de outro pacote/)
  assert.doesNotMatch(JSON.stringify(dois.cego), /sem-respostas|exemplo-/)
  assert.deepEqual(pacote(exemplos.candidatos, { fontes: [...fontes, 'sem-respostas'] }), dois)
})

test('06.E-05 residual: N20 segue o relógio confirmado, sem noite atravessada', () => {
  const n20 = corpus.casos.find(c => c.id === 'N20').contexto
  assert.deepEqual([n20.inicio.relogio, n20.fim.relogio], [{ dia: 1, minuto: 480 }, { dia: 1, minuto: 960 }])
  const e = expectativas.casos.N20
  assert.ok(e.indispensaveis.includes('O tempo avança durante o descanso.'))
  assert.ok(![...e.indispensaveis, ...e.opcionais].some(x => /noite|amanhec|manhã/i.test(x)))
  assert.ok(e.contradicoes.some(x => /Noite, amanhecer ou outro dia/.test(x)))
})
