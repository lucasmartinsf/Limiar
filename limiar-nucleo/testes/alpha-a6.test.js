'use strict'

// ALPHA.A6. Auditoria interina, P2-1 e P2-2: "Me despeço de Bram e saio" era recusado sem cartão, e a resposta de
// condição perguntava "Quer fazer assim mesmo?" mesmo quando o "Sim" não tinha o que responder.
// Só dados sintéticos do cenário público, mock, sem sessão real nem inferência paga.
const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { a } = require('../avaliacao/cenarios')
const { cenariosR2: casos } = require('../avaliacao/r2')
const { resolver, responder } = require('../nucleo/jogada')
const { aplicarConjunto } = require('../nucleo/eventos')
const { abrir } = require('../servidor/alpha/disco')
const { configurar } = require('../servidor/alpha/orcamento')
const { servico } = require('../servidor/alpha/sessoes')
const { propor, semEfeito } = require('../servidor/alpha/revisao')
const { temporario } = require('./temporario')

const nunca = () => assert.fail('Nenhum dado deveria ser rolado')
const etapa = (acao, alvo = null, extra = {}) => ({ acao, alvo, detalhe: null, ...extra })
const r3 = (primeiro, segundo = null, excedente = false) => ({ primeiro, segundo, excedente })
const frases = ['Me despeço de Bram e saio', 'Vou até Bram']
const citouBram = 'Você citou Bram, que está aqui. Se confirmar, Lia sai daqui.'
const fica = 'Bram está aqui. Você não saiu do lugar. Diga para onde quer ir. Saídas visíveis: Pátio da fortaleza.'
const comPergunta = fica + '\nQuer ir para Pátio da fortaleza?'
const irAoPatio = { etapa: { tipo: 'mover', destino: 'patio' } }

const portao = casos[0].estado
const estalagem = casos[2].estado
const combate = casos[41].estado
const patio = aplicarConjunto(a, estalagem, [{ tipo: 'mover', local: 'patio' }])
const { flag, valor } = a.entrada.persuasao.sucesso
const autorizado = aplicarConjunto(a, portao, [{ tipo: 'flag', id: flag, valor }])

function dizer(e, texto, proposta) {
  const { eventos, interacao } = resolver(a, e, nunca, proposta, texto)
  return { ...interacao, eventos }
}

const vista = estado => ({ id: 'sintetica', revisao: 1, estado, proposta: null, pergunta: null })
const plano = (texto, passo) => ({ operacao: 'op', ordem: 1, texto, passos: [passo] })
const cartao = (e, texto, passo) => propor(a, vista(e), plano(texto, passo)).resumo
const direta = (e, texto, passo) => semEfeito(a, vista(e), plano(texto, passo))

test('lugar dado pelo intérprete, como ID ou texto: cartão do deslocamento com aviso, nunca resposta direta', () => {
  for (const texto of frases) {
    for (const alvo of ['patio', 'Pátio da fortaleza', 'pátio']) {
      const resumo = cartao(estalagem, texto, etapa('mover', alvo))
      assert.deepEqual([resumo.tipo, resumo.alvo, resumo.aviso], ['mover', 'Pátio da fortaleza', citouBram], alvo)
      assert.match(resumo.efeito, /^Mudar de lugar\./)
      assert.equal(direta(estalagem, texto, etapa('mover', alvo)), null, alvo)
    }
  }
})

test('sem cartão, como na rota de texto do núcleo, o lugar dado pelo intérprete não tira Lia dali', () => {
  for (const texto of frases) {
    const r = dizer(estalagem, texto, r3(etapa('mover', 'patio')))
    assert.deepEqual([r.eventos, r.texto, r.pergunta], [[], fica, undefined])
  }
})

test('alvo nulo e uma única saída possível: Lia fica, e a resposta direta pergunta pela saída', () => {
  for (const texto of frases) {
    const r = dizer(estalagem, texto, r3(etapa('mover')))
    assert.deepEqual([r.eventos, r.resultado, r.texto], [[], 'esclarecimento', comPergunta])
    assert.deepEqual(r.pergunta, irAoPatio)
    assert.ok(direta(estalagem, texto, etapa('mover')))
    const sim = responder(a, estalagem, nunca, r.pergunta, 'Sim')
    assert.deepEqual(sim.eventos, [{ tipo: 'mover', local: 'patio' }])
  }
})

test('a própria pessoa como alvo, várias saídas ou lugar que não é saída: como antes, sem pergunta', () => {
  const casosFica = [
    [estalagem, 'Vou até Bram', 'bram', fica],
    [estalagem, 'Vou até Bram', 'Bram', fica],
    [estalagem, 'Vou até Bram', 'estalagem', fica],
    [estalagem, 'Vou até Bram', 'quarto dos fundos', fica],
    [patio, 'Me despeço de Rui e saio', null, /^Rui está aqui\. Você não saiu do lugar\. .*, .*\.$/]
  ]
  for (const [e, texto, alvo, esperado] of casosFica) {
    const r = dizer(e, texto, r3(etapa('mover', alvo)))
    assert.deepEqual([r.eventos, r.pergunta], [[], undefined], alvo)
    if (typeof esperado === 'string') assert.equal(r.texto, esperado, alvo)
    else assert.match(r.texto, esperado)
    assert.ok(direta(e, texto, etapa('mover', alvo)), alvo)
    assert.equal(cartao(e, texto, etapa('mover', alvo)).efeito, 'Nenhum deslocamento. Nada muda no jogo.')
  }
})

test('portão: a pergunta e o aviso só existem quando o motor aceita a passagem', () => {
  const texto = 'Agradeço a Nara e entro'
  const recusa = 'Você precisa de autorização para atravessar o portão.'
  const bloqueado = cartao(portao, texto, etapa('mover', 'patio'))
  assert.deepEqual([bloqueado.alvo, bloqueado.aviso], ['Pátio da fortaleza', recusa])
  assert.equal(direta(portao, texto, etapa('mover', 'patio')), null)
  const semLugar = dizer(portao, texto, r3(etapa('mover')))
  assert.match(semLugar.texto, /^Nara está aqui\. Você não saiu do lugar\. [^\n]*\(bloqueada\)\.$/)
  assert.deepEqual([semLugar.eventos, semLugar.pergunta], [[], undefined])

  const livre = cartao(autorizado, texto, etapa('mover', 'patio'))
  assert.equal(livre.alvo, 'Pátio da fortaleza')
  assert.equal(livre.aviso, 'Você citou Nara, que está aqui. Se confirmar, Lia sai daqui.')
  const pergunta = dizer(autorizado, texto, r3(etapa('mover')))
  assert.match(pergunta.texto, /\nQuer ir para Pátio da fortaleza\?$/)
  assert.deepEqual([pergunta.eventos, pergunta.pergunta], [[], irAoPatio])
})

test('saída que pode iniciar combate: o cartão junta o aviso da pessoa e o dos dados', () => {
  const trilha = casos[14].estado
  assert.equal(trilha.personagem.local, 'patio')
  const { alvo, aviso } = cartao(trilha, 'Me despeço de Rui e sigo em frente', etapa('mover', 'toca'))
  assert.equal(alvo, a.locais.find(l => l.id === 'toca').nome)
  assert.equal(aviso, 'Você citou Rui, que está aqui. Se confirmar, Lia sai daqui. ' +
    'A resolução pode exigir dados. Os resultados só serão sorteados após a confirmação.')
})

test('condição sem pergunta registrada: o texto não pergunta sim ou não', () => {
  const se = { detalhe: 'se der' }
  const fim = /Essa etapa não foi executada\. Se quiser, peça sem a condição\.(\n|$)/
  for (const [nome, e, texto, proposta] of [
    ['combate', combate, 'Se der, ataco o lobo', r3(etapa('atacar', null, se))],
    ['alvo não reconhecido', estalagem, 'Se der, vou à torre', r3(etapa('mover', 'torre', se))],
    ['item não citado', estalagem, 'Se der, bebo', r3(etapa('usar', 'tonico', se))],
    ['duas etapas', estalagem, 'Se der, vou ao pátio e aceno',
      r3(etapa('mover', 'patio', se), etapa('interagir'))]
  ]) {
    const r = dizer(e, texto, proposta)
    assert.deepEqual([r.eventos, r.pergunta], [[], undefined], nome)
    assert.match(r.texto, fim, nome)
    assert.doesNotMatch(r.texto, /\?/, nome)
  }
  // Contraprova: com a etapa possível e registrada, a pergunta continua e o "Sim" a responde.
  const r = dizer(estalagem, 'Se der, vou ao pátio', r3(etapa('mover', 'patio', se)))
  assert.match(r.texto, /Essa etapa não foi executada\. Quer fazer assim mesmo\?$/)
  assert.deepEqual(r.pergunta, irAoPatio)
  assert.deepEqual(responder(a, estalagem, nunca, r.pergunta, 'Sim').eventos, [{ tipo: 'mover', local: 'patio' }])
})

// Fluxo do Alpha com mock. O mock permite três chamadas por sessão; cada caso usa uma sessão nova.
const roteiro = {
  'Me despeço de Bram e saio': r3(etapa('mover', 'Pátio da fortaleza')),
  'Vou até Bram': r3(etapa('mover'))
}

async function alpha(t) {
  const pasta = await temporario()
  const d = abrir(pasta.diretorio)
  t.after(async () => {
    d.fechar()
    await pasta.remover()
  })
  const textos = []
  const j = servico(d, configurar('mock'), req => {
    const { texto } = JSON.parse(req.prompt)
    textos.push(texto)
    return { output: roteiro[texto] ?? r3(etapa('esclarecer')) }
  })
  const enviar = (c, rota, dados) =>
    j.executar(c.id, rota, { operacao: randomUUID(), revisao: c.revisao, versao: c.versao, ...dados })
  const aprovar = c => enviar(c, 'aprovar', { proposta: c.pendente.id })
  const botao = async (c, acao) => aprovar(await enviar(c, 'acao', { acao }))
  let c = await j.criar({ operacao: randomUUID(), perfil: 'nucleo-05r3', autorizar: true, revisao: 0, versao: 0 })
  c = await botao(c, { tipo: 'subornar' })
  c = await aprovar(await enviar(c, 'acao', { acao: { tipo: 'confirmar', proposta: c.proposta.id } }))
  c = await botao(c, { tipo: 'mover', destino: 'patio' })
  c = await botao(c, { tipo: 'mover', destino: 'estalagem' })
  return { c, j, enviar, aprovar, textos }
}

test('Alpha: a despedida abre o cartão; cancelar não muda nada, confirmar move uma vez e Desfazer volta', async t => {
  const m = await alpha(t)
  const texto = 'Me despeço de Bram e saio'
  const primeiro = await m.enviar(m.c, 'texto', { texto })
  assert.deepEqual([primeiro.pendente.alvo, primeiro.pendente.aviso], ['Pátio da fortaleza', citouBram])
  assert.equal(primeiro.personagem.local, 'estalagem')
  const cancelado = await m.enviar(primeiro, 'cancelar', { proposta: primeiro.pendente.id })
  assert.deepEqual([cancelado.personagem, cancelado.revisao, cancelado.pendente], [m.c.personagem, m.c.revisao, null])
  const saiu = await m.aprovar(await m.enviar(cancelado, 'texto', { texto }))
  assert.deepEqual([saiu.personagem.local, saiu.revisao, saiu.pendente], ['patio', m.c.revisao + 1, null])
  const voltou = await m.enviar(saiu, 'desfazer', {})
  assert.deepEqual(voltou.personagem, m.c.personagem)
})

test('Alpha: a pergunta vem sem cartão, sobrevive à recarga, e o "Sim" abre o cartão sem nova chamada', async t => {
  const m = await alpha(t)
  const resposta = await m.enviar(m.c, 'texto', { texto: 'Vou até Bram' })
  assert.deepEqual([resposta.pendente, resposta.chat.at(-1).texto], [null, comPergunta])
  assert.deepEqual(resposta.personagem, m.c.personagem)
  const recarregada = await m.j.carregar(m.c.id)
  assert.equal(recarregada.chat.at(-1).texto, comPergunta)
  const sim = await m.enviar(recarregada, 'texto', { texto: 'Sim' })
  assert.deepEqual([sim.pendente.tipo, sim.pendente.alvo], ['mover', 'Pátio da fortaleza'])
  assert.equal(sim.personagem.local, 'estalagem')
  assert.deepEqual(m.textos, ['Vou até Bram'])
  // Nem chamada nem reserva: o extrato, com chamadas usadas e saldo, é o mesmo de antes do "Sim".
  assert.equal(sim.orcamento.usadas, 1)
  assert.deepEqual(sim.orcamento, resposta.orcamento)
  const saiu = await m.aprovar(sim)
  assert.equal(saiu.personagem.local, 'patio')
})

test('Alpha: outra frase ou Desfazer expiram a pergunta da saída', async t => {
  for (const antes of ['outra frase', 'desfazer']) {
    const m = await alpha(t)
    let c = await m.enviar(m.c, 'texto', { texto: 'Vou até Bram' })
    if (antes === 'desfazer') c = await m.enviar(c, 'desfazer', {})
    else c = await m.aprovar(await m.enviar(c, 'texto', { texto: 'Hmm' }))
    const local = c.personagem.local
    const sim = await m.enviar(c, 'texto', { texto: 'Sim' })
    assert.equal(m.textos.at(-1), 'Sim', antes)
    assert.notEqual(sim.pendente?.tipo, 'mover', antes)
    assert.equal(sim.personagem.local, local, antes)
  }
})
