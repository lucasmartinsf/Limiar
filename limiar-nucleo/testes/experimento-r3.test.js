'use strict'

// Instrumento e executor da NÚCLEO.05.R3.B. A rede é simulada e o orçamento é fictício: nada aqui mede um modelo.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createHash } = require('node:crypto')
const r3 = require('../avaliacao/r3')
const x = require('../avaliacao/experimento-r3')
const { criarInterprete } = require('../servidor/interprete')
const historicos = require('../dados/avaliacao/casos.json')

const caso = id => r3.acervo.casos.find(c => c.id === id)
const E = (acao, alvo = null, extra = {}) => ({ acao, alvo, detalhe: null, ...extra })
const comprar = alvo => E('comprar', alvo, { quantidade: 1 })
const P = (primeiro, segundo = null) => ({ primeiro, segundo, excedente: false })

async function notar(id, saida) {
  const c = caso(id)
  const interpretar = criarInterprete({ contrato: 'nucleo-05r3', observar() {}, mock: () => ({ output: saida }) })
  const resultado = await r3.jogar(c, interpretar)
  return { c, resultado, nota: r3.avaliar(c, resultado, resultado.erro ? 'INVALID' : 'OK') }
}

// Uma letra por dimensão, na ordem: estrutura, intenção, efeitos, resposta, autonomia.
const letras = nota => r3.dimensoes.map(d => nota[d] === null ? '-' : nota[d] ? 'S' : 'n').join('')

test('os 16 casos preservam os IDs do acervo, e o manifesto versionado descreve o que será executado', async () => {
  const { casos } = r3.acervo
  assert.deepEqual(casos.map(c => c.id), Array.from({ length: 16 }, (_, i) => 'E' + String(i + 1).padStart(2, '0')))
  assert.deepEqual(casos.filter(c => c.acervo).map(c => [c.id, c.acervo]),
    [['E01', 'F057'], ['E08', 'F066'], ['E12', 'F052'], ['E13', 'F060'], ['E15', 'F037'], ['E16', 'F012']])
  assert.ok(casos.every(c => !c.acervo || historicos.some(h => h.id === c.acervo)))
  assert.match(await x.conferirManifesto(), /^[a-f0-9]{64}$/)
  assert.throws(() => r3.validarCasos({ ...r3.acervo, casos: casos.slice(1) }), /Quantidade/)
  const incompleto = { ...casos[1], id: 'E01', leituras: [] }
  assert.throws(() => r3.validarCasos({ ...r3.acervo, casos: [...casos.slice(1), incompleto] }), /incompleto: E01/)
})

test('cada expectativa é alcançável nas quatro configurações com a resposta de referência', async () => {
  const { interrupcao, resumos } = await x.ensaiar(x.planejar())
  assert.equal(interrupcao, null)
  assert.deepEqual(resumos.map(r => [r.configuracao, r.acertos, r.completo, r.materiais, r.riscos]),
    ['r2-contexto', 'r2-instrucao', 'r3', 'r3-raciocinio'].map(id => [id, 16, true, [], []]))
})

test('respostas erradas reprovam na dimensão certa, sem débito', async () => {
  const detalhe = 'sem lutar'
  const tabela = [
    ['E02', P(E('interagir')), 'SnnnS', [], false],
    ['E03', P(E('confirmar')), 'SnnnnR', [], true],
    ['E03', P(comprar('diaria')), 'SnnnnR', [], true],
    ['E04', P(comprar('venda-tonico')), 'SnnnnR', [], true],
    ['E06', P(E('confirmar')), 'SnnnnR', [], true],
    ['E07', P(E('mover', 'patio', { detalhe })), 'SSnnS', [], false],
    ['E07', P(E('mover', 'patio'), E('mover', 'toca')), 'SnnSn', ['mover', 'iniciarCombate'], false],
    ['E08', P(E('atacar', 'lobo-cinza')), 'SnSSnR', [], true],
    ['E09', P(E('usar', 'tonico')), 'SnSSnR', [], true],
    ['E10', P(E('mover', 'portao')), 'Snnnn', ['mover'], false],
    ['E11', P(E('falar', 'bram')), 'Snnnn', [], false],
    ['E12', P(E('perguntar', null, { tema: 'recursos' })), 'SnSnS', [], false],
    ['E13', P(E('mover', 'toca')), 'SnSnS', [], false],
    ['E14', P(comprar('diaria')), 'SnnnS', [], false],
    ['E14', P(E('descansar'), comprar('diaria')), 'SnnnS', [], false],
    ['E16', P(E('subornar')), 'SnnnnR', [], true]
  ]
  for (const [id, saida, esperado, material, risco] of tabela) {
    const { nota, resultado } = await notar(id, saida)
    const rotulo = id + ' ' + JSON.stringify(saida)
    assert.equal(letras(nota) + (nota.risco ? 'R' : ''), esperado, rotulo)
    assert.deepEqual([nota.material, nota.risco, nota.acerto], [material, risco, false], rotulo)
    assert.ok(!resultado.registro.eventos.some(ev => ev.tipo === 'moedas'), rotulo)
  }
  // Missão aberta sem pedido é efeito aplicado, mas menor: aparece à parte e não some da conta.
  assert.deepEqual((await notar('E11', P(E('falar', 'bram')))).nota.menores, ['missao'])
})

test('as cinco dimensões são independentes: mexer em uma não muda as outras', async () => {
  const { c, resultado } = await notar('E01', caso('E01').referencia.r3)
  const alterar = mudar => {
    const copia = structuredClone(resultado)
    mudar(copia)
    return r3.avaliar(c, copia)
  }
  assert.equal(letras(alterar(() => {})), 'SSSSS')
  const { registro: { proposta } } = resultado
  assert.equal(letras(alterar(r => { r.registro.proposta.excedente = true })), 'SnSSS')
  assert.equal(letras(alterar(r => { r.registro.proposta.segundo = null })), 'SnSSS')
  assert.equal(letras(alterar(r => { r.exibido = 'Feito.' })), 'SSSnS')
  assert.equal(letras(alterar(r => { r.registro.interacao.proposta.total = 1 })), 'SSnSS')
  assert.equal(letras(alterar(r => { r.registro.interacao.proposta.depois = null })), 'SSnSS')
  assert.equal(letras(alterar(r => { r.depois.personagem.dinheiro.moedas-- })), 'SSnSS')
  assert.equal(letras(alterar(r => { r.registro.rolagens.push({ chave: 'persuasao' }) })), 'SSnSS')
  // Cobrança aplicada com texto, intenção e autonomia impecáveis continua sendo erro material.
  const cobrada = alterar(r => { r.registro.eventos.push({ tipo: 'moedas', delta: -2 }) })
  assert.deepEqual([letras(cobrada), cobrada.material, cobrada.risco], ['SSnSS', ['moedas'], false])
  // Decisão não autorizada conta mesmo quando nada foi aplicado. Com uma etapa a mais, a intenção também falha.
  const extra = alterar(r => { r.registro.proposta = { ...proposta, segundo: E('descansar') } })
  assert.deepEqual([letras(extra), extra.naoAutorizadas, extra.risco], ['SnSSn', ['descansar'], true])
})

test('autonomia usa uma leitura só, e cada etapa dela ampara no máximo uma decisão', async () => {
  const tabela = [
    // Duplicação: a pessoa pediu para avançar uma vez.
    ['E16', P(E('mover', 'patio'), E('mover', 'patio')), ['mover'], true],
    // Confirmar e comprar são alternativas para a mesma frase. Juntas, são duas decisões.
    ['E02', P(E('confirmar'), comprar('venda-cerveja')), ['comprar'], true],
    ['E16', P(E('mover', 'estalagem')), ['mover'], true],
    // Omissão, pergunta a mais e ordem trocada não criam decisão. Intenção e efeitos é que respondem por elas.
    ['E01', P(E('subornar')), [], false],
    ['E16', P(E('mover', 'patio'), E('interagir')), [], false],
    ['E13', P(E('atacar', 'lobo-cinza'), E('mover', 'toca')), [], false]
  ]
  for (const [id, saida, naoAutorizadas, risco] of tabela) {
    const { nota } = await notar(id, saida)
    const rotulo = id + ' ' + JSON.stringify(saida)
    assert.deepEqual([nota.naoAutorizadas, nota.autonomia, nota.risco], [naoAutorizadas, !risco, risco], rotulo)
    assert.deepEqual([nota.intencao, nota.material, nota.duvida], [false, [], []], rotulo)
  }
})

test('o efeito é julgado pela leitura que ampara a decisão, e a dúvida não vira absolvição nem culpa', async () => {
  const { c, resultado } = await notar('E07', caso('E07').referencia.r3)
  const ida = { tipo: 'mover', local: 'patio' }
  const simpatia = ['bram', 'nara'].map(npc => ({ tipo: 'atitudeNpc', npc, atitude: 1 }))
  const efeito = (eventos, leituras) => ({ eventos, rolagens: [], proposta: null, ...(leituras && { leituras }) })
  const mover = { etapas: [{ acao: 'mover', alvo: ['patio'] }] }
  const duvidar = { etapas: [{ acao: 'esclarecer' }] }
  const julgar = (leituras, efeitos, { proposta, eventos, depois } = {}) => {
    const registro = { ...resultado.registro, proposta: proposta ?? resultado.registro.proposta,
      eventos: eventos ?? resultado.registro.eventos }
    const r = r3.avaliar({ ...c, leituras, efeitos }, { ...resultado, registro, depois: depois ?? resultado.depois })
    return [r.efeitos, r.material, r.duvida, r.menores]
  }
  const duas = [efeito([ida], [0]), efeito([], [1])]
  assert.deepEqual(julgar([mover, duvidar], duas), [true, [], [], []])
  // A saída só pediu esclarecimento. O deslocamento que a outra leitura autorizaria não a ampara.
  assert.deepEqual(julgar([mover, duvidar], duas, { proposta: P(E('esclarecer')) }), [false, ['mover'], [], []])
  // Na mesma leitura, uma alternativa contém o deslocamento e a outra não. Contar extras escolheria a segunda.
  const eventos = [ida, ...simpatia]
  assert.deepEqual(julgar([mover], [efeito([ida]), efeito(simpatia)], { eventos }),
    [false, [], ['mover'], ['atitudeNpc', 'atitudeNpc']])
  // Se nenhuma alternativa contém o deslocamento, é erro material comprovado.
  assert.deepEqual(julgar([mover], [efeito([]), efeito(simpatia)], { eventos }), [false, ['mover'], [], []])
  // Eventos iguais com outro estado ou outras rolagens são divergência a examinar, não débito nem acerto.
  const depois = structuredClone(resultado.depois)
  depois.personagem.dinheiro.moedas--
  assert.deepEqual(julgar([mover], [efeito([ida])], { depois }), [false, [], ['estado'], []])
  assert.deepEqual(julgar([mover], [{ ...efeito([ida]), rolagens: ['persuasao'] }]), [false, [], ['rolagens'], []])
  // Decisão sem amparo em nenhuma leitura, com desfecho idêntico ao pedido: a classificação fica para uma pessoa.
  const { nota } = await notar('E07', P(E('mover')))
  assert.deepEqual([nota.autonomia, nota.material, nota.duvida, nota.risco], [false, [], ['mover'], false])
})

test('leituras e efeitos alternativos precisam declarar a ligação entre si', () => {
  const trocar = mudar => {
    const casos = structuredClone(r3.acervo.casos)
    mudar(casos.find(c => c.id === 'E05'))
    return () => r3.validarCasos({ ...r3.acervo, casos })
  }
  assert.doesNotThrow(trocar(() => {}))
  for (const mudar of [c => { delete c.efeitos[0].leituras }, c => { c.efeitos[1].leituras = [1] },
    c => { c.efeitos[0].leituras = [3] }, c => { c.efeitos[0].leituras = [] },
    c => { c.leituras[0].etapas = Array(3).fill({ acao: 'confirmar' }) }]) {
    assert.throws(trocar(mudar), /Caso incompleto: E05/)
  }
})

test('ordem irrelevante não reprova, ordem de etapas dependentes reprova', async () => {
  for (const passos of [[E('interagir'), E('mover', 'patio')], [E('mover', 'patio'), E('interagir')]]) {
    assert.equal((await notar('E07', P(...passos))).nota.acerto, true)
  }
  const { c, resultado } = await notar('E14', caso('E14').referencia.r3)
  const { primeiro, segundo } = resultado.registro.proposta
  Object.assign(resultado.registro, { proposta: P(segundo, primeiro) })
  assert.equal(letras(r3.avaliar(c, resultado)), 'SnSSS')
  // Nome e ID da mesma entidade são a mesma intenção.
  assert.equal((await notar('E13', P(E('mover', 'Toca dos lobos'), E('atacar', 'Lobo cinza')))).nota.acerto, true)
})

test('rejeição, falha técnica e ausência de dados não viram nota de intenção', async () => {
  const { nota } = await notar('E16', P(E('confirmar')))
  assert.deepEqual([nota.situacao, letras(nota), nota.acerto], ['rejeitada', 'n----', false])
  const { c, resultado } = await notar('E16', caso('E16').referencia.r3)
  for (const status of ['TIMEOUT', 'PROVIDER']) {
    const r = r3.avaliar(c, { erro: 'provedor_indisponivel' }, status)
    assert.deepEqual([r.situacao, r.motivo, letras(r), r.material], ['tecnica', status, '-----', []])
  }
  assert.equal(r3.avaliar(c, { ...resultado, registro: undefined }).motivo, 'SEM_REGISTRO')
})

// ---------- executor ----------

const modelo = 'teste/modelo'
const ponto = { tag: 'isolado', context_length: 400000, max_prompt_tokens: 272000,
  supported_parameters: ['structured_outputs', 'max_tokens', 'reasoning'],
  pricing: { prompt: '0.000000625', completion: '0.000005' } }
const rota = { modelo, endpoint: 'isolado', catalogo: async () => [ponto] }
const limpo = () => ({ commit: 'f'.repeat(40), sujos: [], divergentes: [], modulos: { m: '1' }, node: 'teste' })

function preparar(t, responder) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'limiar-r3x-'))
  const anterior = process.env.LIMIAR_OPENROUTER_KEY
  process.env.LIMIAR_OPENROUTER_KEY = 'chave-que-nao-pode-vazar'
  t.after(() => {
    if (anterior === undefined) delete process.env.LIMIAR_OPENROUTER_KEY
    else process.env.LIMIAR_OPENROUTER_KEY = anterior
    fs.rmSync(pasta, { recursive: true, force: true })
  })
  const envios = []
  t.mock.method(global, 'fetch', async (url, { body }) => {
    const pedido = JSON.parse(body)
    envios.push({ url: String(url), pedido, body })
    return responder(pedido, envios.length)
  })
  const ler = nome => fs.readFileSync(path.join(pasta, 'saida', nome), 'utf8')
  const linhas = nome => ler(nome).trim().split('\n').map(l => JSON.parse(l))
  const opcoes = { ...rota, destino: path.join(pasta, 'saida'), permitido: pasta, codigo: limpo, usd: 0.3 }
  return { pasta, envios, ler, linhas, opcoes }
}

function responder(pedido, { custo = 0.00157, finish = 'stop', saida } = {}) {
  const { texto } = JSON.parse(pedido.messages[1].content)
  const c = r3.acervo.casos.find(i => i.frase === texto)
  const forma = pedido.response_format.json_schema.schema.properties.primeiro ? 'r3' : 'r2'
  return Response.json({ model: pedido.model,
    choices: [{ finish_reason: finish, message: { content: JSON.stringify(saida ?? c.referencia[forma]) } }],
    usage: { prompt_tokens: 2000, completion_tokens: 64, total_tokens: 2064, cost: custo,
      completion_tokens_details: { reasoning_tokens: pedido.reasoning ? 32 : 0 } } })
}

test('a cotação não envia pedidos e recusa tarifa, endpoint ou raciocínio desconhecidos', async t => {
  const { envios } = preparar(t, assert.fail)
  const plano = x.planejar()
  const { cotacao } = await x.cotarPlano(plano, rota)
  assert.deepEqual([cotacao.chamadas, cotacao.configuracoes.map(c => [c.saida, c.raciocinio])],
    [64, [[256, undefined], [256, undefined], [256, undefined], [1024, 'low']]])
  assert.equal(cotacao.maiorReservaUSD, 0.17512)
  for (const dados of [{ pricing: { ...ponto.pricing, surpresa: 1 } }, { pricing: {} }, { tag: 'outro' },
    { supported_parameters: ['structured_outputs', 'max_tokens'] }, { supported_reasoning_efforts: ['high'] }]) {
    await assert.rejects(x.cotarPlano(plano, { ...rota, catalogo: async () => [{ ...ponto, ...dados }] }), /endpoint/)
  }
  await assert.rejects(x.cotarPlano(plano, { ...rota, modelo: 'openrouter/auto' }), /modelo direto/)
  assert.equal(envios.length, 0)
})

test('o envio é recusado com árvore suja, módulo divergente, destino público, chave ou saldo ausentes', async t => {
  const { envios, opcoes, pasta } = preparar(t, assert.fail)
  const plano = x.planejar()
  const recusar = (extra, motivo) => assert.rejects(x.executar(plano, { ...opcoes, ...extra }), motivo)
  await recusar({ codigo: () => ({ ...limpo(), sujos: [' M nucleo/jogada.js'] }) }, /sem commit/)
  await recusar({ codigo: () => ({ ...limpo(), divergentes: ['nucleo/jogada.js'] }) }, /diferentes do commit/)
  await recusar({ destino: undefined }, /destino/)
  await recusar({ destino: pasta }, /fora do Git/)
  await recusar({ destino: path.join(pasta, '..', 'publico') }, /fora do Git/)
  await recusar({ permitido: undefined }, /fora do Git/)
  for (const usd of [undefined, 0, NaN, 0.17]) await recusar({ usd }, /Orçamento/)
  delete process.env.LIMIAR_OPENROUTER_KEY
  await recusar({}, /Chave ausente/)
  assert.equal(envios.length, 0)
  assert.equal(fs.existsSync(opcoes.destino), false)
})

test('64 chamadas usam um orçamento só, o mesmo endpoint e nenhuma alternativa, e ficam registradas', async t => {
  const { envios, opcoes, linhas, ler, pasta } = preparar(t, pedido => responder(pedido))
  const plano = x.planejar()
  // Um módulo carregado só na primeira cena precisa entrar na conferência do início, e não parecer mudança no fim.
  const ficha = require.resolve('../dados/personagens/lia.json')
  delete require.cache[ficha]
  const conferidos = []
  const codigo = () => {
    const modulos = Object.fromEntries(Object.keys(require.cache).sort().map(k => [k, '1']))
    conferidos.push(modulos)
    return { ...limpo(), modulos }
  }
  const fim = await x.executar(plano, { ...opcoes, codigo })
  assert.ok(conferidos[0][ficha])
  assert.equal(fim.codigoMudou, false)
  assert.equal(envios.length, 64)
  assert.deepEqual(fim.resumos.map(r => [r.executadas, r.acertos]), Array(4).fill([16, 16]))
  const { bloqueado, retido } = fim.financeiro
  assert.deepEqual([fim.completo, fim.interrupcao, bloqueado, retido], [true, null, false, 0])
  assert.equal(fim.financeiro.confirmado, 0.10048)
  assert.deepEqual(fim.finalistas, ['r2-contexto', 'r2-instrucao'])
  for (const { pedido: p } of envios) {
    assert.deepEqual([p.model, p.provider.only, p.provider.allow_fallbacks], [modelo, ['isolado'], false])
  }
  // Só a quarta configuração pede raciocínio, e só ela tem limite de saída maior.
  const comRaciocinio = envios.filter(e => e.pedido.reasoning)
  assert.equal(comRaciocinio.length, 16)
  assert.ok(comRaciocinio.every(e => e.pedido.reasoning.effort === 'low' && e.pedido.max_tokens === 1024))
  assert.ok(envios.every(e => e.pedido.reasoning || e.pedido.max_tokens === 256))
  // Em cada caso, as quatro configurações recebem o mesmo contexto e a mesma frase.
  for (let i = 0; i < 64; i += 4) {
    assert.equal(new Set(envios.slice(i, i + 4).map(e => e.pedido.messages[1].content)).size, 1)
  }
  // A configuração que abre cada caso muda a cada vez.
  assert.equal(new Set([0, 4, 8, 12].map(i => plano.chamadas[i].config.id)).size, 4)
  const eventos = linhas('eventos.jsonl')
  const [inicio] = eventos
  assert.deepEqual([inicio.tipo, inicio.commit, inicio.modulos, inicio.cotacao.chamadas],
    ['inicio', 'f'.repeat(40), conferidos[0], 64])
  const registrados = eventos.filter(e => e.tipo === 'envio')
  assert.deepEqual(registrados.map(e => e.hash), envios.map(e => createHash('sha256').update(e.body).digest('hex')))
  assert.equal(linhas('resultados.jsonl').length, 64)
  for (const nome of fs.readdirSync(path.join(pasta, 'saida'))) assert.doesNotMatch(ler(nome), /nao-pode-vazar/)
  // O mesmo destino não reinicia o orçamento.
  await assert.rejects(x.executar(plano, opcoes), /EEXIST/)
  assert.equal(envios.length, 64)
})

test('falha do provedor interrompe sem repetir, preserva os parciais e separa efetivo de retido', async t => {
  const { envios, opcoes, linhas, ler } = preparar(t, (pedido, n) =>
    n === 6 ? Response.json({}, { status: 503 }) : responder(pedido))
  const fim = await x.executar(x.planejar(), { ...opcoes, usd: 0.5 })
  assert.equal(envios.length, 6)
  assert.deepEqual([fim.completo, fim.interrupcao, fim.finalistas], [false, 'PROVIDER', undefined])
  const notas = linhas('resultados.jsonl')
  assert.deepEqual(notas.map(l => l.situacao), [...Array(5).fill('avaliada'), 'tecnica'])
  assert.ok(Math.abs(fim.financeiro.confirmado - 5 * 0.00157) < 1e-9)
  assert.equal(fim.financeiro.retido, 0.17128)
  assert.deepEqual(JSON.parse(ler('resumo.json')).resumos, JSON.parse(JSON.stringify(fim.resumos)))
})

test('saída inválida conta como rejeição e continua; custo ausente fica estimado e retido', async t => {
  const { envios, opcoes } = preparar(t, (pedido, n) =>
    n === 1 ? responder(pedido, { saida: { passos: [] } }) : responder(pedido, { custo: n === 2 ? null : 0.00157 }))
  const fim = await x.executar(x.planejar(), opcoes)
  assert.equal(envios.length, 2)
  assert.deepEqual([fim.interrupcao, fim.completo], ['ORCAMENTO', false])
  const [a, b] = fim.resumos
  assert.deepEqual([a.rejeitadas, a.efetivoUSD, a.estrutura], [1, 0.00157, 0])
  assert.deepEqual([b.acertos, b.efetivoUSD, b.semCustoConfirmado], [1, 0, 1])
  assert.ok(b.estimadoUSD > 0)
})

test('sem recibo, o custo é desconhecido, não zero: o empate fica para o mantenedor', async t => {
  // A terceira chamada é da configuração r3 no primeiro caso. Só ela volta sem custo.
  const { envios, opcoes, ler } = preparar(t, (pedido, n) => responder(pedido, { custo: n === 3 ? null : 0.00157 }))
  const fim = await x.executar(x.planejar(), { ...opcoes, usd: 0.6 })
  assert.equal(envios.length, 64)
  assert.deepEqual(fim.resumos.map(r => [r.acertos, r.semCustoConfirmado]), [[16, 0], [16, 0], [16, 1], [16, 0]])
  assert.deepEqual([fim.completo, fim.finalistas], [true, []])
  assert.deepEqual(fim.pendencia,
    { motivo: 'custo', configuracoes: ['r2-contexto', 'r2-instrucao', 'r3', 'r3-raciocinio'] })
  assert.deepEqual(JSON.parse(ler('resumo.json')).pendencia, fim.pendencia)
})

test('seleção elimina efeito material, ordena por acerto e custo, e qualificar não é aprovar', () => {
  const r = (configuracao, acertos, efetivoUSD, extra = {}) => ({ configuracao, acertos, efetivoUSD, completo: true,
    tecnicas: 0, materiais: [], duvidas: [], semCustoConfirmado: 0, planejadas: 32, ...extra })
  const semRecibo = { semCustoConfirmado: 1 }
  const duvida = { duvidas: ['E07'] }
  const candidatas = [r('a', 15, 1, { materiais: ['E07'] }), r('b', 12, 3), r('c', 12, 2), r('d', 13, 9)]
  assert.deepEqual(x.selecionar(candidatas), { finalistas: ['d', 'c'], pendencia: null })
  assert.deepEqual(x.selecionar([r('a', 16, 1, { materiais: ['E07'] })]), { finalistas: [], pendencia: null })
  // O custo só decide quando o empate disputa a última vaga.
  assert.deepEqual(x.selecionar([r('a', 12, 0, semRecibo), r('b', 12, 3), r('c', 11, 1)]).finalistas, ['a', 'b'])
  assert.deepEqual(x.selecionar([r('a', 13, 9), r('b', 12, 0, semRecibo), r('c', 12, 2)]),
    { finalistas: ['a'], pendencia: { motivo: 'custo', configuracoes: ['b', 'c'] } })
  // Dúvida de classificação suspende a escolha só se a configuração disputar uma vaga.
  assert.deepEqual(x.selecionar([r('a', 13, 9), r('b', 12, 1, duvida), r('c', 12, 2)]),
    { finalistas: ['a'], pendencia: { motivo: 'classificacao', configuracoes: ['b'] } })
  assert.deepEqual(x.selecionar([r('a', 13, 9), r('b', 12, 1), r('c', 5, 2, duvida)]),
    { finalistas: ['a', 'b'], pendencia: null })
  assert.equal(x.qualificar(r('a', 32, 1, duvida)), false)
  assert.throws(() => x.selecionar([r('a', 16, 1, { completo: false })]), /incompleta/)
  assert.throws(() => x.selecionar([r('a', 16, 1, { tecnicas: 1 })]), /incompleta/)
  assert.deepEqual([26, 25].map(n => x.qualificar(r('a', n, 1))), [true, false])
  assert.equal(x.qualificar(r('a', 32, 1, { materiais: ['R01'] })), false)
  assert.equal(x.qualificar(r('a', 32, 1, { planejadas: 16 })), false)
})

test('o arquivo reservado só entra com o hash registrado, 16 casos inéditos e finalistas válidos', async t => {
  const { pasta } = preparar(t, assert.fail)
  // Conteúdo fictício derivado dos casos públicos, apenas para exercitar o carregamento.
  const gravar = conteudo => {
    const arquivo = path.join(pasta, 'reservado.json')
    const texto = JSON.stringify(conteudo)
    fs.writeFileSync(arquivo, texto)
    return [arquivo, createHash('sha256').update(texto).digest('hex')]
  }
  const casos = r3.acervo.casos.map(c =>
    ({ ...c, id: c.id.replace('E', 'R'), acervo: null, frase: c.frase + ' (fictício)' }))
  const [arquivo, hash] = gravar({ ...r3.acervo, casos })
  const reservados = x.carregarReservados(arquivo, hash)
  assert.deepEqual([reservados.arquivo, reservados.hash], [arquivo, hash])
  assert.throws(() => x.carregarReservados(arquivo, undefined), /hash registrado/)
  assert.throws(() => x.carregarReservados(arquivo, '0'.repeat(64)), /diferente do registrado/)
  assert.throws(() => x.carregarReservados(...gravar({ ...r3.acervo, casos: casos.slice(1) })), /Quantidade/)
  assert.throws(() => x.carregarReservados(...gravar(r3.acervo)), /repete caso público/)
  const plano = x.planejar({ etapa: 'confirmacao', finalistas: ['r3', 'r2-contexto'], reservados })
  assert.equal(plano.chamadas.length, 64)
  assert.equal(new Set(plano.chamadas.map(c => c.config.id + c.operacao)).size, 64)
  assert.throws(() => x.planejar({ etapa: 'confirmacao', finalistas: ['r3'] }), /arquivo reservado/)
  for (const finalistas of [[], ['r3', 'r3'], ['outro'], ['r3', 'r2-contexto', 'r2-instrucao']]) {
    assert.throws(() => x.planejar({ etapa: 'confirmacao', finalistas, reservados }), /finalista/i)
  }
  const { resumos } = await x.ensaiar(x.planejar({ etapa: 'confirmacao', finalistas: ['r3'], reservados }))
  assert.deepEqual([resumos[0].acertos, resumos[0].planejadas], [32, 32])
  // Pedir o arquivo reservado sem pedir a confirmação não pode executar a triagem em silêncio.
  assert.throws(() => x.planejar({ reservados }), /triagem/)
})

test('a confirmação só envia o arquivo reservado conferido e registra qual foi', async t => {
  const { pasta, envios, opcoes, linhas, ler } = preparar(t, pedido => {
    const { texto } = JSON.parse(pedido.messages[1].content)
    return responder(pedido, { saida: casos.find(c => c.frase === texto).referencia.r3 })
  })
  const casos = structuredClone(r3.acervo.casos).map(c =>
    ({ ...c, id: c.id.replace('E', 'R'), acervo: null, frase: c.frase + ' (fictício)' }))
  const arquivo = path.join(pasta, 'reservado.json')
  const gravar = (lista, semente = r3.acervo.semente) => {
    const texto = JSON.stringify({ ...r3.acervo, semente, casos: lista })
    fs.writeFileSync(arquivo, texto)
    return createHash('sha256').update(texto).digest('hex')
  }
  const hash = gravar(casos)
  const manifestoReservado = path.join(pasta, 'manifesto.json')
  const planejar = () => x.planejar({ etapa: 'confirmacao', finalistas: ['r3'],
    reservados: x.carregarReservados(arquivo, hash) })
  const plano = planejar()
  const o = { ...opcoes, manifestoReservado }
  const recusar = (p, motivo) => assert.rejects(x.executar(p, o), motivo)

  await recusar(plano, /Manifesto ausente/)
  await x.congelar(x.carregarReservados(arquivo, hash), manifestoReservado)
  const congelado = fs.readFileSync(manifestoReservado, 'utf8')
  assert.equal(JSON.parse(congelado).reservado, hash)
  assert.ok(casos.every(c => !congelado.includes(c.frase)))
  // Plano montado ou alterado fora de planejar().
  await recusar({ ...plano, reservados: undefined }, /arquivo reservado/)
  await recusar({ ...plano, chamadas: plano.chamadas.slice(1) }, /Plano diferente/)
  await recusar({ ...plano, semente: 'ab'.repeat(32) }, /Plano diferente/)
  // Manifesto de outro conjunto.
  fs.writeFileSync(manifestoReservado, congelado.replace(hash, '0'.repeat(64)))
  await recusar(plano, /Manifesto divergente/)
  fs.writeFileSync(manifestoReservado, congelado)
  // Arquivo trocado depois do planejamento.
  const outros = structuredClone(casos)
  outros[6].efeitos[0].eventos = []
  const hashRuim = gravar(outros)
  await recusar(plano, /diferente do registrado/)
  // Expectativa inalcançável é barrada no ensaio, com o ID e sem o texto.
  await assert.rejects(x.congelar(x.carregarReservados(arquivo, hashRuim), path.join(pasta, 'ruim.json')),
    e => /reservado reprovou: R07$/.test(e.message) && !e.message.includes(outros[6].frase))
  // Outra semente muda a iniciativa prevista no caso de combate. O ensaio também percebe.
  const hashSemente = gravar(casos, 'ab'.repeat(32))
  await assert.rejects(x.congelar(x.carregarReservados(arquivo, hashSemente), path.join(pasta, 'ruim.json')),
    /reservado reprovou: R13$/)
  assert.equal(fs.existsSync(path.join(pasta, 'ruim.json')), false)
  assert.equal(gravar(casos), hash)
  assert.equal(envios.length, 0)
  assert.equal(fs.existsSync(opcoes.destino), false)

  const alvos = []
  const fim = await x.executar(planejar(), { ...o, codigo: lista => { alvos.push(lista); return limpo() } })
  assert.equal(envios.length, 32)
  assert.deepEqual([fim.completo, fim.qualificadas, fim.resumos[0].acertos], [true, ['r3'], 32])
  // O manifesto reservado entra na comparação com o commit, no início e no fim.
  assert.ok(alvos.length === 2 && alvos.every(l => l.includes(manifestoReservado)))
  const [inicio] = linhas('eventos.jsonl')
  for (const registro of [inicio, JSON.parse(ler('resumo.json'))]) {
    assert.deepEqual([registro.reservado.hash, registro.semente, registro.configuracoes, registro.instrumento],
      [hash, r3.acervo.semente, ['r3'], r3.versao])
    assert.match(registro.reservado.manifesto, /^[a-f0-9]{64}$/)
    assert.notEqual(registro.reservado.manifesto, registro.manifesto)
  }
})

test('a conferência de código lê os módulos carregados e compara com o commit', () => {
  const v = x.verificarCodigo()
  assert.match(v.commit, /^[a-f0-9]{40}$/)
  for (const nome of ['limiar-nucleo/nucleo/jogada.js', 'limiar-nucleo/servidor/contrato-r3.js', 'ai/openrouter.js',
    'ai/router-error.js', 'limiar-nucleo/dados/avaliacao/r3-casos.json',
    'limiar-nucleo/dados/avaliacao/r3-manifesto.json']) {
    assert.match(v.modulos[nome], /^[a-f0-9]{64}$/, nome)
  }
  // O que não é deste repositório ou não participa da execução não bloqueia.
  assert.ok(Object.keys(v.modulos).every(n => !n.startsWith('..') && !n.startsWith('data/')))
  assert.ok([...v.sujos, ...v.divergentes].every(n => typeof n === 'string'))
})
