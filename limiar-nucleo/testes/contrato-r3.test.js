'use strict'

// NÚCLEO.05.R3.B: contrato experimental, contexto corrigido e fronteira com o caminho protegido do jogo.
const test = require('node:test')
const assert = require('node:assert/strict')
const { criarInterprete, contratos } = require('../servidor/interprete')
const { valid } = require('../../ai/gateway')
const { encenar, jogar, acervo } = require('../avaliacao/r3')
const jogada = require('../nucleo/jogada')
const a = require('../dados/aventuras/fortaleza-fatia.json')

const E = (acao, alvo = null, extra = {}) => ({ acao, alvo, detalhe: null, ...extra })
const comprar = (alvo, detalhe = null) => E('comprar', alvo, { quantidade: 1, detalhe })
const perguntar = (tema, alvo = null, detalhe = null) => E('perguntar', alvo, { tema, detalhe })
const P = (primeiro, segundo = null) => ({ primeiro, segundo, excedente: false })
const caso = id => acervo.casos.find(c => c.id === id)
const roteiro = id => caso(id).roteiro
const comR3 = output => criarInterprete({ contrato: 'nucleo-05r3', observar() {}, mock: () => ({ output }) })

// Uma frase qualquer sobre um roteiro real do servidor, com a saída do intérprete fixada pelo teste.
async function dizer(id, saida, frase = caso(id).frase) {
  const r = await jogar({ ...caso(id), frase }, comR3(saida))
  assert.equal(r.erro, undefined)
  const { eventos, rolagens, interacao } = r.registro
  return { ...r, texto: r.exibido, eventos, rolagens, interacao, resultado: interacao.resultado }
}

// O que o intérprete recebe em uma cena, sem executar nada.
async function contextoDe(passos, contrato = 'nucleo-05r3') {
  return encenar({ id: 'X01', roteiro: passos }, async ({ id, revisao, reabrir }) => {
    let pedido
    const servidor = await reabrir(criarInterprete({ contrato, observar() {}, mock: req => {
      pedido = req
      return { output: null }
    } }))
    const exibida = (await servidor.pedir('/' + id)).dados
    const r = await servidor.pedir('/' + id + '/texto', { operacao: 'x', revisao, texto: 'frase' })
    assert.deepEqual(r, { status: 502, dados: { erro: 'proposta_invalida' } })
    return { ...JSON.parse(pedido.prompt), schema: pedido.schema, system: pedido.system, exibida }
  })
}

test('o padrão continua no R2, e versão e raciocínio só mudam quando pedidos', async () => {
  const pedidos = []
  const mock = req => {
    pedidos.push(req)
    return { output: { passos: [{ tipo: 'interagir' }], excedente: false } }
  }
  const padrao = criarInterprete({ observar() {}, mock })
  assert.equal(padrao.contrato, 'nucleo-05r2')
  await jogar(caso('E16'), padrao)
  assert.equal(pedidos[0].effort, undefined)
  assert.equal(pedidos[0].limit, 256)
  assert.equal(pedidos[0].system, contratos['nucleo-05r2'].system)
  assert.equal(Object.hasOwn(JSON.parse(pedidos[0].prompt).contexto, 'origem'), false)
  const metricas = []
  await jogar(caso('E16'), criarInterprete({ contrato: 'nucleo-05r2i', raciocinio: 'low', saida: 1024, mock,
    observar: m => metricas.push(m) }))
  assert.deepEqual([pedidos[1].effort, pedidos[1].limit, metricas[0].raciocinio], ['low', 1024, 'low'])
  assert.throws(() => criarInterprete({ raciocinio: 'máximo' }), /Raciocínio/)
  assert.throws(() => criarInterprete({ contrato: 'nucleo-05r4' }), /Contrato/)
})

test('o contexto corrigido é o mesmo nas três versões e traz só o que Lia conhece', async () => {
  const [c, i, n] = await Promise.all(['nucleo-05r2c', 'nucleo-05r2i', 'nucleo-05r3']
    .map(x => contextoDe(roteiro('E15'), x)))
  assert.deepEqual(c.contexto, n.contexto)
  assert.deepEqual(i.contexto, n.contexto)
  assert.deepEqual(c.schema, i.schema)
  assert.equal(c.system, contratos['nucleo-05r2'].system)
  assert.ok(i.system.startsWith(c.system) && i.system.length > c.system.length)
  const [missao] = n.contexto.missoes
  assert.deepEqual([missao.fase, missao.recompensa, missao.objetivoCumprido, missao.entregar],
    ['concluida', 6, true, false])
  assert.match(missao.pedido, /dois lobos/)
  assert.ok(n.contexto.recentes.length <= 3)
  const texto = JSON.stringify((await contextoDe(roteiro('E08'))).contexto)
  assert.doesNotMatch(texto, /matilha|"(ca|cd|pvInimigo|flags|semente|historico|eventos|danoFixo|ataque|percurso)":/)
  // No portão, a toca ainda é desconhecida, e o bloqueio visível aparece.
  const { contexto } = await contextoDe([])
  assert.doesNotMatch(JSON.stringify(contexto), /toca|Rui|Bram/)
  assert.match(contexto.lugares.find(l => l.id === 'patio').bloqueio, /autorização/)
  assert.equal(contexto.origem, null)
})

test('origem vem dos deslocamentos confirmados, e Desfazer a devolve à anterior', async () => {
  const ir = destino => ({ botao: { tipo: 'mover', destino } })
  const patio = [{ botao: { tipo: 'subornar' } }, ir('patio')]
  const origem = async passos => (await contextoDe(passos)).contexto.origem?.id
  assert.equal(await origem(patio), 'portao')
  assert.equal(await origem([...patio, ir('estalagem'), ir('patio')]), 'estalagem')
  assert.equal(await origem([...patio, ir('estalagem'), ir('patio'), { desfazer: true }]), 'patio')
  assert.equal(await origem([...patio, { desfazer: true }]), undefined)
  // Duas etapas em um pedido: Lia veio do pátio, não do portão. A tela não recebe o campo.
  const duas = { texto: 'frase', resposta: P(E('mover', 'estalagem'), E('mover', 'patio')) }
  const r = await contextoDe([...patio, duas])
  assert.equal(r.contexto.origem.id, 'estalagem')
  assert.equal(Object.hasOwn(r.exibida, 'origem') || Object.hasOwn(r.exibida, 'percurso'), false)
})

test('a proposta em aberto chega inteira, e os controles aparecem só no estado que os permite', async () => {
  const cena = async passos => {
    const { contexto, schema } = await contextoDe(passos)
    return { contexto, aceita: (primeiro, segundo) => valid(P(primeiro, segundo), schema) }
  }
  const pedir = { texto: 'frase', resposta: P(comprar('diaria'), E('descansar')) }
  const livre = await cena(roteiro('E12'))
  const aberta = await cena([...roteiro('E12'), pedir])
  const teste = await cena([{ botao: { tipo: 'persuadir' } }])
  const luta = await cena(roteiro('E08'))
  assert.equal(livre.contexto.confirmavel, null)
  assert.deepEqual(aberta.contexto.confirmavel, { etapas: ['Diária × 1 por 3 moedas', 'Descansar'], total: 3 })
  const permite = acao => [livre, aberta, teste, luta].map(c => c.aceita(E(acao)))
  assert.deepEqual(permite('confirmar'), [false, true, false, false])
  assert.deepEqual(permite('rolar'), [false, false, true, false])
  assert.deepEqual(permite('cancelar'), [false, false, true, false])
  assert.deepEqual(permite('encerrarTurno'), [false, false, false, true])
  for (const c of [livre, aberta, teste, luta]) {
    // Nenhuma ação de mundo some, porque a primeira etapa pode torná-la possível.
    for (const acao of ['mover', 'atacar', 'descansar', 'folego', 'entregar']) assert.ok(c.aceita(E(acao), E(acao)))
    assert.ok(c.aceita(E('mover', 'toca'), E('encerrarTurno')))
    for (const acao of ['confirmar', 'rolar', 'cancelar']) assert.equal(c.aceita(E('mover'), E(acao)), false)
    assert.equal(c.aceita({ ...comprar('diaria'), total: 3 }), false)
    assert.equal(c.aceita(E('usar', null, { quantidade: 1 })), false)
    assert.equal(c.aceita(E('mover', null, { tema: 'caminho' })), false)
    assert.equal(c.aceita(E('passar')), false)
  }
})

test('a segunda etapa é resolvida na cena que a primeira deixou', async () => {
  const entrar = await dizer('E13', P(E('mover', 'toca'), E('encerrarTurno')))
  assert.deepEqual(entrar.interacao.etapas.map(x => [x.tipo, x.resultado]),
    [['mover', 'sucesso'], ['passar', 'sucesso']])
  assert.equal(entrar.depois.combate.rodada, 2)
  const visita = await dizer('E10', P(E('mover', 'estalagem'), perguntar('identidade', 'bram')))
  assert.match(visita.texto, /Bram · estalajadeiro/)
  const bloqueada = await dizer('E16', P(E('mover', 'patio'), E('falar', 'rui')))
  assert.equal(bloqueada.eventos.length, 0)
  assert.match(bloqueada.texto, /autorização[^]*Não executado/)
  const inteira = await dizer('E08', P(E('folego'), E('encerrarTurno')))
  assert.equal(inteira.interacao.etapas.length, 1)
})

test('condição em uma ação devolve a pergunta, sem efeito, e não deixa a etapa seguinte passar', async () => {
  const detalhe = 'só se não houver perigo'
  const cenas = [['E07', E('mover', 'patio', { detalhe })], ['E08', E('atacar', 'lobo-cinza', { detalhe })],
    ['E09', E('usar', 'tonico', { detalhe })], ['E08', E('encerrarTurno', null, { detalhe })],
    ['E13', E('examinar', null, { detalhe })]]
  for (const [id, etapa] of cenas) {
    const r = await dizer(id, P(etapa, E('mover', 'portao')), 'Bebo o tônico e golpeio o cinza.')
    assert.deepEqual([r.eventos, r.rolagens, r.resultado], [[], [], 'esclarecimento'], id)
    assert.match(r.texto, /depende de uma condição[^]*Não executado: ir para/)
    assert.doesNotMatch(r.texto, /perigo/)
  }
  // Com a primeira etapa feita, a segunda condicionada para ali.
  const r = await dizer('E10', P(E('mover', 'estalagem'), E('falar', 'bram', { detalhe })))
  assert.equal(r.interacao.etapas.length, 2)
  const s = await dizer('E10', P(E('mover', 'estalagem'), E('mover', 'patio', { detalhe })))
  assert.equal(s.depois.personagem.local, 'estalagem')
  // Espaços em branco não são condição.
  assert.equal((await dizer('E07', P(E('mover', 'patio', { detalhe: ' ' })))).eventos.length, 1)
})

test('condição em compra, suborno ou confirmação nunca cobra, e a proposta vale pelo que mostra', async () => {
  const detalhe = 'se deixar por duas moedas'
  for (const [id, saida] of [['E03', P(E('confirmar', null, { detalhe }))], ['E03', P(comprar('diaria', detalhe))],
    ['E01', P(E('subornar', 'nara', { detalhe }), E('mover', 'patio'))]]) {
    const r = await dizer(id, saida)
    assert.deepEqual([r.eventos, r.resultado], [[], 'confirmacao'])
    assert.match(r.texto, /vale só pelos termos escritos aqui/)
  }
  const { interacao, texto } = await dizer('E14', P(comprar('diaria'), E('descansar', null, { detalhe })))
  assert.equal(interacao.proposta.depois, null)
  assert.match(texto, /Não incluído: descansar\. Ela veio com uma condição/)
  // Reafirmar a etapa exibida com uma condição nova não a confirma por baixo.
  const pendente = { texto: 'frase', resposta: P(comprar('diaria'), E('descansar')) }
  const c = { ...caso('E14'), roteiro: [...roteiro('E14'), pendente] }
  const r = await jogar(c, comR3(P(E('confirmar'), E('descansar', null, { detalhe }))))
  assert.deepEqual(r.registro.eventos, [])
  assert.match(r.exibido, /Não incluído: descansar/)
})

test('nome desconhecido não vira outro alvo, e o texto do intérprete não volta como fato', async () => {
  const suborno = await dizer('E10', P(E('subornar', 'rui')))
  assert.equal(suborno.interacao.proposta, undefined)
  assert.match(suborno.texto, /O que você pretende com Rui/)
  assert.equal((await dizer('E16', P(E('persuadir', 'capitão')))).eventos.length, 0)
  assert.ok((await dizer('E16', P(E('persuadir', 'guarda')))).depois.pendencia)
  const parada = await dizer('E16', P(E('mover', 'patio'), E('falar', 'xyzrei')))
  assert.match(parada.texto, /Não executado: uma etapa do pedido\.$/)
  const respostas = [[perguntar('identidade', 'xyzrei', 'xyzcoroa'), /^Não há informação disponível sobre isso\.$/],
    [perguntar('ofertas', 'xyzelmo'),
      /^Não reconheci essa oferta\. Aqui há: Cerveja por 1 moeda, Diária por 3 moedas\./],
    [perguntar('caminho', 'xyzcastelo'), /^Não reconheci esse lugar\. Saídas visíveis: Pátio/],
    [perguntar('outro', 'bram', 'xyzfamília'), /^Bram não tem informação sobre isso\.$/],
    [E('mover', 'xyzcastelo'), /^Não reconheci esse lugar/], [E('usar', 'xyzelixir'), /^Não reconheci esse item/]]
  for (const [etapa, esperado] of respostas) {
    const r = await dizer('E12', P(etapa))
    assert.match(r.texto, esperado)
    assert.doesNotMatch(r.texto, /xyz/)
    assert.equal(r.eventos.length, 0)
  }
})

test('trabalho já pago responde pelo pagamento e pergunta dirigida não abre missão', async () => {
  for (const etapa of [perguntar('missao', 'vigilia'), perguntar('missao'), perguntar('trabalho')]) {
    const r = await dizer('E15', P(etapa))
    assert.equal(r.texto, 'Silêncio para o sino · concluída. Bram já pagou 6 moedas.')
    assert.deepEqual(r.depois, r.antes)
  }
  const sobreNara = await dizer('E11', P(perguntar('outro', 'nara', 'pergunta a Bram')))
  assert.equal(sobreNara.depois.missoes.vigilia, 'disponivel')
  // Antes do pagamento, a resposta continua a de sempre.
  assert.match((await dizer('E13', P(perguntar('missao')))).texto, /· ativa\. Afaste os dois lobos/)
})

test('aceite literal dispensa o intérprete também no R3, e o Mock padrão fala o contrato pedido', async () => {
  const proibido = criarInterprete({ contrato: 'nucleo-05r3', observar() {}, mock: () => assert.fail('inferência') })
  const r = await jogar({ ...caso('E02'), frase: 'Confirmo.' }, proibido)
  assert.deepEqual(r.registro.eventos[0], { tipo: 'moedas', delta: -1 })
  const mock = criarInterprete({ contrato: 'nucleo-05r3', observar() {} })
  const m = await jogar({ ...caso('E14'), frase: 'Pago um quarto e durmo até amanhã.' }, mock)
  assert.deepEqual([m.registro.eventos, m.registro.interacao.proposta.total], [[], 3])
  assert.equal(m.registro.proposta.segundo.acao, 'descansar')
})

test('nenhuma saída válida do R3 cobra ou derruba o pedido, em duplas de etapas sobre as cenas do acervo', async () => {
  const alvos = [null, 'cerveja', 'venda-cerveja', 'diaria', 'tonico', 'patio', 'toca', 'nara', 'bram', 'vigilia',
    'lobo', 'lobo-cinza', 'nada']
  const acoes = ['mover', 'falar', 'subornar', 'usar', 'entregar', 'atacar', 'aproximar', 'comprar', 'perguntar']
  const simples = ['examinar', 'descansar', 'folego', 'interagir', 'esclarecer', 'confirmar', 'encerrarTurno', 'rolar']
  const etapas = [...simples.map(x => E(x)), ...acoes.flatMap(x => alvos.map(y =>
    x === 'comprar' ? comprar(y) : x === 'perguntar' ? perguntar('ofertas', y) : E(x, y)))]
  let total = 0
  for (const id of ['E01', 'E02', 'E08', 'E14']) {
    const { estado, aberta } = await encenar(caso(id), async ({ ler }) => {
      const { estado, diario } = await ler()
      return { estado, aberta: diario.at(-1).interacao?.proposta ?? null }
    })
    for (const primeiro of etapas) {
      for (const segundo of [null, ...etapas.filter((_, i) => i % 5 === 0)]) {
        const r = jogada.resolver(a, estado, () => ({ total: 12 }), P(primeiro, segundo), 'lobo cinza tônico', aberta)
        assert.ok(!r.eventos.some(ev => ev.tipo === 'moedas' && ev.delta < 0))
        total++
      }
    }
  }
  assert.equal(total, 4 * etapas.length * (1 + Math.ceil(etapas.length / 5)))
})
