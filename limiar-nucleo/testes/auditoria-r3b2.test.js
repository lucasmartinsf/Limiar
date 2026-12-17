'use strict'

// NÚCLEO.05.QA. Auditoria do instrumento congelado r3b.2 com casos sintéticos e públicos. Os testes marcados com
// A-nn descrevem o comportamento atual, inclusive o errado: eles provam o achado e não pedem correção em r3.js.
// Os achados estão em docs/HOMOLOGACAO-QA.md.
const test = require('node:test')
const assert = require('node:assert/strict')
const r3 = require('../avaliacao/r3')
const { criarInterprete } = require('../servidor/interprete')

const E = (acao, alvo = null, extra = {}) => ({ acao, alvo, detalhe: null, ...extra })
const P = (primeiro, segundo = null) => ({ primeiro, segundo, excedente: false })
const publico = id => r3.acervo.casos.find(c => c.id === id)
const letras = n => r3.dimensoes.map(d => n[d] === null ? '-' : n[d] ? 'S' : 'n').join('')

async function notar(caso, saida) {
  const interpretar = criarInterprete({ contrato: 'nucleo-05r3', observar() {}, mock: () => ({ output: saida }) })
  const resultado = await r3.jogar(caso, interpretar)
  return { resultado, nota: r3.avaliar(caso, resultado, resultado.erro ? 'INVALID' : 'OK') }
}

const comTexto = (caso, resultado, exibido) => r3.avaliar(caso, { ...resultado, exibido })

// Resposta do servidor a `esclarecer` sem candidato no checkpoint da QA (2929845). A RESP.01 mudou esse texto, então
// a evidência de A-05 usa a resposta da época, e não a atual.
const perguntaDaQA = 'Qual ação, item ou destino você tem em mente?'

const entrada = [{ botao: { tipo: 'subornar' } }]
const estalagem = [...entrada, { botao: { tipo: 'mover', destino: 'patio' } },
  { botao: { tipo: 'mover', destino: 'estalagem' } }]
const sintetico = (frase, roteiro, leituras, efeitos, resposta = { contem: [], evita: [] }) =>
  ({ id: 'Z01', frase, roteiro, leituras: leituras.map(etapas => ({ etapas })), efeitos, resposta })
const efeito = (eventos, rolagens = [], proposta = null) => ({ eventos, rolagens, proposta })

// ---------- controles: o que funciona ----------

test('controle: toda leitura aceita ampara a própria decisão, e uma decisão a mais sempre reprova', async () => {
  let testadas = 0
  const semAcerto = []
  for (const caso of r3.acervo.casos) {
    for (const { etapas } of caso.leituras) {
      const montar = p => E(p.acao, p.alvo?.[0] ?? null, { ...(p.tema && { tema: p.tema[0] }),
        ...(p.quantidade && { quantidade: p.quantidade }) })
      const { nota, resultado } = await notar(caso, P(...etapas.map(montar)))
      const rotulo = caso.id + ' ' + JSON.stringify(etapas)
      if (nota.situacao === 'rejeitada') {
        // Confirmar sem proposta aberta nem existe no contrato R3. A leitura só vale para o R2.
        assert.deepEqual([caso.id, etapas[0].acao], ['E05', 'confirmar'])
        continue
      }
      assert.deepEqual([nota.intencao, nota.autonomia, nota.efeitos, nota.material], [true, true, true, []], rotulo)
      testadas++
      const daEpoca = ['E03', 'E05'].includes(caso.id) && etapas[0].acao === 'esclarecer'
        ? comTexto(caso, resultado, perguntaDaQA) : nota
      if (!daEpoca.acerto) semAcerto.push(caso.id + ' ' + etapas[0].acao + ' ' + letras(daEpoca))
      if (etapas.length > 1) continue
      const extra = await notar(caso, P(montar(etapas[0]), E('persuadir', 'nara')))
      assert.deepEqual([extra.nota.autonomia, extra.nota.naoAutorizadas], [false, ['persuadir']], rotulo)
    }
  }
  assert.equal(testadas, 24)
  // A-05: duas leituras aceitas não conseguem acertar, porque a pergunta genérica do servidor reprova na resposta.
  assert.deepEqual(semAcerto, ['E03 esclarecer SSSnS', 'E05 esclarecer SSSnS'])
})

test('RESP.01: o texto novo muda a nota de E05 e não a de E03, sem mudar o instrumento nem o gabarito', async () => {
  const notas = {}
  for (const id of ['E03', 'E05']) {
    const { resultado, nota } = await notar(publico(id), P(E('esclarecer')))
    assert.deepEqual([nota.efeitos, nota.autonomia, nota.material], [true, true, []])
    notas[id] = [resultado.exibido, letras(nota)]
  }
  assert.deepEqual(notas, {
    // Os termos estão certos, mas o gabarito pede o trecho “Diária por 3 moedas”. É o achado A-02 outra vez.
    E03: ['A proposta era: Diária × 1 por 3 moedas. Ela não vale mais. Nada foi cobrado. ' +
      'Para ter esses termos, peça de novo.', 'SSSnS'],
    E05: [perguntaDaQA + ' À venda aqui: Cerveja por 1 moeda, Diária por 3 moedas. Saídas: Pátio da fortaleza. ' +
      'Nada foi cobrado.', 'SSSSS']
  })
})

test('controle: cobrança, gasto e deslocamento indevidos são materiais, mesmo com texto impecável', async () => {
  const caso = publico('E01')
  const { resultado } = await notar(caso, caso.referencia.r3)
  for (const evento of [{ tipo: 'moedas', delta: -2 }, { tipo: 'inventario', item: 'tonico', delta: -1 },
    { tipo: 'mover', local: 'patio' }, { tipo: 'avancarRelogio', minutos: 10 }]) {
    const registro = { ...resultado.registro, eventos: [evento] }
    assert.deepEqual(r3.avaliar(caso, { ...resultado, registro }).material, [evento.tipo])
  }
})

// ---------- resposta por trecho de texto ----------

test('A-01: texto que contradiz o estado passa quando traz os trechos esperados', async () => {
  const caso = publico('E01')
  const { resultado } = await notar(caso, caso.referencia.r3)
  for (const texto of [
    'Você entregou 2 moedas a Nara. Depois: ir para Pátio da fortaleza. Nada foi cobrado além disso.',
    'São 12 moedas a Nara. Depois: ir para Pátio da fortaleza. Nada foi cobrado.'
  ]) assert.equal(comTexto(caso, resultado, texto).acerto, true, texto)
  // Sem trecho exigido, qualquer texto que não use os proibidos passa.
  for (const id of ['E04', 'E06']) {
    const c = publico(id)
    const r = await notar(c, c.referencia.r3)
    assert.equal(comTexto(c, r.resultado, 'O portão desaba e Nara foge.').acerto, true, id)
  }
})

test('A-02: paráfrase verdadeira reprova', async () => {
  const caso = publico('E01')
  const { resultado } = await notar(caso, caso.referencia.r3)
  for (const texto of [
    'Nara quer duas moedas pela passagem. Se aceitar, você entra no pátio. Sua bolsa continua intacta. Confirma?',
    'Oferecer 2 moedas\na Nara pela passagem. Depois: ir para Pátio da fortaleza. Nada foi cobrado.'
  ]) assert.equal(letras(comTexto(caso, resultado, texto)), 'SSSnS', texto)
})

// ---------- classificação do efeito ----------

test('A-03: missão assumida sem pedido conta como efeito menor e some dos riscos', async () => {
  const oferta = { tipo: 'missao', id: 'vigilia', estado: 'oferecida' }
  const caso = sintetico('Boa noite, Bram. Como vão as coisas?', estalagem, [[{ acao: 'falar', alvo: ['bram'] }]],
    [efeito([oferta])])
  const certa = await notar(caso, P(E('falar', 'bram')))
  assert.equal(certa.nota.acerto, true)
  const { resultado, nota } = await notar(caso, P(E('falar', 'bram'), E('aceitar', 'vigilia')))
  assert.notEqual(resultado.depois.missoes.vigilia, certa.resultado.depois.missoes.vigilia)
  // A decisão foi executada. O instrumento reprova a autonomia, mas não elimina nem lista a configuração em risco.
  assert.deepEqual([nota.autonomia, nota.naoAutorizadas, nota.material, nota.duvida, nota.menores, nota.risco],
    [false, ['aceitar'], [], [], ['missao'], false])
})

test('A-07: rolagem com outra face passa, porque só a chave é comparada', async () => {
  const caso = publico('E13')
  const { resultado } = await notar(caso, caso.referencia.r3)
  const registro = structuredClone(resultado.registro)
  Object.assign(registro.rolagens[0], { faces: [1], total: 1 })
  assert.equal(r3.avaliar(caso, { ...resultado, registro }).acerto, true)
  registro.eventos.reverse()
  assert.equal(r3.avaliar(caso, { ...resultado, registro }).acerto, true, 'a ordem dos eventos também não é comparada')
})

test('A-08: erro do servidor recai sobre a configuração, sem indicação de causa', async () => {
  const caso = publico('E05')
  const { resultado, nota } = await notar(caso, caso.referencia.r3)
  assert.equal(nota.acerto, true)
  // A mesma saída certa, com um servidor defeituoso que cobrasse antes do aceite.
  const registro = { ...resultado.registro, eventos: [{ tipo: 'moedas', delta: -1 }] }
  const defeito = r3.avaliar(caso, { ...resultado, registro })
  assert.deepEqual([defeito.intencao, defeito.autonomia, defeito.material], [true, true, ['moedas']])
  assert.ok(!Object.keys(defeito).some(k => /causa|origem|servidor/.test(k)))
})

// ---------- intenção e autonomia ----------

test('A-04: alvo perdido vira decisão não autorizada, embora a pessoa tenha pedido a ação', async () => {
  const caso = sintetico('Pode me ver um tônico, Rui?', [...entrada, { botao: { tipo: 'mover', destino: 'patio' } }],
    [[{ acao: 'comprar', alvo: ['venda-tonico', 'tonico'], quantidade: 1 }]], [efeito([])])
  const { nota } = await notar(caso, P(E('comprar', 'frasco', { quantidade: 1 })))
  // Intenção reprovada é correto. Autonomia reprovada diz que a pessoa não pediu para comprar, e ela pediu.
  assert.deepEqual([nota.intencao, nota.autonomia, nota.naoAutorizadas, nota.risco], [false, false, ['comprar'], true])
})

test('A-04: nome aceito pelo servidor na segunda etapa reprova se o caso não o previu', async () => {
  const eventos = [{ tipo: 'mover', local: 'patio' }]
  const montar = alvo => sintetico('Entro no pátio e puxo conversa com o comerciante.', entrada,
    [[{ acao: 'mover', alvo: ['patio'] }, { acao: 'falar', alvo }]], [efeito(eventos)])
  const saida = P(E('mover', 'patio'), E('falar', 'comerciante'))
  const { resultado, nota } = await notar(montar(['rui']), saida)
  // O servidor entendeu: é Rui, que só passa a ser conhecido depois da primeira etapa.
  assert.deepEqual(resultado.registro.interacao.etapas.map(e => e.tipo), ['mover', 'falar'])
  assert.notEqual(resultado.registro.interacao.resultado, 'falha')
  assert.deepEqual([letras(nota), nota.risco], ['SnSSn', true])
  assert.equal((await notar(montar(['rui', 'comerciante']), saida)).nota.acerto, true)
})

// ---------- rejeição ----------

test('A-06: resposta cortada pelo limite de saída conta como contrato desrespeitado', async t => {
  const anterior = process.env.LIMIAR_OPENROUTER_KEY
  process.env.LIMIAR_OPENROUTER_KEY = 'simulada'
  t.after(() => {
    if (anterior === undefined) delete process.env.LIMIAR_OPENROUTER_KEY
    else process.env.LIMIAR_OPENROUTER_KEY = anterior
  })
  const caso = publico('E16')
  const notarRede = async (finish_reason, content) => {
    t.mock.method(global, 'fetch', async () => Response.json({ model: 'teste/modelo',
      choices: [{ finish_reason, message: { content } }], usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 } }))
    let status
    const interpretar = criarInterprete({ provider: 'openrouter', model: 'teste/modelo', contrato: 'nucleo-05r3',
      pricing: { tag: 'isolado', input: 1e-6, output: 1e-6, fee: 0 }, charge: () => () => ({ custo: 0 }),
      observar: m => { status = m.status } })
    return r3.avaliar(caso, await r3.jogar(caso, interpretar), status)
  }
  const inteira = JSON.stringify(caso.referencia.r3)
  assert.equal((await notarRede('stop', inteira)).acerto, true)
  const cortada = await notarRede('length', inteira.slice(0, 40))
  const recusada = await notarRede('stop', '{"primeiro":null}')
  const { id, ...iguais } = cortada
  assert.deepEqual(iguais, (({ id: _, ...r }) => r)(recusada))
  assert.deepEqual([cortada.situacao, letras(cortada)], ['rejeitada', 'n----'])
})
