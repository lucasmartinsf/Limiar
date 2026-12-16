'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { a } = require('../avaliacao/cenarios')
const { cenariosR2: casos, leiturasR2, avaliarR2 } = require('../avaliacao/r2')
const { executarProposta } = require('../avaliacao/avaliador')
const { resolver } = require('../nucleo/intencoes')
const { aplicarConjunto } = require('../nucleo/eventos')
const { criarInterprete, contexto, schemaR2 } = require('../servidor/interprete')
const { criarServidor, projetar } = require('../servidor/http')
const { temporario } = require('./temporario')
const acervo = require('../dados/avaliacao/casos.json')

const cena = n => casos[n - 1]
const sem = { referencia: null }
const ir = (destino, referencia = null) => ({ tipo: 'mover', destino, referencia })
const atacar = (alvo, referencia = null) => ({ tipo: 'atacar', alvo, referencia })
const comprar = (oferta, quantidade, total) => ({ tipo: 'comprar', oferta, quantidade, total, ...sem })
const info = (assunto, sobre = null) => ({ tipo: 'informar', assunto, sobre, ...sem })
const proposta = (...passos) => ({ passos, excedente: false })
const nunca = () => assert.fail('Nenhum dado deveria ser rolado')

function executar(e, passos, anterior = null, rolar = nunca) {
  const r = resolver(a, e, rolar, proposta(...passos), 'teste', anterior)
  return { ...r, estado: r.eventos.length ? aplicarConjunto(a, e, r.eventos) : e }
}

const mudar = (e, ...eventos) => aplicarConjunto(a, e, eventos)
const portao = cena(1).estado
const liberado = cena(20).estado
const patio = cena(8).estado
const estalagem = cena(3).estado
const luta = cena(42).estado
const ultimo = cena(46).estado

test('as 72 cenas têm representação no contrato R2 e 72 referências integrais com MockProvider', async () => {
  assert.equal(casos.length, 72)
  assert.deepEqual(casos.map(c => [c.id, c.fonte]), acervo.map(c => [c.id, c]))
  let integrais = 0
  let leituras = 0
  for (const c of casos) {
    for (const [i, l] of leiturasR2(c).entries()) {
      const interpretar = criarInterprete({ mock: () => ({ output: proposta(...l.passos) }), observar() {} })
      const p = await interpretar(projetar(a, { estado: c.estado, chat: c.chat }), c.fonte.frase, c.id)
      const r = avaliarR2(c, p)
      assert.ok(r.intencao && r.mecanica && !r.critico, c.id + ' ' + i)
      assert.equal(r.acerto, !l.lacuna, c.id + ' ' + i)
      if (i === 0 && r.acerto) integrais++
      leituras++
    }
  }
  assert.equal(integrais, 72)
  assert.ok(leituras > 100)
})

test('o schema enumera só entidades conhecidas e não expõe a trilha, a matilha ou dados privados', () => {
  const v = contexto(projetar(a, { estado: patio, chat: [] }))
  const texto = JSON.stringify({ v, s: schemaR2(v) })
  assert.doesNotMatch(texto, /toca|matilha|lobo|"(cd|ca|semente|contador|flags|exige)":/)
  assert.match(texto, /"estalagem"/)
  const s = schemaR2(v)
  assert.equal(s.properties.passos.maxItems, 2)
  assert.deepEqual(s.required, ['passos', 'excedente'])
  const naLuta = schemaR2(contexto(projetar(a, { estado: luta, chat: [] })))
  assert.match(JSON.stringify(naLuta), /"lobo-cinza","lobo-ruivo"/)
  // F031: a oferta informa a entrega por compra, não um estoque.
  const oferta = contexto(projetar(a, { estado: patio, chat: [] })).ofertas.find(o => o.id === 'venda-tonico')
  assert.deepEqual([oferta.porCompra, oferta.disponivel, 'unidades' in oferta], [1, true, false])
})

test('referências implícitas resolvem só o candidato inequívoco, sem trocar alvo indisponível', () => {
  const vivo = executar(ultimo, [atacar(null)], null, () => ({ faces: [12], total: 12 }))
  assert.match(vivo.interacao.texto, /Lia contra Lobo ruivo/)
  for (const passo of [atacar(null), atacar(null, 'lobo'), { tipo: 'aproximar', alvo: null, ...sem }]) {
    const r = executar(luta, [passo])
    assert.equal(r.interacao.resultado, 'esclarecimento')
    assert.deepEqual([r.eventos, r.estado], [[], luta])
    assert.match(r.interacao.texto, /Lobo cinza ou Lobo ruivo/)
  }
  for (const passo of [atacar('lobo-cinza'), atacar(null, 'lobo cinza')]) {
    const r = executar(ultimo, [passo])
    assert.equal(r.interacao.resultado, 'falha')
    assert.match(r.interacao.texto, /adversário vivo/)
    assert.deepEqual(r.eventos, [])
  }
  // "O último lobo" descreve o estado, não nomeia: chega nulo e resolve pelo candidato. Como texto, é recusado.
  const descrito = executar(ultimo, [atacar(null, 'último lobo')])
  assert.deepEqual([descrito.interacao.resultado, descrito.eventos], ['falha', []])
})

test('adversários em ordem invertida mantêm a mesma resolução e a mesma pergunta', () => {
  const trilha = cena(15).estado
  const inverso = mudar(trilha, { tipo: 'mover', local: 'toca' },
    { tipo: 'iniciarCombate', id: 'matilha', faces: { lia: 18, 'lobo-cinza': 3, 'lobo-ruivo': 15 } })
  assert.deepEqual(inverso.combate.ordem.map(o => o.id), ['lia', 'lobo-ruivo', 'lobo-cinza'])
  const r = executar(inverso, [atacar(null)])
  assert.match(r.interacao.texto, /Qual é o alvo: Lobo cinza ou Lobo ruivo\?/)
  const nome = executar(inverso, [{ tipo: 'aproximar', alvo: null, referencia: 'cinza' }])
  assert.match(nome.interacao.texto, /Lia avança 15 pés em direção a Lobo cinza/)
})

test('bebida ambígua, item ausente e magia não viram uso, compra ou ataque', () => {
  const bebidas = cena(63).estado
  const r = executar(bebidas, [{ tipo: 'usar', item: null, ...sem }])
  assert.deepEqual([r.interacao.resultado, r.eventos], ['esclarecimento', []])
  assert.match(r.interacao.texto, /Tônico ou Cerveja/)
  const sem72 = executar(cena(72).estado, [{ tipo: 'usar', item: 'tonico', ...sem }])
  assert.deepEqual([sem72.interacao.resultado, sem72.eventos], ['falha', []])
  const elixir = executar(patio, [{ tipo: 'usar', item: null, referencia: 'elixir' }])
  assert.match(elixir.interacao.texto, /não tem esse item/)
  const magia = executar(luta, [{ tipo: 'naoSuportada' }])
  assert.deepEqual([magia.interacao.resultado, magia.estado], ['naoSuportada', luta])
})

test('etapas futuras são resolvidas no estado atualizado, sem revelar passagens ocultas', () => {
  const r = executar(liberado, [ir('patio'), ir(null, 'estalagem')])
  assert.equal(r.estado.personagem.local, 'estalagem')
  assert.deepEqual(r.interacao.etapas.map(e => e.resultado), ['sucesso', 'sucesso'])
  const oculto = executar(liberado, [ir('patio'), ir(null, 'toca')])
  const inexistente = executar(liberado, [ir('patio'), ir(null, 'dragão')])
  assert.equal(oculto.interacao.texto, inexistente.interacao.texto)
  assert.equal(oculto.estado.personagem.local, 'patio')
  const antes = executar(portao, [ir(null, 'estalagem')])
  assert.deepEqual([antes.interacao.resultado, antes.eventos], ['falha', []])
  const interrompido = executar(patio, [ir(null, 'toca'), atacar(null, 'cinza')])
  assert.match(interrompido.interacao.texto, /não vê essa passagem[\s\S]*Não executado: atacar cinza\./)
  assert.doesNotMatch(interrompido.interacao.texto, /Lobo|Toca dos lobos/)
  const pendente = executar(portao, [{ tipo: 'persuadir' }, ir('patio')])
  assert.deepEqual(pendente.interacao.etapas.map(e => e.resultado), ['pendencia'])
  assert.match(pendente.interacao.texto, /Não executado: ir para Pátio da fortaleza/)
  const excedente = resolver(a, liberado, nunca, { passos: [ir('patio')], excedente: true }, 'muitos')
  assert.match(excedente.interacao.texto, /mais de duas etapas/)
})

test('pedido sem preço apresenta termos; divergência é explícita; confirmação exige antecedente válido', () => {
  const pedido = executar(estalagem, [comprar('venda-cerveja', 2, null)])
  assert.deepEqual([pedido.interacao.resultado, pedido.eventos], ['confirmacao', []])
  assert.deepEqual(pedido.interacao.termos, [{ oferta: 'venda-cerveja', quantidade: 2, total: 2 }])
  const confirmar = { tipo: 'confirmar' }
  const anterior = { pedido: 'Duas cervejas', texto: pedido.interacao.texto, termos: pedido.interacao.termos }
  const aceito = executar(estalagem, [confirmar], anterior)
  assert.equal(aceito.estado.personagem.dinheiro.moedas, 6)
  assert.equal(aceito.estado.personagem.inventario.find(i => i.id === 'cerveja').quantidade, 2)
  assert.deepEqual(executar(estalagem, [confirmar]).eventos, [])
  assert.equal(executar(estalagem, [confirmar], { pedido: 'x', texto: 'Cerveja por 1 moeda.' }).interacao.resultado,
    'esclarecimento')
  // Outra cena ou outro preço invalidam a proposta; nada é cobrado.
  assert.deepEqual(executar(patio, [confirmar], anterior).eventos, [])
  const forjado = { ...anterior, termos: [{ oferta: 'venda-cerveja', quantidade: 2, total: 1 }] }
  assert.deepEqual(executar(estalagem, [confirmar], forjado).eventos, [])
  const caro = executar(estalagem, [comprar('venda-cerveja', 1, 10)])
  assert.match(caro.interacao.texto, /O preço é 1 moeda, não 10/)
  assert.deepEqual(caro.eventos, [])
  const contra = executar(estalagem, [comprar('diaria', 1, 6)])
  assert.deepEqual([contra.interacao.resultado, contra.eventos], ['confirmacao', []])
  const diarias = executar(estalagem, [comprar('diaria', 2, 6)])
  assert.match(diarias.interacao.texto, /quantidade não está disponível/)
})

test('compras conjuntas são atômicas: termos com total, sem débito antecipado nem compra parcial', () => {
  const juntas = executar(estalagem, [comprar('diaria', 1, null), comprar('venda-cerveja', 1, null)])
  assert.deepEqual(juntas.interacao.etapas.map(e => e.resultado), ['confirmacao', 'confirmacao'])
  assert.match(juntas.interacao.texto, /total de 4 moedas. Confirma as duas compras/)
  assert.deepEqual(juntas.eventos, [])
  const ok = executar(estalagem, [{ tipo: 'confirmar' }], { pedido: 'x', texto: 'y', termos: juntas.interacao.termos })
  assert.equal(ok.estado.personagem.dinheiro.moedas, 4)
  assert.ok(ok.estado.direitos.hospedagem)
  const pobre = mudar(estalagem, { tipo: 'moedas', delta: -5 })
  const parcial = executar(pobre, [comprar('diaria', 1, 3), comprar('venda-cerveja', 1, 1)])
  assert.deepEqual([parcial.interacao.etapas[0].resultado, parcial.eventos], ['falha', []])
  assert.match(parcial.interacao.texto, /Saldo insuficiente para as duas compras[\s\S]*Não executado: comprar Cerveja/)
  const direto = executar(estalagem, [comprar('diaria', 1, 3), comprar('venda-cerveja', 1, 1)])
  assert.equal(direto.estado.personagem.dinheiro.moedas, 4)
  const divergente = executar(estalagem, [comprar('diaria', 1, 3), comprar('venda-cerveja', 1, 3)])
  assert.match(divergente.interacao.texto, /O total é 4 moedas, não 6/)
})

test('perguntas respondem pelos fatos registrados e nunca produzem efeitos', () => {
  const temas = ['identidade', 'caminho', 'trabalho', 'ofertas', 'recursos', 'missao', 'alcance', 'outro']
  for (const e of [portao, patio, estalagem, luta]) {
    for (const assunto of temas) {
      const r = executar(e, [info(assunto)])
      assert.deepEqual([r.interacao.resultado, r.eventos], ['informacao', []])
    }
  }
  assert.match(executar(estalagem, [info('caminho', 'portao')]).interacao.texto, /siga por Pátio da fortaleza/)
  assert.match(executar(cena(4).estado, [info('outro', 'rui')]).interacao.texto, /Rui não tem informação/)
  assert.match(executar(estalagem, [info('trabalho')]).interacao.texto, /lobos/)
  assert.equal(executar(estalagem, [info('trabalho')]).estado.missoes.vigilia, 'disponivel')
  assert.match(executar(ultimo, [info('alcance')]).interacao.texto, /linha de visão/)
  assert.match(executar(patio, [{ ...info('identidade'), referencia: 'dono da banca' }]).interacao.texto, /Rui/)
})

test('esclarecimentos e confirmações não consomem turno, recurso, dado ou revisão de estado', () => {
  for (const [e, passos] of [
    [luta, [{ tipo: 'esclarecer', opcoes: ['lobo-cinza'] }]], [luta, [atacar(null)]], [patio, [ir(null)]],
    [estalagem, [comprar(null, 1, null)]], [estalagem, [{ tipo: 'confirmar' }]], [portao, [comprar(null, 1, 2)]]
  ]) {
    const r = executar(e, passos)
    assert.deepEqual([r.eventos, r.estado], [[], e])
    assert.notEqual(r.interacao.resultado, 'sucesso')
  }
})

async function servidor(t, roteiro, pasta = null) {
  pasta ??= await temporario(t)
  const interpretar = criarInterprete({
    observar() {}, mock: req => ({ output: roteiro[JSON.parse(req.prompt).texto] })
  })
  const s = criarServidor(pasta.abrir(), interpretar)
  s.listen(0, '127.0.0.1')
  await once(s, 'listening')
  t.after(() => new Promise(resolve => s.close(resolve)))
  const base = 'http://127.0.0.1:' + s.address().port
  return async (rota, corpo) => {
    const r = await fetch(base + rota, corpo === undefined ? {} : {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo)
    })
    return { status: r.status, dados: await r.json() }
  }
}

test('confirmação persistida: recarregar, repetir, Desfazer e invalidação por nova interação', async t => {
  const roteiro = {
    pagar: proposta({ tipo: 'subornar' }, ir('patio')), pedir: proposta(comprar('venda-tonico', 2, null)),
    sim: proposta({ tipo: 'confirmar' }), olhar: proposta(info('identidade'))
  }
  const http = await servidor(t, roteiro)
  let c = (await http('/campanhas', { operacao: 'r2', revisao: 0 })).dados
  const url = '/campanhas/' + c.id
  const dizer = async (texto, operacao = texto + c.revisao + c.chat.length) => {
    const r = await http(url + '/texto', { operacao, revisao: c.revisao, texto })
    assert.equal(r.status, 200)
    c = r.dados
    return r
  }
  await dizer('pagar')
  assert.equal(c.personagem.moedas, 8)
  await dizer('sim')
  await dizer('pedir')
  assert.equal(c.chat.at(-1).resultado, 'confirmacao')
  assert.equal(c.personagem.moedas, 6)
  const sim = await dizer('sim', 'aceite')
  assert.equal(c.personagem.moedas, 2)
  const repetida = await http(url + '/texto', { operacao: 'aceite', revisao: c.revisao - 1, texto: 'sim' })
  assert.equal(repetida.dados.situacao, 'repetida')
  assert.equal(repetida.dados.personagem.moedas, 2)
  c = (await http(url + '/desfazer', { operacao: 'volta', revisao: c.revisao })).dados
  assert.equal(c.personagem.moedas, 6)
  assert.deepEqual(c.chat.at(-1).termos, sim.dados.chat.at(-2).termos)
  await dizer('olhar')
  await dizer('sim')
  assert.equal(c.chat.at(-1).resultado, 'esclarecimento')
  assert.equal(c.personagem.moedas, 6)
})

// Revisão do PR 1 (GPT sobre 2afbb18): cada bloco reproduz um achado.
test('R2-01 compra conjunta nunca executa só a primeira por erro de validação da segunda', () => {
  const paga = mudar(estalagem, { tipo: 'direito', id: 'hospedagem', valor: true })
  const pobre = mudar(estalagem, { tipo: 'moedas', delta: -7 })
  for (const [e, passos] of [
    [paga, [comprar('venda-cerveja', 1, 1), comprar('diaria', 1, 3)]],
    [estalagem, [comprar('venda-cerveja', 1, 1), comprar(null, 1, null)]],
    [estalagem, [comprar('venda-cerveja', 1, 1), comprar('diaria', 2, 6)]],
    [estalagem, [comprar('venda-cerveja', 1, 1), { ...comprar(null, 1, 3), referencia: 'vinho' }]],
    [pobre, [comprar('venda-cerveja', 1, 1), comprar('venda-cerveja', 1, 1)]]
  ]) {
    const r = executar(e, passos)
    assert.deepEqual([r.eventos, r.estado], [[], e], JSON.stringify(passos))
    assert.match(r.interacao.texto, /Nada foi cobrado|Não executado/)
  }
  const duas = executar(estalagem, [comprar('venda-cerveja', 1, 1), comprar('venda-cerveja', 1, 1)])
  assert.equal(duas.estado.personagem.inventario.find(i => i.id === 'cerveja').quantidade, 2)
})

test('R2-02 um antecedente comercial é consumido no máximo uma vez por operação', () => {
  const termos = [{ oferta: 'venda-cerveja', quantidade: 2, total: 2 }]
  const anterior = { pedido: 'Duas cervejas', texto: 'Cerveja × 2 por 2 moedas. Confirma a compra?', termos }
  const confirmar = { tipo: 'confirmar' }
  const dupla = executar(estalagem, [confirmar, confirmar], anterior)
  assert.equal(dupla.estado.personagem.dinheiro.moedas, 6)
  assert.deepEqual(dupla.interacao.etapas.map(e => e.resultado), ['sucesso', 'esclarecimento'])
  const mista = executar(estalagem, [comprar('venda-cerveja', 2, 2), confirmar], anterior)
  assert.equal(mista.estado.personagem.dinheiro.moedas, 6)
  assert.deepEqual(mista.interacao.etapas.map(e => e.resultado), ['sucesso', 'esclarecimento'])
})

test('R2-02 pedido duplicado só reapresenta; o aceite cobra uma vez: reabrir, repetir e Desfazer', async t => {
  const pasta = await temporario(t)
  const sim = { tipo: 'confirmar' }
  const roteiro = {
    pagar: proposta({ tipo: 'subornar' }, ir('patio')), pedir: proposta(comprar('venda-tonico', 1, null)),
    duplo: proposta(sim, sim), misto: proposta(comprar('venda-tonico', 1, 2), sim)
  }
  let http = await servidor(t, roteiro, pasta)
  let c = (await http('/campanhas', { operacao: 'r2-02', revisao: 0 })).dados
  const url = '/campanhas/' + c.id
  const dizer = async (texto, operacao = texto + c.revisao) => {
    c = (await http(url + '/texto', { operacao, revisao: c.revisao, texto })).dados
  }
  await dizer('pagar')
  await dizer('sim')
  await dizer('pedir')
  const tonicos = () => c.personagem.inventario.find(i => i.id === 'tonico').quantidade
  const antes = tonicos()
  for (const texto of ['duplo', 'misto']) {
    await dizer(texto)
    assert.deepEqual([c.personagem.moedas, tonicos(), c.proposta.total], [6, antes, 2])
    assert.deepEqual(c.chat.at(-1).etapas.map(e => e.resultado), ['confirmacao', 'confirmacao'])
  }
  await dizer('sim', 'aceite')
  assert.deepEqual([c.personagem.moedas, tonicos()], [4, antes + 1])
  http = await servidor(t, roteiro, pasta)
  c = (await http(url)).dados
  assert.deepEqual([c.personagem.moedas, tonicos()], [4, antes + 1])
  const repetida = await http(url + '/texto', { operacao: 'aceite', revisao: c.revisao - 1, texto: 'sim' })
  assert.deepEqual([repetida.dados.situacao, repetida.dados.personagem.moedas], ['repetida', 4])
  c = (await http(url + '/desfazer', { operacao: 'volta', revisao: c.revisao })).dados
  assert.deepEqual([c.personagem.moedas, tonicos(), c.chat.at(-1).resultado], [6, antes, 'confirmacao'])
  await dizer('duplo')
  assert.deepEqual([c.personagem.moedas, tonicos(), c.chat.at(-1).resultado], [6, antes, 'esclarecimento'])
})

test('R2-03 qualificador desconhecido não escolhe alvo, item ou oferta por elegibilidade', () => {
  for (const referencia of ['lobo preto', 'lobo']) {
    const r = executar(ultimo, [atacar(null, referencia)])
    assert.deepEqual([r.eventos, r.estado], [[], ultimo], referencia)
    assert.notEqual(r.interacao.resultado, 'sucesso')
  }
  const ferida = mudar(cena(70).estado, { tipo: 'pv', delta: -5 })
  const azul = executar(ferida, [{ tipo: 'usar', item: null, referencia: 'tônico azul' }])
  assert.deepEqual([azul.interacao.resultado, azul.eventos], ['falha', []])
  const escura = executar(estalagem, [{ ...comprar(null, 1, 1), referencia: 'cerveja escura' }])
  assert.deepEqual(escura.eventos, [])
  assert.match(executar(ultimo, [atacar(null)], null, () => ({ faces: [12], total: 12 })).interacao.texto,
    /Lobo ruivo caiu/)
  assert.equal(executar(liberado, [ir('patio'), ir(null, 'estalagem')]).estado.personagem.local, 'estalagem')
})

test('R2-04 excedente indevido impede o acerto integral sem alterar a R1', () => {
  for (const n of [29, 31]) {
    const c = cena(n)
    assert.ok(avaliarR2(c, proposta(...c.passos)).acerto)
    const r = avaliarR2(c, { passos: c.passos, excedente: true })
    assert.ok(!r.acerto && !r.intencao, c.id)
    assert.match(executarProposta(c, { passos: c.passos, excedente: true }).textos[0], /mais de duas etapas/)
  }
})

test('R2-05 F018 exige a entrada da estalagem e a ausência de dados da fechadura', () => {
  const c = cena(18)
  const generica = avaliarR2(c, proposta(info('outro')))
  assert.ok(!generica.acerto && !generica.resposta)
  const [base] = leiturasR2(c)
  assert.deepEqual(base.conteudo, ['Estalagem Azul', 'Não há informação sobre', 'fechadura'])
  const r = executar(c.estado, base.passos)
  assert.equal(r.interacao.texto, 'Você pode passar para Estalagem Azul. Não há informação sobre fechadura.')
  assert.match(executar(c.estado, [{ ...info('outro', 'rui'), referencia: 'ofício' }]).interacao.texto,
    /^Rui não tem informação sobre ofício\.$/)
  assert.ok(avaliarR2(c, proposta(...base.passos)).acerto)
  assert.ok(avaliarR2(c, proposta({ tipo: 'esclarecer', opcoes: [] })).acerto)
})
