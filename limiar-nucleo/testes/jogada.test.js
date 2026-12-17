'use strict'

// NÚCLEO.05.R3.A no módulo: varredura de propostas, revalidação do aceite, etapa posterior e citação do alvo.
const test = require('node:test')
const assert = require('node:assert/strict')
const { a } = require('../avaliacao/cenarios')
const { cenariosR2: casos } = require('../avaliacao/r2')
const { resolver, aceitar, aceiteTextual, aceites } = require('../nucleo/jogada')
const { aplicarConjunto } = require('../nucleo/eventos')
const { projetarNarrativa } = require('../nucleo/narrativa')
const ref = require('../nucleo/referencias')
const { contexto, schemaR2 } = require('../servidor/interprete')
const { projetar } = require('../servidor/http')
const { valid } = require('../../ai/gateway')

const cena = n => casos[n - 1].estado
const mudar = (e, ...eventos) => aplicarConjunto(a, e, eventos)
const sem = { referencia: null }
const ir = (destino, referencia = null) => ({ tipo: 'mover', destino, referencia })
const atacar = (alvo, referencia = null) => ({ tipo: 'atacar', alvo, referencia })
const aproximar = alvo => ({ tipo: 'aproximar', alvo, ...sem })
const usar = (item, referencia = null) => ({ tipo: 'usar', item, referencia })
const comprar = (oferta, quantidade, total = null, referencia = null) =>
  ({ tipo: 'comprar', oferta, referencia, quantidade, total })
const info = assunto => ({ tipo: 'informar', assunto, sobre: null, ...sem })
const aceitarMissao = { tipo: 'aceitar', missao: 'vigilia', ...sem }
const confirmar = { tipo: 'confirmar' }
const subornar = { tipo: 'subornar' }
const dez = ({ quantidade }) => ({ faces: Array(quantidade).fill(10), total: 10 * quantidade })
const nunca = () => assert.fail('Nenhum dado deveria ser rolado')

const [portao, estalagem, patio, trilha, luta, ultimo] = [1, 3, 8, 15, 42, 46].map(cena)
const oferecida = mudar(estalagem, { tipo: 'missao', id: 'vigilia', estado: 'oferecida' })

function dizer(e, frase, passos, aberta = null, rolar = nunca) {
  const { eventos, interacao } = resolver(a, e, rolar, { passos, excedente: false }, frase, aberta)
  return { ...interacao, eventos, estado: eventos.length ? mudar(e, ...eventos) : e }
}

const proposta = (e, ...passos) => dizer(e, 'pedido', passos).proposta
const pago = eventos => eventos.reduce((n, x) => x.tipo === 'moedas' && x.delta < 0 ? n - x.delta : n, 0)

// Etapas válidas do contrato R2 para a cena: IDs conhecidos, alvo implícito, palavra sem correspondência e termos.
function etapasPossiveis(e) {
  const r = ref.conhecidas(a, e)
  const com = (tipo, campo, lista, extra = {}) => [...lista.map(x => [x.id, null]), [null, null], [null, 'dragão']]
    .map(([id, referencia]) => ({ tipo, [campo]: id, referencia, ...extra }))
  const compras = (quantidade, total) => com('comprar', 'oferta', r.ofertas, { quantidade, total })
  const outras = [
    ...['examinar', 'persuadir', 'rolar', 'cancelar', 'descansar', 'folego', 'passar', 'interagir', 'naoSuportada']
      .map(tipo => ({ tipo })),
    info('recursos'), { tipo: 'esclarecer', opcoes: [] }, ...com('mover', 'destino', r.lugares),
    ...com('falar', 'npc', r.npcs), ...com('usar', 'item', r.itens), ...com('aceitar', 'missao', r.missoes),
    ...com('entregar', 'missao', r.missoes), ...com('atacar', 'alvo', r.inimigos), ...compras(50, 1)
  ]
  return { comerciais: [subornar, confirmar, ...compras(1, null), ...compras(2, 4)], outras }
}

test('varredura: nenhuma proposta válida do intérprete cobra, e o aceite executa só o que foi exibido', t => {
  // Uma cena do acervo para cada combinação de lugar, saldo, autorização, diária, missão, combate e teste pendente.
  const chave = ({ personagem: p, flags, direitos, missoes, combate, pendencia }) =>
    JSON.stringify([p.local, p.dinheiro, flags.autorizacao, direitos, missoes, Boolean(combate), pendencia])
  const estados = [...new Map(casos.map(c => [chave(c.estado), c.estado])).values()]
  let propostas = 0
  let aceitas = 0
  for (const e of estados) {
    const { comerciais, outras } = etapasPossiveis(e)
    const todas = [...comerciais, ...outras]
    const schema = schemaR2(contexto(projetar(a, { estado: e, chat: [] })))
    assert.ok(todas.every(p => valid({ passos: [p], excedente: false }, schema)))
    // Sem proposta em aberto e com a primeira que esta cena permite, já com uma etapa posterior.
    const aberta = comerciais.map(p => proposta(e, p, ir(null, 'portão'))).find(Boolean)
    const sequencias = [...todas.map(p => [p]), ...comerciais.flatMap(p => todas.flatMap(x => [[p, x], [x, p]]))]
    const exibidas = new Map()
    for (const atual of aberta ? [null, aberta] : [null]) {
      for (const passos of sequencias) {
        const r = dizer(e, 'Confirmo e pago.', passos, atual, dez)
        propostas++
        assert.equal(pago(r.eventos), 0, JSON.stringify([passos, atual]))
        assert.ok(e.direitos.hospedagem || !r.estado.direitos.hospedagem)
        if (r.proposta) exibidas.set(JSON.stringify([r.estado, r.proposta]), r)
      }
    }
    for (const { estado, texto, proposta: { cobrancas, depois, etapas, total } } of exibidas.values()) {
      assert.equal(etapas.length, cobrancas.length + (depois ? 1 : 0))
      for (const x of etapas) assert.ok(texto.toLowerCase().includes(x.toLowerCase()), texto)
      assert.match(texto, /Confirma\? Nada foi cobrado\.$/)
      assert.ok(total > 0 && total <= estado.personagem.dinheiro.moedas)
      const { eventos, interacao } = aceitar(a, estado, dez, { cobrancas, depois, etapas, total })
      assert.deepEqual(interacao.etapas.map(x => x.tipo), ['confirmar', ...(depois ? [depois.tipo] : [])])
      assert.equal(interacao.etapas[0].resultado, 'sucesso')
      assert.equal(pago(eventos), total)
      aceitas++
    }
  }
  t.diagnostic(`${estados.length} cenas, ${propostas} propostas sem cobrança, ${aceitas} aceites conferidos.`)
})

test('lista fechada: doze frases inteiras, sem diferenciar maiúscula, acento, vírgula, ponto ou exclamação', () => {
  assert.equal(aceites.length, 12)
  for (const x of aceites) {
    for (const frase of [x, x.toUpperCase() + '!', '  ' + x.replace(' ', ',  ') + '. ']) {
      assert.ok(aceiteTextual(frase), frase)
    }
  }
  for (const frase of ['Sim?', 'confirmo?', 'não', 'sim não', 'não confirmo', 'sim, mas por menos', 'ok', 'pode ser',
    'aceito a missão', 'aceito pagar', 'claro que não', 'confirmo a cerveja', 'sim; confirmo', 'simm', 's i m', '',
    'sim, confirmo, e vou dormir', 'confirmo dois', 'sim\u200b', 'fechado a 2']) assert.ok(!aceiteTextual(frase), frase)
})

test('aceite é revalidado: saldo, oferta, lugar, preço, direito já usado, combate ou teste pendente não cobram', () => {
  const quarto = proposta(estalagem, comprar('diaria', 1), { tipo: 'descansar' })
  const passagem = proposta(portao, subornar, ir('patio'))
  const tonico = proposta(patio, comprar('venda-tonico', 1))
  const duas = proposta(estalagem, comprar('diaria', 1), comprar('venda-cerveja', 1))
  for (const [e, aberta] of [
    [mudar(estalagem, { tipo: 'moedas', delta: -6 }), quarto],
    [mudar(estalagem, { tipo: 'direito', id: 'hospedagem', valor: true }), quarto],
    [patio, quarto], [luta, tonico], [estalagem, { ...quarto, total: 2 }],
    [mudar(portao, { tipo: 'flag', id: 'autorizacao', valor: true }), passagem],
    [mudar(portao, { tipo: 'pendencia', valor: { tipo: 'persuasao' } }), passagem],
    [mudar(estalagem, { tipo: 'moedas', delta: -5 }), duas]
  ]) {
    const { eventos, interacao } = aceitar(a, e, nunca, aberta)
    assert.deepEqual(eventos, [], JSON.stringify(aberta))
    assert.equal(interacao.texto, 'A proposta não vale mais. Nada foi cobrado.')
    assert.deepEqual(interacao.etapas, [{ tipo: 'confirmar', resultado: 'esclarecimento', eventos: 0, rolagens: 0 }])
  }
})

test('falha da etapa posterior preserva o pagamento, informa e não tenta mais nada', () => {
  const p = proposta(oferecida, comprar('venda-cerveja', 1), aceitarMissao)
  assert.deepEqual(p.etapas, ['Cerveja × 1 por 1 moeda', 'Aceitar Silêncio para o sino'])
  const ativa = mudar(oferecida, { tipo: 'missao', id: 'vigilia', estado: 'ativa' })
  const r = aceitar(a, ativa, nunca, p)
  assert.equal(pago(r.eventos), 1)
  assert.deepEqual(r.interacao.etapas.map(x => [x.tipo, x.resultado]), [['confirmar', 'sucesso'], ['aceitar', 'falha']])
  assert.equal(r.interacao.texto, 'Você pagou 1 moeda.\nVocê já aceitou esse trabalho. O pagamento foi mantido.')
  assert.equal(mudar(ativa, ...r.eventos).missoes.vigilia, 'ativa')
})

test('etapa posterior entra na proposta só se puder ser exibida e tentada; o resto é dito antes do aceite', () => {
  const oferta = 'Oferecer 2 moedas a Nara pela passagem'
  const casos = [
    // Possível só depois do pagamento, implícita com candidato único ou dependente de dado: entra.
    [portao, [subornar, ir(null, 'pátio')], [oferta, 'Ir para Pátio da fortaleza'], null],
    [oferecida, [comprar('venda-cerveja', 1), { tipo: 'aceitar', missao: null, ...sem }],
      ['Cerveja × 1 por 1 moeda', 'Aceitar Silêncio para o sino'], null],
    [trilha, [comprar('venda-tonico', 1), ir('toca')], ['Tônico × 1 por 2 moedas', 'Ir para Toca dos lobos'], null],
    // Oculta, inexistente, ambígua, recusada pelo motor ou comercial em outro lugar: fica de fora, com o motivo.
    [portao, [subornar, ir(null, 'toca')], [oferta], /Não incluído: ir para toca\. Não reconheci esse lugar/],
    [patio, [comprar('venda-tonico', 1), ir(null)], ['Tônico × 1 por 2 moedas'],
      /Não incluído: a etapa seguinte\. Para onde: Portão exterior ou Estalagem Azul/],
    [estalagem, [comprar('venda-cerveja', 1), { tipo: 'descansar' }], ['Cerveja × 1 por 1 moeda'],
      /Não incluído: descansar\. Você precisa de uma diária/],
    [patio, [comprar('venda-tonico', 1), atacar(null, 'lobo')], ['Tônico × 1 por 2 moedas'],
      /Não incluído: atacar lobo\. Não há combate/]
  ]
  for (const [e, passos, etapas, aviso] of casos) {
    const r = dizer(e, 'pedido', passos)
    assert.deepEqual([r.proposta.etapas, r.eventos, r.resultado], [etapas, [], 'confirmacao'])
    if (aviso) assert.match(r.texto, aviso)
    else assert.doesNotMatch(r.texto, /Não incluído/)
  }
  // Entrar na toca depois de pagar rola a iniciativa só no aceite.
  const compra = proposta(trilha, comprar('venda-tonico', 1), ir('toca'))
  const { eventos, interacao } = aceitar(a, trilha, dez, compra)
  assert.equal(mudar(trilha, ...eventos).combate.encontro, 'matilha')
  assert.deepEqual(interacao.etapas.map(x => x.rolagens > 0), [false, true])
})

test('pergunta na mesma frase é respondida já; compra recusada não deixa proposta nem executa o resto', () => {
  const r = dizer(estalagem, 'Uma cerveja. Quem é você?', [comprar('venda-cerveja', 1), info('identidade')])
  assert.deepEqual(r.etapas.map(x => x.resultado), ['confirmacao', 'informacao'])
  assert.equal(r.resultado, 'confirmacao')
  assert.equal(r.texto, 'Bram · estalajadeiro\nCerveja × 1 por 1 moeda. Confirma? Nada foi cobrado.')
  for (const [e, passos, texto] of [
    [mudar(estalagem, { tipo: 'moedas', delta: -6 }), [comprar('diaria', 1), comprar('venda-cerveja', 1)],
      'Saldo insuficiente: custa 4 moedas e você tem 2 moedas. Nada foi cobrado.'],
    [estalagem, [comprar('venda-cerveja', 1, 1), comprar('diaria', 2, 6)],
      'Comprar Diária: Essa quantidade não está disponível. Nada foi cobrado.'],
    // Cada pagamento vale sozinho, mas o primeiro impede o segundo.
    [estalagem, [comprar('diaria', 1), comprar('diaria', 1)],
      'Esses pagamentos não podem ser feitos juntos. Nada foi cobrado.'],
    [portao, [subornar, subornar], 'Esses pagamentos não podem ser feitos juntos. Nada foi cobrado.'],
    [estalagem, [comprar(null, 1, null, 'vinho')],
      'Não reconheci essa oferta. Aqui há: Cerveja por 1 moeda, Diária por 3 moedas. Nada foi cobrado.'],
    [portao, [comprar(null, 1), ir('patio')],
      'Não há ofertas aqui. Nada foi cobrado.\nNão executado: ir para Pátio da fortaleza.'],
    [cena(20), [subornar], 'Você já tem autorização para entrar. Nada foi cobrado.']
  ]) {
    const x = dizer(e, 'pedido', passos)
    assert.deepEqual([x.texto, x.proposta, x.termos, x.eventos], [texto, undefined, undefined, []])
  }
})

test('confirmar do intérprete reapresenta: reafirma a mesma oferta, soma outra e mantém a etapa já exibida', () => {
  const cerveja = proposta(oferecida, comprar('venda-cerveja', 2), aceitarMissao)
  const exibidas = ['Cerveja × 2 por 2 moedas', 'Aceitar Silêncio para o sino']
  for (const passos of [[confirmar], [confirmar, confirmar], [confirmar, comprar('venda-cerveja', 2, 2)],
    [comprar('venda-cerveja', 2, 2), confirmar], [confirmar, comprar(null, 1, 2)], [confirmar, aceitarMissao]]) {
    const r = dizer(oferecida, 'Confirmo.', passos, cerveja)
    assert.deepEqual([r.proposta, r.eventos], [cerveja, []], JSON.stringify(passos))
    assert.deepEqual(r.proposta.etapas, exibidas)
    assert.doesNotMatch(r.texto, /Não incluído/)
  }
  const soma = dizer(oferecida, 'Confirmo, e um quarto.', [confirmar, comprar('diaria', 1)], cerveja)
  assert.deepEqual([soma.proposta.etapas, soma.proposta.total], [['Cerveja × 2 por 2 moedas', 'Diária × 1 por 3 moedas',
    'Aceitar Silêncio para o sino'], 5])
  const menos = dizer(oferecida, 'Confirmo, mas uma só.', [confirmar, comprar('venda-cerveja', 1)], cerveja)
  assert.deepEqual(menos.proposta.etapas, ['Cerveja × 1 por 1 moeda', 'Aceitar Silêncio para o sino'])
  const falar = { tipo: 'falar', npc: 'bram', ...sem }
  const terceira = dizer(oferecida, 'Confirmo e falo com Bram.', [confirmar, falar], cerveja)
  assert.deepEqual(terceira.proposta.etapas, exibidas)
  assert.match(terceira.texto, /Não incluído: falar com Bram\. Peça depois de confirmar\./)
  const vazia = dizer(oferecida, 'Confirmo.', [confirmar, aceitarMissao])
  assert.deepEqual([vazia.resultado, vazia.proposta, vazia.eventos], ['esclarecimento', undefined, []])
  assert.match(vazia.texto, /^Não há proposta em aberto\. Nada foi cobrado\./)
  const mudou = dizer(patio, 'Confirmo.', [confirmar], cerveja)
  assert.deepEqual([mudou.texto, mudou.proposta], ['A proposta não vale mais. Nada foi cobrado.', undefined])
  const caro = dizer(estalagem, 'Levo por dez.', [comprar('venda-cerveja', 1, 10)])
  assert.equal(caro.texto, 'O preço é 1 moeda, não 10.\nCerveja × 1 por 1 moeda. Confirma? Nada foi cobrado.')
})

test('alvo e item precisam ser citados na frase, mesmo que o intérprete os tenha escolhido', () => {
  for (const passo of [atacar('lobo-cinza'), atacar(null, 'cinza'), aproximar('lobo-cinza')]) {
    for (const frase of ['Ataco ele.', 'Avanço contra o lobo.', 'Golpeio os lobos']) {
      const r = dizer(luta, frase, [passo])
      assert.deepEqual([r.resultado, r.eventos, r.texto],
        ['esclarecimento', [], 'Qual é o alvo: Lobo cinza ou Lobo ruivo? Nenhuma ação foi gasta.'])
    }
  }
  const golpe = dizer(luta, 'Golpeio o lobo cinza, mirando a pata.', [atacar('lobo-cinza')], null, dez)
  assert.match(golpe.texto, /contra Lobo cinza/)
  assert.match(dizer(ultimo, 'Corto o último lobo.', [atacar('lobo-ruivo')], null, dez).texto, /contra Lobo ruivo/)
  assert.equal(dizer(ultimo, 'Golpeio o cinza.', [atacar('lobo-cinza')]).texto, 'Escolha um adversário vivo.')

  const ferida = mudar(patio, { tipo: 'pv', delta: -5 })
  for (const passo of [usar('tonico'), usar(null), usar(null, 'tônico')]) {
    const r = dizer(ferida, 'Bebo um gole.', [passo])
    assert.deepEqual([r.resultado, r.eventos], ['esclarecimento', []])
    assert.match(r.texto, /^Qual item você quer usar\? Você tem: .*Tônico.*\. Nada foi usado\.$/)
  }
  assert.ok(dizer(ferida, 'Bebo o TONICO', [usar('tonico')]).eventos.length)
})

// R3.A-01: só uma primeira etapa com efeito muda o que a segunda encontra.
test('varredura: nenhuma dupla de etapas sem compra derruba o pedido, com Lia inteira ou ferida', t => {
  const frase = 'Uso o tônico e a cerveja.'
  let duplas = 0
  for (const inicio of [portao, cena(20), patio, trilha, estalagem, oferecida, luta, ultimo]) {
    for (const e of [inicio, mudar(inicio, { tipo: 'pv', delta: 1 - inicio.personagem.pv.atuais })]) {
      const { comerciais, outras } = etapasPossiveis(e)
      const primeiras = outras.filter(p => dizer(e, frase, [p], null, dez).eventos.length)
      for (const x of primeiras) {
        for (const y of [...outras, ...comerciais]) {
          const r = dizer(e, frase, [x, y], null, dez)
          assert.ok(r.eventos.length && r.resultado, JSON.stringify([x, y]))
          duplas++
        }
      }
    }
  }
  const ferida = mudar(portao, { tipo: 'pv', delta: -8 })
  assert.equal(dizer(ferida, frase, [usar('tonico'), usar('tonico')]).estado.personagem.pv.atuais, 8)
  t.diagnostic(`${duplas} duplas com primeira etapa efetiva.`)
})

// R3.A-02: a etapa guardada na proposta passa pela mesma citação exigida da etapa executada na hora.
test('usar um item depois da compra só entra na proposta se a frase citar o item', () => {
  const ferida = mudar(patio, { tipo: 'pv', delta: -5 })
  const compra = comprar('venda-tonico', 1)
  const comUso = ['Tônico × 1 por 2 moedas', 'Usar Tônico']
  for (const passo of [usar('tonico'), usar(null), usar(null, 'tônico')]) {
    const r = dizer(ferida, 'Compro alguma coisa e bebo um gole.', [compra, passo])
    assert.deepEqual([r.proposta.etapas, r.proposta.depois, r.eventos], [comUso.slice(0, 1), null, []])
    // O aviso não lista a posse: ela já contaria a compra que ainda não foi paga.
    assert.match(r.texto, /^Não incluído: .+\. O pedido não deixa claro qual item usar\.\nTônico × 1/)
    const citado = dizer(ferida, 'Compro um tônico e bebo.', [compra, passo])
    assert.deepEqual([citado.proposta.etapas, citado.eventos], [comUso, []])
    assert.doesNotMatch(citado.texto, /Não incluído/)
  }
  // Reafirmar a proposta não exige citar de novo a etapa que ela já exibe; trocar de item exige.
  const aberta = dizer(ferida, 'Compro um tônico e bebo.', [compra, usar('tonico')]).proposta
  for (const passos of [[confirmar], [confirmar, usar('tonico')], [confirmar, usar(null)],
    [usar('tonico'), confirmar]]) {
    const r = dizer(ferida, 'Confirmo.', passos, aberta)
    if (passos[0] === confirmar) {
      assert.deepEqual(r.proposta, aberta, JSON.stringify(passos))
      assert.doesNotMatch(r.texto, /Não incluído/)
    } else assert.deepEqual([r.resultado, r.eventos, r.proposta], ['esclarecimento', [], undefined])
  }
  // Sem a etapa na proposta em aberto, reafirmar não a introduz.
  const simples = dizer(ferida, 'Compro um tônico.', [compra]).proposta
  assert.deepEqual(dizer(ferida, 'Confirmo.', [confirmar, usar('tonico')], simples).proposta, simples)
})

test('entidade não reconhecida: diz o que está visível e não distingue lugar oculto de inexistente', () => {
  const toca = dizer(patio, 'Vou à toca.', [ir(null, 'toca')])
  const dragao = dizer(patio, 'Vou ao dragão.', [ir(null, 'dragão')])
  assert.equal(toca.texto, 'Não reconheci esse lugar. Saídas visíveis: Portão exterior, Estalagem Azul.')
  assert.deepEqual([toca.texto, toca.resultado, toca.eventos], [dragao.texto, dragao.resultado, dragao.eventos])
  for (const [e, passo, texto] of [
    [portao, ir(null, 'castelo'), 'Não reconheci esse lugar. Saídas visíveis: Pátio da fortaleza (bloqueada).'],
    [estalagem, { tipo: 'falar', npc: null, referencia: 'rei' }, 'Não reconheci essa pessoa. Aqui está: Bram.'],
    [patio, usar(null, 'elixir'), /^Não reconheci esse item\. Você tem: .*\. Nada foi usado\.$/],
    [luta, atacar(null, 'urso'),
      'Não reconheci esse adversário. De pé: Lobo cinza, Lobo ruivo. Nenhuma ação foi gasta.'],
    [patio, atacar(null), 'Não há combate em andamento. Nenhuma ação foi gasta.'],
    [luta, ir(null), 'Os lobos bloqueiam a saída. O turno continua.'],
    [oferecida, { tipo: 'aceitar', missao: null, referencia: 'dragão' },
      'Não reconheci esse trabalho. Você conhece: Silêncio para o sino.'],
    [estalagem, { tipo: 'aceitar', missao: null, ...sem }, 'Você precisa conversar com quem oferece o trabalho.']
  ]) {
    const r = dizer(e, 'pedido', [passo])
    assert[typeof texto === 'string' ? 'equal' : 'match'](r.texto, texto)
    assert.deepEqual(r.eventos, [])
  }
})

// NÚCLEO.05.RESP.01: sem candidato reconhecido, a pergunta usa a proposta que acabou de vencer ou o que Lia vê.
const esclarecer = (...opcoes) => ({ tipo: 'esclarecer', opcoes })
const livre = 'Qual ação, item ou destino você tem em mente?'

test('esclarecer com proposta aberta mostra os termos no passado, sem efeito nem proposta nova', () => {
  const fim = ' Ela não vale mais. Nada foi cobrado. Para ter esses termos, peça de novo.'
  for (const [e, passos, termos] of [
    [estalagem, [comprar('diaria', 1)], 'Diária × 1 por 3 moedas.'],
    [estalagem, [comprar('diaria', 1), { tipo: 'descansar' }], 'Diária × 1 por 3 moedas. Depois: descansar.'],
    [estalagem, [comprar('venda-cerveja', 2), comprar('diaria', 1)],
      'Cerveja × 2 por 2 moedas e Diária × 1 por 3 moedas, total de 5 moedas.'],
    [portao, [subornar, ir('patio')],
      'Oferecer 2 moedas a Nara pela passagem. Depois: ir para Pátio da fortaleza.']
  ]) {
    const aberta = proposta(e, ...passos)
    const r = dizer(e, 'Confirmo se fizer por menos.', [esclarecer()], aberta)
    assert.equal(r.texto, 'A proposta era: ' + termos + fim)
    assert.deepEqual([r.resultado, r.eventos, r.proposta, r.termos], ['esclarecimento', [], undefined, undefined])
    assert.deepEqual(r.etapas, [{ tipo: 'esclarecer', resultado: 'esclarecimento', eventos: 0, rolagens: 0 }])
    assert.doesNotMatch(r.texto, /Confirma\?/)
  }
})

test('esclarecer sem proposta mostra ofertas e saídas, adversários de pé ou o teste pendente', () => {
  const paga = mudar(estalagem, { tipo: 'direito', id: 'hospedagem', valor: true })
  const pendente = mudar(portao, { tipo: 'pendencia', valor: { tipo: 'persuasao' } })
  for (const [e, texto] of [
    [estalagem, livre + ' À venda aqui: Cerveja por 1 moeda, Diária por 3 moedas. Saídas: Pátio da fortaleza.' +
      ' Nada foi cobrado.'],
    [paga, livre + ' À venda aqui: Cerveja por 1 moeda. Saídas: Pátio da fortaleza. Nada foi cobrado.'],
    [portao, livre + ' Saídas: Pátio da fortaleza (bloqueada).'],
    [patio, livre + ' À venda aqui: Tônico por 2 moedas. Saídas: Portão exterior, Estalagem Azul. Nada foi cobrado.'],
    [luta, 'Qual é o alvo ou a ação? De pé: Lobo cinza, Lobo ruivo. Nenhuma ação foi gasta.'],
    [ultimo, 'Qual é o alvo ou a ação? De pé: Lobo ruivo. Nenhuma ação foi gasta.'],
    [pendente, 'Role ou cancele o teste pendente.']
  ]) {
    // Um candidato fora da cena não conta como reconhecido.
    for (const passo of [esclarecer(), esclarecer('dragao')]) {
      const r = dizer(e, 'Hum.', [passo])
      assert.deepEqual([r.texto, r.resultado, r.eventos, r.proposta], [texto, 'esclarecimento', [], undefined])
    }
  }
  // Com candidato reconhecido, a pergunta já é específica e não muda, nem com proposta aberta.
  const aberta = proposta(estalagem, comprar('diaria', 1))
  for (const atual of [null, aberta]) {
    for (const [opcoes, texto] of [
      [['diaria'], 'Você quer Diária por 3 moedas? Nada foi cobrado.'],
      [['venda-cerveja', 'diaria'],
        'Qual oferta: Cerveja por 1 moeda ou Diária por 3 moedas? Juntas custam 4 moedas. Nada foi cobrado.'],
      [['patio'], 'Você quer ir para Pátio da fortaleza?']
    ]) assert.equal(dizer(estalagem, 'Hum.', [esclarecer(...opcoes)], atual).texto, texto)
  }
})

test('esclarecer depois de outra etapa usa a cena nova, não repete a proposta antiga nem nega o que foi feito', () => {
  const aberta = proposta(estalagem, comprar('diaria', 1))
  const anda = dizer(estalagem, 'Saio e, hum.', [ir('patio'), esclarecer()], aberta)
  assert.deepEqual([anda.estado.personagem.local, anda.etapas.map(x => x.resultado)],
    ['patio', ['sucesso', 'esclarecimento']])
  assert.ok(anda.texto.endsWith('\n' + livre +
    ' À venda aqui: Tônico por 2 moedas. Saídas: Portão exterior, Estalagem Azul.'), anda.texto)
  assert.doesNotMatch(anda.texto, /Diária|A proposta era/)

  // O fôlego foi gasto de verdade, então a pergunta seguinte não pode dizer que nada foi.
  const ferida = mudar(luta, { tipo: 'pv', delta: -5 })
  const folego = dizer(ferida, 'Uso o fôlego e, hum.', [{ tipo: 'folego' }, esclarecer()])
  assert.deepEqual(folego.etapas.map(x => x.resultado), ['sucesso', 'esclarecimento'])
  assert.match(folego.texto, /\nQual é o alvo ou a ação\? De pé: Lobo cinza, Lobo ruivo\.$/)

  // Compra nova no mesmo pedido: só ela aparece como proposta.
  const nova = dizer(estalagem, 'Quero uma cerveja e, hum.', [comprar('venda-cerveja', 1), esclarecer()], aberta)
  assert.deepEqual([nova.proposta.etapas, nova.eventos], [['Cerveja × 1 por 1 moeda'], []])
  assert.equal(nova.texto, livre + ' À venda aqui: Cerveja por 1 moeda, Diária por 3 moedas. Saídas: Pátio da ' +
    'fortaleza.\nCerveja × 1 por 1 moeda. Confirma? Nada foi cobrado.')
  const antes = dizer(estalagem, 'Hum, e uma cerveja.', [esclarecer(), comprar('venda-cerveja', 1)], aberta)
  assert.deepEqual([antes.proposta, antes.eventos, antes.etapas.length], [undefined, [], 1])
  assert.match(antes.texto, /^A proposta era: Diária × 1 por 3 moedas\.[\s\S]*\nNão executado: comprar Cerveja\.$/)
})

test('esclarecer não revela lugar oculto nem repete o texto livre do intérprete', () => {
  const toca = a.locais.find(l => l.id === 'toca').nome
  const marcador = 'MARCADOR-PRIVADO'
  const aberta = proposta(patio, comprar('venda-tonico', 1))
  const r3 = (alvo, detalhe) => ({ primeiro: { acao: 'esclarecer', alvo, detalhe }, segundo: null, excedente: false })
  for (const e of [portao, patio, estalagem, luta]) {
    for (const atual of e === patio ? [null, aberta] : [null]) {
      const [vazio, marcado, oculto] = [r3(null, null), r3(marcador, marcador), r3('toca', null)]
        .map(p => resolver(a, e, nunca, p, 'Hum.', atual).interacao.texto)
      assert.equal(marcado, vazio)
      if (e === luta) continue
      // A toca ainda não foi descoberta: nomeá-la dá a mesma resposta de não nomear nada.
      assert.equal(oculto, vazio)
      assert.ok(!vazio.includes(toca), vazio)
    }
  }
})

test('a projeção narrativa continua representando os registros de proposta e de aceite composto', () => {
  for (const [antes, passos, fatos, exibida] of [
    [portao, [subornar, ir('patio')], ['1:moedas', '1:entrada', '2:deslocamento'], null],
    [estalagem, [comprar('diaria', 1), { tipo: 'descansar' }],
      ['1:moedas', '1:hospedagem', '2:hospedagem', '2:tempo'], [{ oferta: 'Diária', quantidade: 1, total: 3 }]]
  ]) {
    const registrar = (tipo, { eventos, interacao }) =>
      projetarNarrativa(a, { antes, registro: { acao: { tipo }, interacao, eventos, rolagens: [] } })
    const pedido = resolver(a, antes, nunca, { passos, excedente: false }, 'pedido')
    const oferecido = registrar('texto', pedido)
    assert.deepEqual([oferecido.motivo, oferecido.contexto.fim.proposta], [null, exibida])
    const feito = registrar('confirmar', aceitar(a, antes, nunca, pedido.interacao.proposta))
    assert.equal(feito.motivo, null)
    assert.deepEqual(feito.contexto.cenas.flatMap(x => x.fatos).map(x => x.etapa + ':' + x.tipo), fatos)
  }
})

test('sequências sem compra continuam iguais: executam em ordem, param na falha e citam o que ficou de fora', () => {
  const liberado = cena(20)
  const r = dizer(liberado, 'Entro e sigo até a estalagem.', [ir('patio'), ir(null, 'estalagem')])
  assert.deepEqual([r.estado.personagem.local, r.etapas.map(x => x.resultado)], ['estalagem', ['sucesso', 'sucesso']])
  const parou = dizer(portao, 'Convenço Nara e entro.', [{ tipo: 'persuadir' }, ir('patio')])
  assert.deepEqual([parou.resultado, parou.etapas.length], ['pendencia', 1])
  assert.match(parou.texto, /Não executado: ir para Pátio da fortaleza\.$/)
  // Anda primeiro e só então propõe, com os preços do lugar em que chegou.
  const anda = dizer(liberado, 'Entro e compro um tônico.', [ir('patio'), comprar(null, 1, null, 'tônico')])
  assert.deepEqual([anda.estado.personagem.local, anda.proposta.etapas, pago(anda.eventos)],
    ['patio', ['Tônico × 1 por 2 moedas'], 0])
  const { interacao } = resolver(a, liberado, nunca, { passos: [ir('patio')], excedente: true }, 'muitos')
  assert.match(interacao.texto, /mais de duas etapas/)
})
