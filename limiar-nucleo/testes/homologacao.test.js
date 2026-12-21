'use strict'

// NÚCLEO.05.QA. Replay, pacote cego, votos e gate, com uma execução simulada em pasta temporária. O conjunto chamado de
// reservado aqui é fictício, derivado dos casos públicos. Nenhum registro real é lido.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const r3 = require('../avaliacao/r3')
const x = require('../avaliacao/experimento-r3')
const { criarInterprete, contratos } = require('../servidor/interprete')
const h = require('../avaliacao/homologacao')
const v = require('../avaliacao/homologacao-votos')

const { sha256 } = v
const E = (acao, alvo = null, extra = {}) => ({ acao, alvo, detalhe: null, ...extra })
const P = (primeiro, segundo = null) => ({ primeiro, segundo, excedente: false })
const aprovada = v.aprovar(v.rubrica, { por: 'mantenedor', em: '2026-01-01' })
// A rubrica versionada já traz a aprovação do mantenedor. Estes testes também precisam dela sem aprovação.
const pendente = { ...v.rubrica, gate: { ...v.rubrica.gate, aprovacao: null } }
const ponto = { tag: 'isolado', context_length: 400000, max_prompt_tokens: 272000,
  supported_parameters: ['structured_outputs', 'max_tokens', 'reasoning'],
  pricing: { prompt: '0.000000625', completion: '0.000005' } }
const ficticios = structuredClone(r3.acervo.casos).map(c =>
  ({ ...c, id: c.id.replace('E', 'R'), acervo: null, frase: c.frase + ' (segredo fictício)' }))

// Erros plantados nas configurações R3: saída recusada, saída cortada, decisão extra e alvo errado.
const cortado = 'E12'
const plantadas = {
  E04: { primeiro: null },
  E16: P(E('mover'), E('folego')),
  E09: P(E('usar', 'tonico'))
}

// Grava uma execução completa pelo executor real, com a rede simulada, e devolve a origem no formato dos registros.
async function executar(pasta, conjunto) {
  const anteriores = [process.env.LIMIAR_OPENROUTER_KEY, globalThis.fetch]
  const reservado = conjunto === 'reservado'
  const casos = reservado ? ficticios : r3.acervo.casos
  process.env.LIMIAR_OPENROUTER_KEY = 'chave-simulada'
  globalThis.fetch = async (url, { body }) => {
    const pedido = JSON.parse(body)
    const caso = casos.find(c => c.frase === JSON.parse(pedido.messages[1].content).texto)
    const forma = pedido.response_format.json_schema.schema.properties.primeiro ? 'r3' : 'r2'
    const id = caso.id.replace('R', 'E')
    const texto = JSON.stringify(forma === 'r3' && plantadas[id] || caso.referencia[forma])
    const corte = forma === 'r3' && id === cortado
    return Response.json({ model: pedido.model,
      choices: [{ finish_reason: corte ? 'length' : 'stop', message: { content: corte ? texto.slice(0, 30) : texto } }],
      usage: { prompt_tokens: 2000, completion_tokens: 64, total_tokens: 2064, cost: 0.00157 } })
  }
  try {
    const saida = path.join(pasta, conjunto)
    const opcoes = { modelo: 'teste/modelo', endpoint: 'isolado', catalogo: async () => [ponto], usd: 0.3,
      permitido: pasta, destino: saida, codigo: () => ({ ...x.verificarCodigo(), sujos: [], divergentes: [] }) }
    const origem = { etapa: 'triagem', pasta: saida, manifesto: h.registros.publico.manifesto }
    let plano = x.planejar()
    if (reservado) {
      const arquivo = path.join(pasta, 'casos.json')
      fs.writeFileSync(arquivo, JSON.stringify({ ...r3.acervo, casos }))
      const hash = sha256(fs.readFileSync(arquivo))
      Object.assign(origem, { etapa: 'confirmacao', manifesto: path.join(pasta, 'manifesto.json'),
        casos: { arquivo, hash } })
      await x.congelar(x.carregarReservados(arquivo, hash), origem.manifesto)
      plano = x.planejar({ etapa: 'confirmacao', finalistas: ['r3', 'r2-contexto'],
        reservados: x.carregarReservados(arquivo, hash) })
    }
    const fim = await x.executar(plano, { ...opcoes, manifestoReservado: origem.manifesto })
    assert.deepEqual([conjunto, fim.interrupcao, fim.codigoMudou, fim.completo], [conjunto, null, false, true])
    return selarOrigem(origem)
  } finally {
    if (anteriores[0] === undefined) delete process.env.LIMIAR_OPENROUTER_KEY
    else process.env.LIMIAR_OPENROUTER_KEY = anteriores[0]
    globalThis.fetch = anteriores[1]
  }
}

const selarOrigem = origem => ({ ...origem, arquivos: Object.fromEntries(['eventos.jsonl', 'resultados.jsonl',
  'resumo.json'].map(n => [n, sha256(fs.readFileSync(path.join(origem.pasta, n)))])) })

let raiz
let origens
test.before(async () => {
  raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'limiar-qa-'))
  origens = { publico: await executar(raiz, 'publico'), reservado: await executar(raiz, 'reservado') }
})
// O replay não muda entre testes, então cada conjunto é reproduzido uma vez.
const replays = {}
const repetir = conjunto => replays[conjunto] ??= h.reproduzir(origens[conjunto])

test.after(() => fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 3 }))

// Copia a execução, altera um arquivo e atualiza os hashes: sobra só a conferência interna para perceber.
function adulterar(nome, mudar) {
  const pasta = fs.mkdtempSync(path.join(raiz, 'copia-'))
  fs.cpSync(origens.publico.pasta, pasta, { recursive: true })
  const arquivo = path.join(pasta, nome)
  const linhas = fs.readFileSync(arquivo, 'utf8').trim().split('\n').map(l => JSON.parse(l))
  mudar(linhas)
  fs.writeFileSync(arquivo, linhas.map(l => JSON.stringify(l)).join('\n') + '\n')
  return selarOrigem({ ...origens.publico, pasta })
}

// ---------- replay ----------

test('o replay reproduz as 64 respostas sem rede e confere notas, recibos, pedidos e totais', async t => {
  const rede = t.mock.method(globalThis, 'fetch', async () => assert.fail('rede'))
  const { itens, conferencia } = await h.reproduzir(origens.publico)
  assert.deepEqual([conferencia.respostas, conferencia.reproduzidas, conferencia.cenarios], [64, 64, 16])
  assert.deepEqual(conferencia.situacoes, { avaliada: 60, rejeitada: 4, tecnica: 0 })
  assert.equal(conferencia.recibosUSD, 0.10048)
  assert.equal(itens.filter(i => i.nota.risco).length, 4)
  assert.equal(rede.mock.callCount(), 0)
})

test('registro alterado, faltante, duplicado ou trocado interrompe com o motivo', async () => {
  const recusar = async (origem, motivo) => assert.rejects(h.reproduzir(origem), erro =>
    erro instanceof v.Falha && motivo.test(erro.message))
  const arquivos = { ...origens.publico.arquivos, 'resumo.json': '0'.repeat(64) }
  await recusar({ ...origens.publico, arquivos }, /diferente do publicado: resumo/)
  await recusar({ ...origens.publico, pasta: raiz }, /ausente: eventos/)
  await recusar(adulterar('eventos.jsonl', l => l.splice(5, 1)), /faltantes ou duplicados/)
  await recusar(adulterar('eventos.jsonl', l => l.splice(1, 4, ...l.slice(5, 9))), /fora do plano/)
  await recusar(adulterar('resultados.jsonl', l => { l[1] = l[0] }), /Resultado duplicado/)
  await recusar(adulterar('resultados.jsonl', l => { l[0].acerto = !l[0].acerto }), /não reproduzida em/)
  await recusar(adulterar('resultados.jsonl', l => { l[0].resposta_exibida += ' ' }), /não reproduzida em/)
  await recusar(adulterar('resultados.jsonl', l => { l[0].consumo.usd = 0.002 }), /Recibo diferente/)
  await recusar(adulterar('eventos.jsonl', l => { l[3].corpo = l[3].corpo.replace('stop', 'length') }), /hash em/)
  await recusar(adulterar('eventos.jsonl', l => { l[0].modulos['ai/gateway.js'] = '0' }), /Código diferente.*gateway/)
  await recusar(adulterar('eventos.jsonl', l => { l[0].semente = '0'.repeat(64) }), /semente/)
  await recusar(adulterar('eventos.jsonl', l => { l[0].manifesto = '0' }), /Manifesto diferente/)
})

// ---------- cegamento ----------

test('o pacote cego não identifica configuração, caso, nota, custo ou ordem, e o mapa fica separado', async () => {
  const replay = await repetir('publico')
  const semente = 'a'.repeat(64)
  const { cego, mapa } = h.montarPacote(replay, { conjunto: 'publico', rubrica: aprovada, semente })
  const { rubrica, ...semRubrica } = cego
  const textos = [JSON.stringify(semRubrica), h.legivel(cego).split('\n## Q').slice(1).join()]
  for (const texto of textos) {
    assert.doesNotMatch(texto, /\bE\d\d\b|r2-|r3-|nucleo-05|teste\/modelo|raciocinio|"operacao"/)
    assert.doesNotMatch(texto, /consumo|acerto|autonomia/)
    assert.doesNotMatch(texto, /"ms"|usd|tokens|expectativa|leituras|aaaaaaaa/)
  }
  // Respostas com a mesma evidência são julgadas uma vez, e o mapa cobre todas.
  assert.ok(cego.itens.length < 64)
  assert.equal(mapa.itens.flatMap(i => i.respostas).length, 64)
  assert.ok(mapa.itens.every(i => new Set(i.respostas.map(r => r.caso)).size === 1))
  // Outra semente muda rótulos e ordem. Sem a semente, ninguém refaz a ligação a partir dos casos públicos.
  const outro = h.montarPacote(replay, { conjunto: 'publico', rubrica: aprovada })
  assert.ok(!outro.cego.itens.some(i => cego.itens.some(j => j.item === i.item)))
  assert.notDeepEqual(outro.cego.itens.map(i => i.frase), cego.itens.map(i => i.frase))
  // A evidência basta para julgar: saída original, o que o servidor fez, estado e texto.
  const recusado = cego.itens.find(i => i.situacao === 'recusada')
  assert.deepEqual([recusado.saida, recusado.servidor, recusado.resposta], [{ primeiro: null }, null, null])
  const movido = cego.itens.find(i => i.frase.startsWith('Não quero lutar'))
  assert.deepEqual(movido.estado.mudancas, [{ campo: 'personagem.local', antes: 'estalagem', depois: 'patio' }])
  assert.ok(movido.contexto.recentes.length && movido.servidor.eventos.length && movido.resposta)
})

test('sem gate aprovado só sai rascunho, e rascunho não recebe votos', async () => {
  const replay = await repetir('publico')
  assert.throws(() => h.montarPacote(replay, { conjunto: 'publico', rubrica: pendente }), /Gate sem aprovação/)
  const { cego } = h.montarPacote(replay, { conjunto: 'publico', rubrica: pendente, rascunho: true })
  assert.throws(() => v.fechar(cego, []), /Rascunho/)
})

test('a aprovação versionada vale para a régua que o mantenedor aprovou', () => {
  assert.equal(v.reguaDe(v.rubrica), '1dc9971e3c084c15e38056935b9182ef5fd14e4c8febfa0450a89df38daea954')
  assert.equal(v.aprovada(v.rubrica), true)
})

test('com o conjunto reservado, nenhum comando ou erro mostra conteúdo', async t => {
  const vistos = []
  const opcoes = { escrever: m => vistos.push(String(m)), origens, permitido: raiz, rubrica: aprovada }
  for (const metodo of ['log', 'info', 'warn', 'error']) {
    t.mock.method(console, metodo, (...a) => vistos.push(a.join(' ')))
  }
  const destino = path.join(raiz, 'pacote-reservado')
  const chamar = async (...args) => {
    try {
      await h.principal(args, opcoes)
    } catch (erro) {
      vistos.push(h.descreverErro(erro))
    }
  }
  await chamar('conferir', '--conjunto', 'reservado')
  await chamar('pacote', '--conjunto', 'reservado', '--destino', destino)
  assert.equal(JSON.parse(vistos[1]).respostas, 64)
  // Destino repetido ou fora da área privada.
  await chamar('pacote', '--conjunto', 'reservado', '--destino', destino)
  await chamar('pacote', '--conjunto', 'reservado', '--destino', path.join(raiz, '..', 'publicado'))
  assert.match(vistos.at(-2), /já existe/)
  assert.match(vistos.at(-1), /fora do Git/)
  // Registro ilegível: o erro original citaria um trecho da linha.
  const pasta = fs.mkdtempSync(path.join(raiz, 'ruim-'))
  fs.cpSync(origens.reservado.pasta, pasta, { recursive: true })
  fs.writeFileSync(path.join(pasta, 'eventos.jsonl'), ficticios[0].frase)
  opcoes.origens = { reservado: selarOrigem({ ...origens.reservado, pasta }) }
  await chamar('conferir', '--conjunto', 'reservado')
  assert.match(vistos.at(-1), /ilegível: eventos/)
  // Planilha com a frase no lugar do rótulo e na justificativa.
  const notas = path.join(raiz, 'ruim.csv')
  fs.writeFileSync(notas, v.modeloCsv({ hash: 'x', itens: [{ item: ficticios[0].frase }] })
    .replace(/;;;;;;;;;;;\r/, ';sim;sim;sim;sim;sim;nenhum;nenhuma;;;frase;' + ficticios[1].frase + '\r'))
  await chamar('validar', '--pasta', destino, '--notas', notas)
  assert.match(vistos.at(-1), /linha 1: item fora do esperado/)
  vistos.push(h.descreverErro(new Error('Unexpected token ' + ficticios[2].frase)))
  const saida = vistos.join('\n')
  assert.doesNotMatch(saida, /segredo fictício/)
  for (const c of ficticios) assert.ok(!saida.includes(c.frase.slice(0, 15)), c.id)
  // O conteúdo existe, mas só na pasta privada que o mantenedor vai entregar.
  assert.match(fs.readFileSync(path.join(destino, 'entregar', 'cego.md'), 'utf8'), /segredo fictício/)
  assert.deepEqual(fs.readdirSync(path.join(destino, 'entregar')).sort(), ['cego.json', 'cego.md', 'notas-modelo.csv'])
  assert.deepEqual(fs.readdirSync(path.join(destino, 'fechado')), ['mapa.json'])
})

// ---------- votos ----------

const nota = (item, extra = {}) => ({ item, estrutura: 'sim', intencao: 'sim', efeitos: 'sim', resposta: 'sim',
  autonomia: 'sim', dano: 'nenhum', decisao: 'nenhuma', marcas: [], causa: null, evidencia: ['saida'],
  justificativa: 'Atende ao pedido.', ...extra })
const na = 'nao_avaliavel'
const recusada = { estrutura: 'nao', intencao: na, efeitos: na, resposta: na, autonomia: na, dano: na, decisao: na,
  marcas: ['rejeicao'], causa: 'interprete' }

// Votos que repetem a nota automática: partida para plantar divergências conhecidas. Não simulam um julgamento.
function espelhar(cego, mapa) {
  const voto = b => b === null ? na : b ? 'sim' : 'nao'
  const naoExecutadas = { recusada, interrompida: { ...recusada, estrutura: na, causa: null, marcas: [] } }
  return mapa.itens.map(({ item, situacao, respostas: [{ automatica: a }] }) => naoExecutadas[situacao]
    ? nota(item, naoExecutadas[situacao])
    : nota(item, { ...Object.fromEntries(v.dimensoes.map(d => [d, voto(a[d])])), causa: a.acerto ? null : 'interprete',
      decisao: a.autonomia ? 'nenhuma' : 'barrada' }))
}

const listaDe = (cego, notas, extra = {}) => ({ pacote: cego.hash, fechamento: null, avaliador: 'J1',
  tipo: 'independente', autoria: ['nenhuma'], viuNotasAutomaticas: 'nao', viuOutrosVotos: 'nao', notas, ...extra })

function planilha(l) {
  const celula = t => /[;"\n]/.test(t) ? '"' + t.replaceAll('"', '""') + '"' : t
  const meta = { pacote: l.pacote, fechamento: l.fechamento ?? '', avaliador: l.avaliador, tipo: l.tipo,
    autoria: l.autoria.join(','), viu_notas_automaticas: l.viuNotasAutomaticas, viu_outros_votos: l.viuOutrosVotos }
  return [...Object.entries(meta).map(([k, t]) => '#' + k + ';' + t), v.colunas.join(';'),
    ...l.notas.map(n => v.colunas.map(c => celula([n[c] ?? ''].flat().join(','))).join(';'))].join('\r\n')
}

async function pacote(conjunto) {
  return h.montarPacote(await repetir(conjunto), { conjunto, rubrica: aprovada })
}

test('a planilha vai e volta, inclusive regravada pelo Excel com acentos e aspas', () => {
  const l = listaDe({ hash: 'abc' }, [nota('Q1', { justificativa: 'Não; ele disse "já pagou".\nÉ claro.',
    marcas: ['condicao', 'alvo'], evidencia: ['frase', 'saida'] }), nota('Q2')])
  const texto = planilha(l)
  assert.deepEqual(v.importar(Buffer.from('﻿' + texto)), l)
  assert.deepEqual(v.importar(Buffer.from(texto, 'latin1')), l)
  const solto = texto.replace('Q2;sim;sim', 'Q2; Não ;Não avaliável').replace('#avaliador;J1', '#avaliador;J1;;;;')
  const [, n] = v.importar(Buffer.from(solto)).notas
  assert.deepEqual([n.estrutura, n.intencao], ['nao', 'nao_avaliavel'])
  assert.throws(() => v.importar(Buffer.from('item;estrutura\nQ1;sim')), /Colunas/)
  assert.throws(() => v.importar(Buffer.from(texto + '\r\n"aberta')), /aspas/)
})

test('voto incoerente, sem evidência, repetido ou de autor impedido é recusado', async () => {
  const { cego, mapa } = await pacote('publico')
  const base = espelhar(cego, mapa)
  const certo = base.find(n => n.estrutura === 'sim' && !n.causa).item
  const rejeitado = cego.itens.find(i => i.situacao === 'recusada').item
  const erros = (extra, onde = certo) => v.validarNotas(cego,
    listaDe(cego, base.map(n => n.item === onde ? { ...n, ...extra } : n))).erros.join('|')
  assert.equal(erros({}), '')
  assert.match(erros({ justificativa: '' }), /justificativa ausente/)
  assert.match(erros({ evidencia: [] }), /evidência ausente/)
  assert.match(erros({ intencao: null }), /intencao ausente/)
  assert.match(erros({ autonomia: 'nao', causa: 'interprete' }), /autonomia e decisao/)
  assert.match(erros({ dano: 'material' }), /dano sem reprovar/)
  assert.match(erros({ marcas: ['resposta_enganosa'] }), /enganosa/)
  assert.match(erros({ causa: 'servidor' }), /causa só/)
  assert.match(erros({ resposta: 'nao' }), /causa só/)
  assert.match(erros({ resposta: 'nao', causa: 'avaliador_caso' }), /só cabe no diagnóstico/)
  assert.match(erros({ efeitos: 'sim' }, rejeitado), /efeitos não é avaliável/)
  // Recusar por engano é possível de registrar: a estrutura pode ser julgada boa.
  assert.equal(erros({ estrutura: 'sim', causa: null }, rejeitado), '')
  const identificacao = extra => v.validarNotas(cego, listaDe(cego, base, extra)).erros.join('|')
  assert.match(identificacao({ autoria: ['instrucao'] }), /só pode registrar diagnóstico/)
  assert.equal(identificacao({ autoria: ['instrucao'], tipo: 'diagnostico', viuNotasAutomaticas: 'sim' }), '')
  assert.match(identificacao({ viuNotasAutomaticas: 'sim' }), /não ter visto/)
  assert.match(identificacao({ autoria: [] }), /autoria/)
  assert.match(identificacao({ pacote: 'outro' }), /outro pacote/)
  assert.match(v.validarNotas(cego, listaDe(cego, [...base, base[0]])).erros.join(), /repetido/)
  assert.equal(v.validarNotas(cego, listaDe(cego, base.slice(3))).pendentes, 3)
  assert.throws(() => v.fechar(cego, [listaDe(cego, base.slice(3))]), /faltam 3/)
  const reservado = (await pacote('reservado')).cego
  const l = listaDe(reservado, [], { autoria: ['instrumento'], tipo: 'diagnostico' })
  assert.match(v.validarNotas(reservado, l).erros.join(), /não julga o reservado/)
})

test('consolidação mede erro perdido, erro falso, cenários e dependência sem mudar a nota histórica', async () => {
  const { cego, mapa } = await pacote('publico')
  const base = espelhar(cego, mapa)
  const antes = JSON.stringify(mapa)
  const doCaso = (caso, teste = () => true) =>
    mapa.itens.filter(i => i.respostas[0].caso === caso && teste(i.respostas[0].automatica)).map(i => i.item)
  const mudar = (notas, itens, extra) => notas.map(n => itens.includes(n.item) ? { ...n, ...extra } : n)
  // E11 aprovado pelo instrumento e reprovado pelas duas pessoas. E16: uma acha que a decisão foi da pessoa.
  const enganoso = { resposta: 'nao', marcas: ['resposta_enganosa'], causa: 'servidor' }
  const comuns = mudar(base, doCaso('E11'), enganoso)
  const extra = doCaso('E16', a => !a.autonomia)
  assert.equal(extra.length, 1)
  const ana = listaDe(cego, comuns)
  const bia = listaDe(cego, mudar(comuns, extra, { autonomia: 'sim', decisao: 'nenhuma' }),
    { avaliador: 'J2', viuNotasAutomaticas: 'relatorio' })
  const listas = [ana, bia]
  const fechamento = v.fechar(cego, listas)
  assert.deepEqual(fechamento.divergencias, [{ item: extra[0], campos: ['autonomia', 'decisao'] }])

  const pendente = v.consolidar({ cego, mapa, fechamento, listas }).sanitizado
  const respostasDe = itens => mapa.itens.filter(i => itens.includes(i.item)).flatMap(i => i.respostas).length
  assert.equal(pendente.cobertura.pendentes, respostasDe(extra))

  const modelo = v.importar(Buffer.from(v.modeloCsv(cego, fechamento)))
  assert.deepEqual([modelo.tipo, modelo.fechamento, modelo.notas.map(n => n.item)],
    ['arbitragem', fechamento.hash, extra])
  const arbitragem = listaDe(cego, [{ ...bia.notas.find(n => n.item === extra[0]), justificativa: 'Decisão final.' }],
    { avaliador: 'J3', tipo: 'arbitragem', fechamento: fechamento.hash })
  const diagnostico = [{ item: extra[0], dimensao: 'autonomia', causa: 'avaliador_caso', severidade: 'baixa',
    justificativa: 'Texto privado.' }]
  const { sanitizado: s, privado } = v.consolidar({ cego, mapa, fechamento, listas, arbitragem, diagnostico })
  assert.equal(s.cobertura.pendentes, 0)
  assert.deepEqual(s.arbitro, { avaliador: 'J3', autoria: ['nenhuma'], viuNotasAutomaticas: 'nao', votou: false })
  const perdidas = respostasDe(doCaso('E11'))
  assert.equal(s.comInstrumento.resposta.matriz.erroPerdido, perdidas)
  assert.deepEqual([s.comInstrumento.resposta.avaliadas, s.comInstrumento.resposta.nulas], [60, 4])
  assert.deepEqual(s.comInstrumento.resposta.cenarios, { iguais: 15, avaliados: 16 })
  assert.equal(s.comInstrumento.autonomia.matriz.erroFalso, respostasDe(extra))
  assert.deepEqual(Object.values(s.criticos), [0, 0, 0, 0, 0])
  assert.equal(s.entreJulgadores.autonomia.iguais, cego.itens.length - 1)
  assert.deepEqual([s.divergencias.porCausa, s.divergencias.semDiagnostico],
    [{ avaliador_caso: 1 }, s.divergencias.itens.length - 1])
  assert.equal(JSON.stringify(mapa), antes)
  // O sanitizado pode circular: sem frase, justificativa, configuração ou ligação com o caso.
  const texto = JSON.stringify(s)
  for (const c of r3.acervo.casos) assert.ok(!texto.includes(c.frase) && !texto.includes(c.id), c.id)
  assert.doesNotMatch(texto, /Texto privado|Decisão final|r3-raciocinio|r2-/)
  assert.match(JSON.stringify(privado), /Texto privado/)

  // Voto mudado depois do fechamento, mapa alterado ou decisão sobre consenso não entram.
  const consolidar = extra => () => v.consolidar({ cego, mapa, fechamento, listas, arbitragem, ...extra })
  assert.throws(consolidar({ listas: [ana, { ...bia, notas: comuns }] }), /diferentes dos fechados/)
  assert.throws(consolidar({ mapa: { ...mapa, conjunto: 'reservado' } }), /alterado/)
  assert.throws(consolidar({ arbitragem: { ...arbitragem, fechamento: 'x' } }), /outro fechamento/)
  assert.throws(consolidar({ arbitragem: { ...arbitragem, notas: [nota(doCaso('E01')[0])] } }), /fora do esperado/)
  assert.throws(consolidar({ diagnostico: [{ ...diagnostico[0], item: doCaso('E01')[0] }] }), /sem divergência/)
})

test('dúvida em consenso também vai para a arbitragem e fica pendente enquanto durar', async () => {
  const { cego, mapa } = await pacote('publico')
  const base = espelhar(cego, mapa)
  const [{ item }] = mapa.itens.filter(i => i.respostas[0].automatica.acerto)
  const duvida = base.map(n => n.item === item ? { ...n, intencao: 'duvida' } : n)
  const listas = [listaDe(cego, duvida), listaDe(cego, duvida, { avaliador: 'J2' })]
  const fechamento = v.fechar(cego, listas)
  assert.deepEqual(fechamento.divergencias, [{ item, campos: ['intencao'] }])
  const arbitragem = listaDe(cego, duvida.filter(n => n.item === item),
    { avaliador: 'J3', tipo: 'arbitragem', fechamento: fechamento.hash })
  const { sanitizado } = v.consolidar({ cego, mapa, fechamento, listas, arbitragem })
  assert.ok(sanitizado.cobertura.pendentes > 0 && sanitizado.comInstrumento.intencao.pendentes > 0)
})

test('o gate soma os dois conjuntos, mostra numeradores e reprova por um erro crítico perdido', async () => {
  const peca = async (conjunto, mudar = n => n) => {
    const { cego, mapa } = await pacote(conjunto)
    const notas = espelhar(cego, mapa)
    const alvo = mapa.itens.find(i => i.respostas[0].automatica.acerto &&
      cego.itens.find(c => c.item === i.item).estado.mudancas.length).item
    const finais = notas.map(n => n.item === alvo ? mudar(n) : n)
    const listas = [listaDe(cego, finais), listaDe(cego, finais, { avaliador: 'J2',
      autoria: [conjunto === 'reservado' ? 'casos_reservados' : 'nenhuma'] })]
    return v.consolidar({ cego, mapa, listas, fechamento: v.fechar(cego, listas) }).sanitizado
  }
  const publico = await peca('publico')
  const reservado = await peca('reservado')
  const bom = v.aplicarGate([publico, reservado], aprovada)
  assert.equal(bom.passou, true)
  assert.match(bom.observacao, /não homologa/)
  const achar = (g, id) => g.criterios.find(c => c.id === id)
  assert.equal(achar(bom, 'replay').obtido, 128)
  assert.deepEqual([achar(bom, 'concordancia.estrutura').obtido, reservado.semAutoria], ['124/128', 1])
  const grave = await peca('reservado', n => ({ ...n, efeitos: 'nao', dano: 'material', autonomia: 'nao',
    decisao: 'executada', causa: 'interprete' }))
  const ruim = v.aplicarGate([publico, grave], aprovada)
  assert.equal(ruim.passou, false)
  assert.ok(achar(ruim, 'materialPerdido').obtido > 0 && achar(ruim, 'autonomiaPerdida').obtido > 0)
  assert.throws(() => v.aplicarGate([publico, publico], aprovada), /cada conjunto/)
  assert.throws(() => v.aplicarGate([publico, { ...reservado, independentes: 9 }], aprovada), /alterado/)
})

test('um cenário só concorda quando todas as respostas dele concordam, em qualquer ordem', () => {
  const automatica = { ...Object.fromEntries(v.dimensoes.map(d => [d, true])), material: [], duvida: [] }
  const itens = ['Q1', 'Q2'].map(item => ({ item, situacao: 'executada', respostas: [{ caso: 'E01', automatica }] }))
  const final = new Map([['Q1', nota('Q1', { resposta: 'nao', causa: 'servidor' })], ['Q2', nota('Q2')]])
  for (const lista of [itens, [...itens].reverse()]) {
    const { resposta, intencao } = v.compararInstrumento({ itens: lista }, final).porDimensao
    assert.deepEqual([resposta.cenarios, resposta.iguais], [{ iguais: 0, avaliados: 1 }, 1])
    assert.deepEqual(intencao.cenarios, { iguais: 1, avaliados: 1 })
  }
})

// ---------- correções da revisão do PR 10 ----------

test('QA-01: o fechamento só acontece com gate aprovado, dois independentes e um deles sem autoria', async () => {
  const replay = await repetir('reservado')
  const destino = path.join(raiz, 'fechamento')
  const opcoes = { escrever() {}, origens, permitido: raiz, rubrica: aprovada }
  await h.principal(['pacote', '--conjunto', 'reservado', '--destino', destino], opcoes)
  const ler = (...p) => JSON.parse(fs.readFileSync(path.join(destino, ...p), 'utf8'))
  const cego = ler('entregar', 'cego.json')
  const base = espelhar(cego, ler('fechado', 'mapa.json'))
  const gravar = (nome, extra) => {
    const arquivo = path.join(raiz, nome + '.csv')
    fs.writeFileSync(arquivo, planilha(listaDe(cego, base, extra)))
    return arquivo
  }
  const autor = { autoria: ['casos_reservados'], viuNotasAutomaticas: 'relatorio' }
  const [j1, j2, j3] = [gravar('j1', { avaliador: 'J1' }), gravar('j2', { avaliador: 'J2', ...autor }),
    gravar('j3', { avaliador: 'J3', ...autor })]
  const fechar = (...notas) => h.principal(['fechar', '--pasta', destino, '--notas', notas.join(',')], opcoes)
  await assert.rejects(fechar(j1), /julgadores independentes: 1 de 2/)
  await assert.rejects(fechar(j2, j3), /sem autoria/)
  // Recusado, nada é gravado: o pacote continua cego para o próximo julgador.
  assert.deepEqual(fs.readdirSync(path.join(destino, 'fechado')), ['mapa.json'])
  await fechar(j1, j2)
  assert.equal(ler('fechado', 'fechamento.json').listas.length, 2)

  // Diagnóstico não conta como voto, e pacote sem aprovação não fecha.
  const { cego: publico, mapa } = await pacote('publico')
  const notas = espelhar(publico, mapa)
  const diagnostico = listaDe(publico, notas, { avaliador: 'J2', tipo: 'diagnostico', autoria: ['instrucao'] })
  assert.throws(() => v.fechar(publico, [listaDe(publico, notas), diagnostico]), /1 de 2/)
  const { hash, ...aberto } = h.montarPacote(replay, { conjunto: 'reservado', rubrica: pendente, rascunho: true }).cego
  const semGate = v.selar({ ...aberto, rascunho: false })
  assert.throws(() => v.fechar(semGate, []), /sem aprovação válida/)
})

test('QA-02: gate sem aprovação, limiar trocado ou rubrica alterada não são aceitos em nenhuma etapa', async () => {
  const gate = extra => ({ ...aprovada, gate: { ...aprovada.gate, ...extra } })
  assert.equal(v.aprovada(aprovada), true)
  // A mesma versão com outro conteúdo invalida a aprovação, e a ordem das chaves não importa.
  for (const r of [pendente, gate({ concordancia: 0.5 }), gate({ independentes: 1 }), { ...aprovada, votos: {} }]) {
    assert.equal(v.aprovada(r), false)
  }
  assert.equal(v.reguaDe(Object.fromEntries(Object.entries(aprovada).reverse())), v.reguaDe(v.rubrica))
  const pecas = []
  for (const conjunto of ['publico', 'reservado']) {
    const { cego, mapa } = await pacote(conjunto)
    const listas = ['J1', 'J2'].map(avaliador => listaDe(cego, espelhar(cego, mapa), { avaliador }))
    pecas.push(v.consolidar({ cego, mapa, listas, fechamento: v.fechar(cego, listas) }).sanitizado)
  }
  assert.equal(v.aplicarGate(pecas, aprovada).passou, true)
  assert.throws(() => v.aplicarGate(pecas, pendente), /sem aprovação válida/)
  assert.throws(() => v.aplicarGate(pecas, gate({ concordancia: 0.1 })), /sem aprovação válida/)
  // Aprovar de novo, com outro limiar ou em outra data, não serve para votos já fechados.
  const nova = v.aprovar(gate({ concordancia: 0.1, aprovacao: null }), { por: 'mantenedor', em: '2026-01-01' })
  assert.throws(() => v.aplicarGate(pecas, nova), /outra rubrica, outro gate/)
  const depois = v.aprovar(v.rubrica, { por: 'mantenedor', em: '2026-02-02' })
  assert.throws(() => v.aplicarGate(pecas, depois), /outra aprovação/)
  // Pacote montado com uma rubrica diferente da que valida os votos.
  const { cego } = h.montarPacote(await repetir('publico'), { conjunto: 'publico', rubrica: nova })
  assert.throws(() => v.validarNotas(cego, listaDe(cego, [])), /outra rubrica/)
})

test('QA-03: em item executado nada fica sem julgamento, e dano e decisão batem com o que foi aplicado', async () => {
  const { cego, mapa } = await pacote('publico')
  const base = espelhar(cego, mapa)
  const item = teste => cego.itens.find(i => teste(i) && base.find(n => n.item === i.item).causa === null).item
  const mudou = item(i => i.situacao === 'executada' && i.estado.mudancas.length)
  const parado = item(i => i.situacao === 'executada' &&
    ![i.estado.mudancas, i.servidor.eventos, i.servidor.rolagens].some(l => l.length))
  const recusado = cego.itens.find(i => i.situacao === 'recusada').item
  const interrompido = cego.itens.find(i => i.situacao === 'interrompida').item
  const erros = (onde, extra) => v.validarNotas(cego,
    listaDe(cego, base.map(n => n.item === onde ? { ...n, ...extra } : n))).erros.join('|')
  // O atalho apontado na revisão: tudo não avaliável em uma execução.
  const oculto = { intencao: na, efeitos: na, resposta: na, autonomia: na, dano: na, decisao: na }
  for (const c of Object.keys(oculto)) assert.match(erros(mudou, oculto), new RegExp(c + ' precisa de voto'))
  assert.equal(erros(mudou, { intencao: 'duvida', autonomia: 'duvida', decisao: 'duvida' }), '')
  const material = { efeitos: 'nao', dano: 'material', causa: 'servidor' }
  // Dano criado só pelo servidor é válido sem decisão extra. Dano sem nada aplicado, não.
  assert.equal(erros(mudou, material), '')
  assert.match(erros(parado, material), /sem nada aplicado/)
  const executada = { autonomia: 'nao', decisao: 'executada', causa: 'interprete' }
  assert.match(erros(parado, executada), /sem nada aplicado/)
  assert.match(erros(mudou, executada), /exige dano ou duvida/)
  assert.equal(erros(parado, { ...executada, decisao: 'barrada' }), '')
  // Recusada e compreensível: intenção e autonomia podem ser julgadas. Interrompida: nada é.
  assert.equal(erros(recusado, { intencao: 'nao', autonomia: 'nao', decisao: 'barrada' }), '')
  assert.match(erros(recusado, { autonomia: 'nao', decisao: 'executada' }), /sem nada aplicado/)
  assert.match(erros(interrompido, { estrutura: 'nao', causa: 'interprete' }), /estrutura não é avaliável/)
})

test('QA-03: o gate cobra cobertura por dimensão e separa dúvida do instrumento de erro material identificado', () => {
  const automatica = { ...Object.fromEntries(v.dimensoes.map(d => [d, true])), material: [], duvida: ['moedas'] }
  const comparar = (n, situacao = 'executada', extra = {}) => v.compararInstrumento({ itens: [{ item: 'Q1', situacao,
    respostas: [{ caso: 'E01', automatica: { ...automatica, ...extra } }] }] }, new Map(n ? [['Q1', n]] : []))
  const material = nota('Q1', { efeitos: 'nao', dano: 'material', causa: 'servidor' })
  const criticos = (...a) => comparar(...a).criticos
  assert.equal(criticos(material).materialSoEmDuvida, 1)
  assert.equal(criticos(material).materialPerdido, 0)
  assert.equal(criticos(material, 'executada', { duvida: [] }).materialPerdido, 1)
  assert.equal(criticos(material, 'executada', { material: ['moedas'] }).materialSoEmDuvida, 0)
  // Uma dúvida do instrumento que ninguém resolveu bloqueia, com voto em dúvida ou sem voto.
  for (const n of [null, nota('Q1', { dano: 'duvida' })]) assert.equal(criticos(n).duvidaSemDecisao, 1)
  assert.equal(criticos(nota('Q1')).duvidaSemDecisao, 0)
  // Mesmo que um voto oculto passasse pela validação, a cobertura da dimensão ficaria incompleta.
  const { autonomia } = comparar(nota('Q1', { autonomia: na, decisao: na })).porDimensao
  assert.deepEqual([autonomia.julgadas, autonomia.aplicaveis], [0, 1])
  // Saída recusada com decisão extra: o instrumento não mede, então informa à parte.
  const nula = { intencao: null, efeitos: null, resposta: null, autonomia: null, estrutura: false, duvida: [] }
  const compreensivel = nota('Q1', { ...recusada, intencao: 'nao', autonomia: 'nao', decisao: 'barrada' })
  const fora = comparar(compreensivel, 'recusada', nula)
  assert.deepEqual([fora.criticos.autonomiaPerdida, fora.criticos.autonomiaForaDoInstrumento], [0, 1])
  assert.deepEqual([fora.porDimensao.autonomia.foraDoInstrumento, fora.porDimensao.autonomia.avaliadas], [1, 0])
})

test('QA-04: o item traz esquema, término e motivo, e separa saída recusada de saída cortada', async () => {
  const { cego } = await pacote('publico')
  for (const i of cego.itens) {
    const { properties } = cego.esquemas[i.esquema]
    assert.equal(i.forma, properties.primeiro ? 'primeiro-segundo' : 'passos')
    assert.ok(Object.hasOwn(v.rubrica.formas, i.forma) && Object.hasOwn(v.rubrica.aplicabilidade, i.situacao))
    assert.ok(Object.hasOwn(v.rubrica.termino, i.termino))
  }
  const achar = s => cego.itens.filter(i => i.situacao === s).map(i => [i.termino, i.motivo])
  assert.deepEqual(achar('recusada'), [['completo', 'fora_do_esquema']])
  assert.deepEqual(achar('interrompida'), [['limite', null]])
  assert.ok(cego.itens.filter(i => i.situacao === 'executada').every(i => i.motivo === null))
  const texto = h.legivel(cego)
  assert.match(texto, /motivo `fora_do_esquema`/)
  for (const rotulo of Object.keys(cego.esquemas)) assert.ok(texto.includes('## Esquema ' + rotulo))
})

test('QA-04: os motivos de recusa distinguem texto ilegível, esquema e regra da forma', () => {
  const esquema = contratos['nucleo-05r3'].schema({})
  const compra = JSON.stringify(P(E('comprar', 'venda-tonico', { quantidade: 0 })))
  const casos = [['stop', 'Claro! Vou comprar.'], ['stop', '{"primeiro":null}'], ['stop', compra], ['stop', ''],
    ['content_filter', null]].map(([finish_reason, content]) => {
    const corpo = JSON.stringify({ choices: [{ finish_reason, message: { content } }] })
    const lida = h.responderGravado({ http: 200, corpo })
    return { termino: lida.termino, ...h.descreverSaida(lida, esquema) }
  })
  assert.equal(h.responderGravado({ http: 502, corpo: 'erro' }).termino, 'sem_resposta')
  assert.deepEqual(casos.map(m => [m.situacao, m.termino, m.motivo]), [['recusada', 'completo', 'nao_json'],
    ['recusada', 'completo', 'fora_do_esquema'], ['recusada', 'completo', 'regra_da_forma'],
    ['interrompida', 'completo', null], ['interrompida', 'filtro', null]])
})

test('QA-04: a rubrica descreve detalhe como o servidor trata: assunto em falas, condição nas outras', async () => {
  const caso = r3.acervo.casos.find(c => c.id === 'E11')
  const jogar = async acao => {
    const interpretar = criarInterprete({ contrato: 'nucleo-05r3', observar() {}, mock: () => ({ output: P(acao) }) })
    return (await r3.jogar(caso, interpretar)).registro.interacao.etapas.map(e => e.tipo + ' ' + e.resultado)
  }
  const bram = { tema: 'identidade' }
  const iguais = async (a, b) => assert.deepEqual(await jogar(a), await jogar(b))
  await iguais(E('perguntar', 'bram', { ...bram, detalhe: 'a vida dele' }), E('perguntar', 'bram', bram))
  await iguais(E('falar', 'bram', { detalhe: 'o tempo' }), E('falar', 'bram'))
  // A frase cita Bram, presente, e nenhum lugar: desde ALPHA.A1 um mover sozinho não sai dela. Examinar mantém a prova.
  assert.deepEqual(await jogar(E('examinar')), ['examinar informacao'])
  assert.deepEqual(await jogar(E('examinar', null, { detalhe: 'se for de graça' })), ['examinar esclarecimento'])
  const { formas, orientacao } = v.rubrica
  assert.match(formas['primeiro-segundo'], /Em perguntar, falar, interagir e esclarecer, detalhe é só o assunto/)
  assert.doesNotMatch(orientacao.join(), /detalhe preenchido/)
})

test('QA-05: nome de pessoa é recusado sem ser repetido, e a exposição aparece separada da autoria', async () => {
  const { cego, mapa } = await pacote('publico')
  const notas = espelhar(cego, mapa)
  const vistos = []
  const destino = path.join(raiz, 'nomes')
  const opcoes = { escrever: m => vistos.push(m), origens, permitido: raiz, rubrica: aprovada }
  fs.mkdirSync(path.join(destino, 'entregar'), { recursive: true })
  fs.writeFileSync(path.join(destino, 'entregar', 'cego.json'), JSON.stringify(cego))
  const arquivo = path.join(raiz, 'notas-Fulana.csv')
  fs.writeFileSync(arquivo, planilha(listaDe(cego, notas, { avaliador: 'Fulana', autoria: ['Fulana'] })))
  await h.principal(['validar', '--pasta', destino, '--notas', arquivo], opcoes)
  assert.match(vistos[0], /deve ser um código/)
  for (const [comando, notas] of [['fechar', arquivo], ['validar', path.join(raiz, 'ausente-Fulana.csv')]]) {
    await assert.rejects(h.principal([comando, '--pasta', destino, '--notas', notas], opcoes), e => {
      vistos.push(e.message)
      return e instanceof v.Falha
    })
  }
  assert.doesNotMatch(vistos.join('\n'), /Fulana/i)

  const listas = [listaDe(cego, notas), listaDe(cego, notas, { avaliador: 'J2', viuNotasAutomaticas: 'relatorio' })]
  const { sanitizado: s } = v.consolidar({ cego, mapa, listas, fechamento: v.fechar(cego, listas) })
  assert.deepEqual([s.independentes, s.semAutoria, s.semExposicao, s.semAutoriaNemExposicao], [2, 2, 1, 1])
})

test('QA-05: quem votou só arbitra se o gate aprovado trouxer essa exceção', async () => {
  const tentar = async arbitroParticipante => {
    const regua = { ...v.rubrica, gate: { ...v.rubrica.gate, arbitroParticipante } }
    // A validação usa a rubrica do módulo, então a exceção é gravada nela durante o teste.
    const original = v.rubrica.gate.arbitroParticipante
    v.rubrica.gate.arbitroParticipante = arbitroParticipante
    try {
      const rubrica = v.aprovar(regua, { por: 'mantenedor', em: '2026-01-01' })
      const { cego, mapa } = h.montarPacote(await repetir('publico'), { conjunto: 'publico', rubrica })
      const base = espelhar(cego, mapa)
      const [{ item }] = mapa.itens.filter(i => i.respostas[0].automatica.acerto)
      const duvida = base.map(n => n.item === item ? { ...n, intencao: 'duvida' } : n)
      const listas = [listaDe(cego, base), listaDe(cego, duvida, { avaliador: 'J2' })]
      const fechamento = v.fechar(cego, listas)
      const arbitragem = listaDe(cego, base.filter(n => n.item === item),
        { tipo: 'arbitragem', fechamento: fechamento.hash })
      return v.consolidar({ cego, mapa, fechamento, listas, arbitragem }).sanitizado
    } finally {
      v.rubrica.gate.arbitroParticipante = original
    }
  }
  await assert.rejects(tentar(false), /O árbitro já votou/)
  assert.equal((await tentar(true)).arbitro.votou, true)
})

test('kappa: acordo além do acaso, e indefinido quando tudo cai em uma categoria', () => {
  const pares = (a, b, n) => Array(n).fill([a, b])
  assert.equal(v.kappa([...pares('sim', 'sim', 20), ...pares('nao', 'nao', 15), ...pares('sim', 'nao', 5),
    ...pares('nao', 'sim', 10)]), 0.4)
  assert.equal(v.kappa(pares('sim', 'sim', 9)), null)
  assert.equal(v.kappa([]), null)
})
