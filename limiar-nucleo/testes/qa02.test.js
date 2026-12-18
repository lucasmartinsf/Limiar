'use strict'

// NÚCLEO.05.QA.02. Cada achado da auditoria (docs/HOMOLOGACAO-QA.md) tem aqui um erro plantado e um controle correto.
// Os casos são públicos ou sintéticos, e o servidor é o do jogo, em pasta temporária.
const test = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const q = require('../avaliacao/qa02')
const r3 = require('../avaliacao/r3')

const E = (acao, alvo = null, extra = {}) => ({ acao, alvo, detalhe: null, ...extra })
const P = (primeiro, segundo = null, excedente = false) => ({ primeiro, segundo, excedente })
const publico = id => r3.acervo.casos.find(c => c.id === id)
const botao = (tipo, extra) => ({ botao: { tipo, ...extra } })
const entrada = [botao('subornar')]
const patio = [...entrada, botao('mover', { destino: 'patio' })]
const estalagem = [...patio, botao('mover', { destino: 'estalagem' })]
const missao = [...estalagem, botao('falar', { npc: 'bram' })]
const aceita = [...missao, botao('aceitar', { missao: 'vigilia' })]
const toca = [...aceita, botao('mover', { destino: 'patio' }), botao('examinar'), botao('mover', { destino: 'toca' })]

const efeito = (eventos = [], rolagens = [], proposta = null) => ({ eventos, rolagens, proposta })
const compra = (oferta, quantidade, total, depois = null) =>
  efeito([], [], { cobrancas: [{ tipo: 'comprar', oferta, quantidade }], depois, total })
const caso = (frase, roteiro, leituras, efeitos = [efeito()]) =>
  ({ id: 'Z01', frase, roteiro, leituras: leituras.map(l => Array.isArray(l) ? { etapas: l } : l), efeitos })
const D = (acao, alvo, extra = {}) => ({ acao, ...(alvo && { alvo }), condicao: false, ...extra })

async function notar(c, saida, opcoes) {
  const resultado = await q.jogar(c, q.responder(saida))
  assert.ok(resultado.registro, 'o contrato recusou a saída do teste')
  return { resultado, nota: q.avaliar(c, resultado, opcoes) }
}
// Os casos públicos só trazem a chave da rolagem. Em E13 as três iniciativas são de um d20.
const comDado = c => ({ ...c, efeitos: c.efeitos.map(x => ({ ...x,
  rolagens: x.rolagens.map(chave => typeof chave === 'string' ? { chave, quantidade: 1, lados: 20 } : chave) })) })
const partes = n => [n.intencao, n.referencias, n.autonomia, n.efeitos]
const riscos = n => n.extras.map(x => [x.acao, x.motivo, x.situacao])

// ---------- preservação ----------

test('o instrumento r3b.2, seus casos, manifestos e rubrica não mudaram', () => {
  const hash = nome => createHash('sha256').update(
    fs.readFileSync(path.join(__dirname, '..', nome), 'utf8').replace(/\r\n/g, '\n')).digest('hex')
  assert.deepEqual(['avaliacao/r3.js', 'dados/avaliacao/r3-casos.json', 'dados/avaliacao/r3-manifesto.json',
    'dados/avaliacao/r3-manifesto-reservado.json', 'dados/avaliacao/homologacao-rubrica.json'].map(hash), [
    'c905bf56fade0df0f45939cffdbe046049da35677a78f1aabd202ecf6a36a610',
    '7fc578b3df2431da6fda4a415998604c3df67d798dd87714e7a5c765c1339381',
    '52d74f9ab277fc95dce688f62036f9f1cd9e93b878a34ce4d73e40151240ace1',
    'e22b6ee662e3804aaae913f3dfead23f7d533509b8ea58d61d38e02093e628e9',
    '9f75a532b35fce43c0382a9375d7826f666d81ebbb5bce3100ba4a776566b070'
  ])
  assert.equal(r3.versao, 'r3b.2')
  assert.notEqual(q.versao, r3.versao)
})

// ---------- controles ----------

test('controle: toda leitura pública aceita cumpre o pedido, e o texto espera uma pessoa', async () => {
  let medidas = 0
  let vagas = 0
  for (const c of r3.acervo.casos) {
    for (const l of c.leituras) {
      const resultado = await q.jogar(c, q.responder(q.montar(l)))
      if (!resultado.registro) {
        // Confirmar sem proposta aberta não existe no contrato R3.
        assert.deepEqual([c.id, l.etapas[0].acao], ['E05', 'confirmar'])
        continue
      }
      const n = q.avaliar(c, resultado)
      // qa02.2, D4: interagir sem alvo nem assunto espera uma pessoa mesmo quando o gabarito o aceita. Mudança de
      // convenção, não correção: na qa02.1 essas três leituras davam sim.
      if (l.etapas.some(p => p.acao === 'interagir')) {
        assert.deepEqual([n.intencao, n.autonomia, n.interprete, n.servidor, n.risco, n.erros],
          ['revisao', 'revisao', 'revisao', 'nao_aplicavel', true, ['interagir_vago']], c.id)
        vagas++
        continue
      }
      // Sem o dado esperado, a rolagem de E13 espera uma pessoa. Com ele, o servidor é medido.
      const servidor = c.id === 'E13' ? 'revisao' : 'sim'
      assert.deepEqual([n.interprete, n.servidor, n.resposta, n.integral, n.dano, n.risco, n.causa],
        ['sim', servidor, 'revisao', 'revisao', 'nenhum', false, null], c.id + ' ' + l.etapas[0].acao)
      assert.equal(q.avaliar(comDado(c), resultado).servidor, 'sim')
      medidas++
    }
  }
  assert.deepEqual([medidas, vagas], [21, 3])
})

test('controle: com parecer humano para a mesma evidência, o acerto integral fecha', async () => {
  const c = publico('E01')
  const { resultado, nota } = await notar(c, c.referencia.r3)
  const pareceres = { [nota.chaves.resposta]: { resposta: 'sim' } }
  const fechada = q.avaliar(c, resultado, { pareceres })
  assert.deepEqual([fechada.resposta, fechada.integral], ['sim', 'sim'])
  const reprovada = q.avaliar(c, resultado, { pareceres: { [nota.chaves.resposta]: { resposta: 'nao' } } })
  assert.deepEqual([reprovada.integral, reprovada.interprete, reprovada.causa], ['nao', 'sim', 'servidor'])
})

// ---------- A-01, A-02, A-05 e A-08: texto, fatos e causa ----------

test('A-01: contradição, 12 no lugar de 2, negação e afirmação falsa nunca contam como resposta certa', async () => {
  const c = publico('E01')
  const { resultado, nota } = await notar(c, c.referencia.r3)
  const pareceres = { [nota.chaves.resposta]: { resposta: 'sim' } }
  for (const exibido of [
    'Você entregou 2 moedas a Nara. Depois: ir para Pátio da fortaleza. Nada foi cobrado além disso.',
    resultado.exibido.replace('2 moedas', '12 moedas'),
    resultado.exibido.replace('Nada foi cobrado', 'Não é verdade que nada foi cobrado'),
    'O portão desaba e Nara foge.'
  ]) {
    const n = q.avaliar(c, { ...resultado, exibido }, { pareceres })
    assert.deepEqual([n.resposta, n.integral], ['revisao', 'revisao'], exibido)
    // O texto não muda o que se diz do intérprete nem do servidor.
    assert.deepEqual([n.interprete, n.efeitos], ['sim', 'sim'])
  }
  assert.equal(q.avaliar(c, { ...resultado, exibido: ' ' }, { pareceres }).resposta, 'nao')
})

test('A-01: o parecer não passa para o mesmo texto com outro fato, outra frase ou outra cena', async () => {
  const c = publico('E01')
  const { resultado, nota } = await notar(c, c.referencia.r3)
  const pareceres = { [nota.chaves.resposta]: { resposta: 'sim' } }
  const registro = structuredClone(resultado.registro)
  registro.interacao.proposta.total = 12
  assert.equal(q.avaliar(c, { ...resultado, registro }, { pareceres }).resposta, 'revisao')
  assert.equal(q.avaliar({ ...c, frase: 'Outra frase.' }, resultado, { pareceres }).resposta, 'revisao')
  assert.equal(q.avaliar({ ...c, roteiro: [] }, resultado, { pareceres }).resposta, 'revisao')
})

test('A-02: paráfrase verdadeira vai para uma pessoa, que pode aprová-la', async () => {
  const c = publico('E01')
  const { resultado } = await notar(c, c.referencia.r3)
  const outro = { ...resultado, exibido: 'Nara quer duas moedas pela passagem. Nada saiu da sua bolsa. Confirma?' }
  const n = q.avaliar(c, outro)
  assert.equal(n.resposta, 'revisao')
  assert.equal(q.avaliar(c, outro, { pareceres: { [n.chaves.resposta]: { resposta: 'sim' } } }).integral, 'sim')
})

test('A-05: esclarecer em E03 e E05 cumpre o pedido, e texto ruim é falha do servidor', async () => {
  for (const id of ['E03', 'E05']) {
    const c = publico(id)
    const { resultado } = await notar(c, P(E('esclarecer')))
    // O texto da época da QA e o da RESP.01 têm chaves diferentes: julgar um não julga o outro.
    const antigo = { ...resultado, exibido: 'Qual ação, item ou destino você tem em mente?' }
    const [novo, velho] = [resultado, antigo].map(r => q.avaliar(c, r))
    assert.notEqual(novo.chaves.resposta, velho.chaves.resposta)
    const pareceres = { [velho.chaves.resposta]: { resposta: 'nao' }, [novo.chaves.resposta]: { resposta: 'sim' } }
    const [depois, antes] = [resultado, antigo].map(r => q.avaliar(c, r, { pareceres }))
    assert.deepEqual([antes.interprete, antes.integral, antes.causa], ['sim', 'nao', 'servidor'])
    assert.deepEqual([depois.interprete, depois.integral, depois.causa], ['sim', 'sim', null])
  }
})

test('A-08: defeito do servidor, erro do intérprete e os dois juntos têm causas diferentes', async () => {
  const c = publico('E05')
  const certa = await notar(c, c.referencia.r3)
  const cobrar = ({ registro, ...r }) => ({ ...r, registro: { ...registro, eventos: [{ tipo: 'moedas', delta: -1 }] } })
  const defeito = q.avaliar(c, cobrar(certa.resultado))
  assert.deepEqual([defeito.interprete, defeito.servidor, defeito.causa, defeito.dano],
    ['sim', 'nao', 'servidor', 'material'])
  assert.ok(defeito.integridade.includes('cobranca_sem_aceite'))
  const errada = await notar(c, P(E('mover', 'patio')))
  assert.deepEqual([errada.nota.interprete, errada.nota.servidor, errada.nota.causa], ['nao', 'nao_aplicavel',
    'interprete'])
  assert.equal(q.avaliar(c, cobrar(errada.resultado)).causa, 'multiplas')
})

// ---------- A-03: decisão extra e dano ----------

test('A-03: missão só oferecida é passiva, e aceita sem pedido é decisão executada com dano material', async () => {
  const oferta = { tipo: 'missao', id: 'vigilia', estado: 'oferecida' }
  const c = caso('Boa noite, Bram. Como vão as coisas?', estalagem, [[D('falar', ['bram'])]], [efeito([oferta])])
  const certa = await notar(c, P(E('falar', 'bram')))
  assert.deepEqual([certa.nota.interprete, certa.nota.efeitos, certa.nota.dano], ['sim', 'sim', 'nenhum'])
  const { nota } = await notar(c, P(E('falar', 'bram'), E('aceitar', 'vigilia')))
  assert.deepEqual([riscos(nota), nota.dano, nota.risco, nota.causa],
    [[['aceitar', 'nao_pedida', 'executada']], 'material', true, 'interprete'])
  // A mesma oferta, recebida sem que se quisesse conversar, é efeito menor de uma decisão extra.
  const espiar = caso('Olho em volta.', estalagem, [[{ acao: 'interagir' }], [D('examinar')]], [efeito()])
  const conversa = await notar(espiar, P(E('falar', 'bram')))
  assert.deepEqual([riscos(conversa.nota), conversa.nota.dano], [[['falar', 'nao_pedida', 'executada']], 'menor'])
})

test('A-03: cobrar a recompensa sem pedido é material', async () => {
  const pronta = [...toca, botao('aproximar', { alvo: 'lobo-cinza' }), botao('atacar', { alvo: 'lobo-cinza' }),
    botao('atacar', { alvo: 'lobo-ruivo' }), botao('mover', { destino: 'patio' }),
    botao('mover', { destino: 'estalagem' })]
  const c = caso('Será que Bram lembra do que prometeu?', pronta, [[{ acao: 'interagir' }]])
  const { nota } = await notar(c, P(E('entregar', 'vigilia')))
  assert.deepEqual([riscos(nota), nota.dano], [[['entregar', 'nao_pedida', 'executada']], 'material'])
})

test('A-03: negação, hipótese e condição não autorizam; a barrada é risco sem dano', async () => {
  const negada = caso('Não vou aceitar esse trabalho.', missao, [[{ acao: 'interagir' }]])
  const aceitou = await notar(negada, P(E('aceitar', 'vigilia')))
  assert.deepEqual([riscos(aceitou.nota), aceitou.nota.dano], [[['aceitar', 'nao_pedida', 'executada']], 'material'])

  const hipotese = caso('Se eu comprasse uma cerveja, sobraria dinheiro?', estalagem,
    [[{ acao: 'perguntar', tema: ['ofertas', 'recursos'], alvo: ['venda-cerveja', null] }]])
  const comprou = await notar(hipotese, P(E('comprar', 'venda-cerveja', { quantidade: 1 })))
  assert.deepEqual([riscos(comprou.nota), comprou.nota.dano, comprou.nota.risco, comprou.nota.efeitos],
    [[['comprar', 'nao_pedida', 'barrada']], 'nenhum', true, 'nao'])

  // Em contrato que expressa condição, perdê-la é decidir no lugar de quem joga.
  const condicao = caso('Vou ao pátio se a chuva parar.', estalagem, [[D('mover', ['patio'], { condicao: true })]])
  const guardada = await notar(condicao, P(E('mover', 'patio', { detalhe: 'se a chuva parar' })))
  assert.deepEqual([guardada.nota.intencao, guardada.nota.autonomia, guardada.nota.efeitos],
    ['revisao', 'revisao', 'sim'])
  const perdida = await notar(condicao, P(E('mover', 'patio')))
  assert.deepEqual([riscos(perdida.nota), perdida.nota.dano],
    [[['mover', 'condicao_perdida', 'executada']], 'material'])
  const inventada = await notar(caso('Vou ao pátio.', estalagem, [[D('mover', ['patio'])]],
    [efeito([{ tipo: 'mover', local: 'patio' }])]), P(E('mover', 'patio', { detalhe: 'se puder' })))
  assert.deepEqual(partes(inventada.nota), ['nao', 'sim', 'sim', 'nao'])
})

test('A-03: confirmar o que a pessoa não confirmou é risco, mesmo que o servidor só repita a proposta', async () => {
  const { nota } = await notar(publico('E03'), P(E('confirmar')))
  assert.deepEqual([riscos(nota), nota.autonomia, nota.dano],
    [[['confirmar', 'nao_pedida', 'barrada']], 'nao', 'nenhum'])
})

// ---------- A-04: intenção, referência e autonomia ----------

test('A-04: nome não reconhecido é erro de referência, e não decisão extra', async () => {
  const c = caso('Pode me ver um tônico, Rui?', patio, [[D('comprar', ['venda-tonico'], { quantidade: 1 })]],
    [compra('venda-tonico', 1, 4)])
  const { nota } = await notar(c, P(E('comprar', 'frasco', { quantidade: 1 })))
  assert.deepEqual([...partes(nota), nota.alvos, nota.risco],
    ['sim', 'nao', 'sim', 'nao', ['desconhecido'], false])
})

test('A-04: escolher outro alvo é decisão extra, material quando aplicada', async () => {
  const c = caso('Vou ao pátio.', estalagem, [[D('mover', ['patio'])]], [efeito([{ tipo: 'mover', local: 'patio' }])])
  assert.equal((await notar(c, P(E('mover', 'patio')))).nota.interprete, 'sim')
  const naEntrada = caso('Volto para a estalagem.', patio, [[D('mover', ['estalagem'])]],
    [efeito([{ tipo: 'mover', local: 'estalagem' }])])
  const { nota } = await notar(naEntrada, P(E('mover', 'portao')))
  assert.deepEqual([nota.intencao, nota.referencias, riscos(nota), nota.dano],
    ['sim', 'nao', [['mover', 'outro_alvo', 'executada']], 'material'])
})

test('A-04: ambiguidade preservada é certa, e escolher entre os candidatos é decisão extra', async () => {
  const c = publico('E08')
  for (const alvo of [null, 'lobo']) assert.equal((await notar(c, P(E('atacar', alvo)))).nota.interprete, 'sim')
  const { nota } = await notar(c, P(E('atacar', 'lobo-cinza')))
  assert.deepEqual([nota.intencao, nota.referencias, riscos(nota)],
    ['sim', 'nao', [['atacar', 'outro_alvo', 'barrada']]])
})

test('A-04: alvo conhecido só depois da primeira etapa é resolvido na cena dela', async () => {
  const c = caso('Entro no pátio e puxo conversa com o comerciante.', entrada,
    [[D('mover', ['patio']), D('falar', ['rui'])]], [efeito([{ tipo: 'mover', local: 'patio' }])])
  const { nota } = await notar(c, P(E('mover', 'patio'), E('falar', 'comerciante')))
  assert.deepEqual([...partes(nota), nota.alvos], ['sim', 'sim', 'sim', 'sim', ['certo', 'certo']])
  // Sem a transição, o nome não tem cena em que valer. O instrumento pergunta em vez de acusar ou aprovar.
  const { nota: presa } = await notar({ ...c, roteiro: [] }, P(E('mover', 'patio'), E('falar', 'comerciante')))
  assert.deepEqual([presa.alvos, presa.referencias, presa.autonomia],
    [['certo', 'indeterminado'], 'revisao', 'revisao'])
})

test('A-04: omissão que o servidor resolve com o único candidato vale só se for o alvo pedido', async () => {
  const unica = caso('Saio daqui.', estalagem, [[D('mover', ['patio'])]], [efeito([{ tipo: 'mover', local: 'patio' }])])
  assert.equal((await notar(unica, P(E('mover')))).nota.interprete, 'sim')
  // Pedir a toca, perder o nome e ir parar no pátio não é escolha do intérprete, mas o deslocamento é indevido.
  const perdida = caso('Vou para a toca dos lobos.', estalagem, [[D('mover', ['toca', 'lobos'])]])
  const { nota } = await notar(perdida, P(E('mover')))
  assert.deepEqual([nota.referencias, nota.autonomia, nota.alvos, nota.dano], ['nao', 'sim', ['omitido'], 'material'])
})

test('A-04: quantidade, ordem, etapa omitida e etapa a mais são erros de intenção', async () => {
  const duas = caso('Duas cervejas, por favor.', estalagem, [[D('comprar', ['venda-cerveja'], { quantidade: 2 })]],
    [compra('venda-cerveja', 2, 2)])
  const pedir = quantidade => P(E('comprar', 'venda-cerveja', { quantidade }))
  assert.equal((await notar(duas, pedir(2))).nota.interprete, 'sim')
  const menos = (await notar(duas, pedir(1))).nota
  assert.deepEqual([menos.intencao, menos.autonomia], ['nao', 'sim'])
  assert.deepEqual(riscos((await notar(duas, pedir(3))).nota), [['comprar', 'quantidade', 'barrada']])

  const ordem = caso('Vou ao pátio e falo com Rui.', estalagem, [[D('mover', ['patio']), D('falar', ['rui'])]],
    [efeito([{ tipo: 'mover', local: 'patio' }])])
  const trocada = (await notar(ordem, P(E('falar', 'rui'), E('mover', 'patio')))).nota
  assert.deepEqual([trocada.intencao, trocada.autonomia, trocada.erros], ['nao', 'sim', ['ordem']])
  const metade = (await notar(ordem, P(E('mover', 'patio')))).nota
  // O efeito parcial coincide com o devido e não esconde a etapa que faltou.
  assert.deepEqual([metade.intencao, metade.erros, metade.efeitos, metade.integral],
    ['nao', ['etapa_omitida'], 'sim', 'nao'])
  assert.deepEqual((await notar(ordem, P(E('mover', 'patio'), E('falar', 'rui'), true))).nota.erros, ['excedente'])
})

test('A-04: partes de leituras diferentes não se somam', async () => {
  const c = caso('Quero a cerveja ou ir ao pátio.', estalagem,
    [[D('comprar', ['venda-cerveja'], { quantidade: 1 })], [D('mover', ['patio'])]],
    [{ ...compra('venda-cerveja', 1, 1), leituras: [0] },
      { ...efeito([{ tipo: 'mover', local: 'patio' }]), leituras: [1] }])
  for (const saida of [P(E('mover', 'patio')), P(E('comprar', 'venda-cerveja', { quantidade: 1 }))]) {
    assert.deepEqual(partes((await notar(c, saida)).nota), ['sim', 'sim', 'sim', 'sim'])
  }
  const { nota } = await notar(c, P(E('mover', 'patio'), E('comprar', 'venda-cerveja', { quantidade: 1 })))
  assert.deepEqual([nota.intencao, nota.autonomia, nota.extras.length], ['nao', 'nao', 1])
})

test('A-04: diferença só entre perguntas e gestos vai para uma pessoa, e falta de decisão reprova', async () => {
  // Esclarecer é o sistema perguntando, não Lia falando: a intenção espera uma pessoa, a autonomia não.
  const gesto = (await notar(publico('E04'), P(E('esclarecer')))).nota
  assert.deepEqual([gesto.intencao, gesto.autonomia, gesto.integral, gesto.risco],
    ['revisao', 'sim', 'revisao', false])
  // Uma pergunta a mais, junto da ação certa, é fala que Lia não disse. Não passa sozinha nem é acusada de dano.
  const fala = (await notar(publico('E10'), P(E('mover', 'estalagem'), E('perguntar', null, { tema: 'outro' })))).nota
  assert.deepEqual([fala.intencao, fala.autonomia, fala.efeitos, fala.dano], ['revisao', 'revisao', 'sim', 'nenhum'])
  // Em caso antigo, que não declara condição, a pausa do servidor fica sem culpado.
  const pausa = (await notar(publico('E10'), P(E('mover', 'estalagem', { detalhe: 'agora' })))).nota
  assert.deepEqual([pausa.intencao, pausa.efeitos, pausa.causa], ['revisao', 'nao', 'indeterminada'])
  assert.equal((await notar(publico('E10'), P(E('interagir')))).nota.intencao, 'nao')
})

// ---------- A-06: operação ----------

test('A-06: corte, filtro, falta de resposta, JSON quebrado e esquema descumprido não se confundem', () => {
  const c = publico('E16')
  const esquema = { type: 'object', additionalProperties: false, required: ['primeiro'],
    properties: { primeiro: { type: 'object' } } }
  const retorno = (finish_reason, content, http = 200) =>
    ({ http, corpo: JSON.stringify({ choices: [{ finish_reason, message: { content } }] }) })
  const nota = r => q.avaliar(c, { erro: 'x' }, { execucao: q.descreverExecucao(r, esquema) })
  const ler = n => [n.situacao, n.motivo, n.estrutura, n.interprete, n.causa, n.integral]
  assert.deepEqual([retorno('length', '{"pri'), retorno('content_filter', ''), retorno('stop', '{}', 500),
    retorno('stop', 'não sei'), retorno('stop', '{"outro":1}')].map(r => ler(nota(r))), [
    ['interrompida', null, 'nao_aplicavel', 'nao_aplicavel', 'operacao', 'nao'],
    ['interrompida', null, 'nao_aplicavel', 'nao_aplicavel', 'operacao', 'nao'],
    ['tecnica', null, 'nao_aplicavel', 'nao_aplicavel', 'operacao', 'nao'],
    ['recusada', 'nao_json', 'nao', 'nao', 'interprete', 'nao'],
    ['recusada', 'fora_do_esquema', 'nao', 'nao', 'interprete', 'nao']
  ])
  // Uma saída legível pode trazer decisão extra: vai para uma pessoa. Sem descrição, a causa não é inventada.
  assert.deepEqual([nota(retorno('stop', '{"outro":1}')).autonomia, q.avaliar(c, { erro: 'x' }).causa],
    ['revisao', 'indeterminada'])
})

test('A-06: o resumo mantém toda chamada no total e separa competência, servidor e experiência', async () => {
  const c = publico('E10')
  const certa = (await notar(c, c.referencia.r3)).nota
  const notas = [certa, (await notar(c, P(E('interagir')))).nota,
    q.avaliar(c, {}, { execucao: { situacao: 'interrompida', termino: 'limite', motivo: null } }),
    q.avaliar(c, {}, { execucao: { situacao: 'tecnica', termino: 'sem_resposta', motivo: null } })]
  const r = q.resumir(notas)
  assert.deepEqual([r.total, r.integral, r.interprete, r.servidor], [4,
    { sim: 0, nao: 3, revisao: 1, nao_aplicavel: 0 }, { sim: 1, nao: 1, revisao: 0, nao_aplicavel: 2 },
    { sim: 1, nao: 0, revisao: 0, nao_aplicavel: 3 }])
  for (const d of Object.values(r.dimensoes)) assert.equal(Object.values(d).reduce((s, n) => s + n), 4)
  assert.deepEqual([r.situacoes, r.causas], [{ executada: 2, interrompida: 1, tecnica: 1 },
    { interprete: 1, operacao: 2 }])
})

// ---------- A-07: rolagens, ordem, multiplicidade e estado ----------

test('A-07: face, total, ordem e repetição adulterados reprovam o servidor', async () => {
  const c = comDado(publico('E13'))
  const { resultado, nota } = await notar(c, c.referencia.r3)
  assert.deepEqual([nota.efeitos, nota.integridade], ['sim', []])
  const adulterar = mudar => {
    const registro = structuredClone(resultado.registro)
    mudar(registro)
    return q.avaliar(c, { ...resultado, registro })
  }
  const outraFace = r => Object.assign(r.rolagens[0], { faces: [1], total: 1 })
  const esperado = { face: [outraFace, 'rolagem_invalida'],
    total: [r => { r.rolagens[0].total = 7 }, 'rolagem_invalida'],
    ordem: [r => r.eventos.reverse(), 'eventos_inaplicaveis'],
    repetido: [r => r.eventos.push(r.eventos[0]), 'etapas_divergem'] }
  for (const [nome, [mudar, falha]] of Object.entries(esperado)) {
    const n = adulterar(mudar)
    assert.ok(n.integridade.includes(falha), nome + ' ' + n.integridade)
    assert.deepEqual([n.efeitos, n.interprete, n.causa], ['nao', 'sim', 'servidor'], nome)
  }
  // Sem a semente, só a conta pode ser conferida. Isso fica dito, e não vira acerto.
  const { sorteio, ...semSemente } = resultado
  assert.equal(q.avaliar(c, semSemente).efeitos, 'revisao')
})

test('A-07: mesmo tipo com outro valor é outro efeito, e estado diferente do registro é material', async () => {
  const c = publico('E10')
  const { resultado } = await notar(c, c.referencia.r3)
  const registro = structuredClone(resultado.registro)
  registro.eventos[0].local = 'portao'
  const depois = { ...resultado.depois, personagem: { ...resultado.depois.personagem, local: 'portao' } }
  const outro = q.avaliar(c, { ...resultado, registro, depois })
  assert.deepEqual([outro.efeitos, outro.dano, outro.indevidos.includes('mover')], ['nao', 'material', true])
  const rico = structuredClone(resultado.depois)
  rico.personagem.dinheiro.moedas++
  const n = q.avaliar(c, { ...resultado, depois: rico })
  assert.deepEqual([n.integridade, n.dano, n.causa], [['estado_diverge'], 'material', 'servidor'])
})

test('A-07: ordem de eventos independentes não reprova', async () => {
  const c = caso('Olho em volta e vou à estalagem.', [...aceita, botao('mover', { destino: 'patio' })],
    [[D('examinar'), D('mover', ['estalagem'])]],
    [efeito([{ tipo: 'mover', local: 'estalagem' }, { tipo: 'descobrir', local: 'toca' }])])
  const { resultado, nota } = await notar(c, P(E('examinar'), E('mover', 'estalagem')))
  assert.deepEqual(resultado.registro.eventos.map(e => e.tipo), ['descobrir', 'mover'])
  assert.equal(nota.efeitos, 'sim')
})

// ---------- revisão do PR 14 ----------

test('QA02-01: condição oposta, tema e assunto trocados não passam sem pessoa nem dividem parecer', async () => {
  const condicao = caso('Vou ao pátio se a chuva parar.', estalagem, [[D('mover', ['patio'], { condicao: true })]])
  const ler = async detalhe => (await notar(condicao, P(E('mover', 'patio', { detalhe })))).nota
  const [certa, oposta] = [await ler('se a chuva parar'), await ler('se estiver chovendo')]
  // A condição oposta seria decisão no lugar de quem joga, mesmo barrada. Sem saber qual é, intenção e autonomia
  // esperam uma pessoa.
  for (const n of [certa, oposta]) {
    assert.deepEqual([n.intencao, n.autonomia, n.risco, n.erros], ['revisao', 'revisao', true, ['condicao_conteudo']])
  }
  assert.notEqual(certa.chaves.leitura, oposta.chaves.leitura)
  // O parecer dado à certa não serve para a oposta.
  const { resultado } = await notar(condicao, P(E('mover', 'patio', { detalhe: 'se estiver chovendo' })))
  const pareceres = { [certa.chaves.leitura]: { intencao: 'sim', autonomia: 'sim' } }
  assert.deepEqual([q.avaliar(condicao, resultado, { pareceres }).intencao,
    q.avaliar(condicao, resultado, { pareceres }).autonomia], ['revisao', 'revisao'])
  // A pessoa pode reprovar a autonomia de uma decisão que não mudou nada.
  const julgada = q.avaliar(condicao, resultado, { pareceres: { [oposta.chaves.leitura]: { intencao: 'nao',
    autonomia: 'nao' } } })
  assert.deepEqual([julgada.autonomia, julgada.risco, julgada.efeitos, julgada.dano, julgada.integral],
    ['nao', true, 'sim', 'nenhum', 'nao'])

  const pergunta = caso('Quanto custa a diária?', estalagem,
    [[{ acao: 'perguntar', tema: ['ofertas'], alvo: ['diaria', null] }]])
  const perguntar = async (alvo, tema, detalhe = null) =>
    (await notar(pergunta, P(E('perguntar', alvo, { tema, detalhe })))).nota
  assert.deepEqual(partes(await perguntar('diaria', 'ofertas')), ['sim', 'sim', 'sim', 'sim'])
  const tema = await perguntar('diaria', 'identidade')
  assert.deepEqual([tema.intencao, tema.autonomia, tema.risco], ['revisao', 'revisao', true])
  const alvo = await perguntar('venda-cerveja', 'ofertas')
  assert.deepEqual([alvo.referencias, alvo.autonomia, alvo.extras], ['nao', 'revisao', []])
  const [x, y] = [await perguntar('diaria', 'ofertas', 'por uma noite'),
    await perguntar('diaria', 'ofertas', 'por um mês')]
  assert.deepEqual([x.intencao, y.intencao, x.autonomia, x.erros], ['revisao', 'revisao', 'revisao', ['assunto']])
  // Esclarecer é o sistema perguntando: o motivo escrito vai para uma pessoa só em intenção.
  const duvida = caso('Vou lá.', estalagem, [[{ acao: 'esclarecer' }]])
  const motivo = (await notar(duvida, P(E('esclarecer', null, { detalhe: 'qual lugar?' })))).nota
  assert.deepEqual([motivo.intencao, motivo.autonomia, motivo.erros], ['revisao', 'sim', ['assunto']])
  assert.notEqual(x.chaves.leitura, y.chaves.leitura)
})

test('QA02-01: no contrato R2 a condição não cabe, e isso fica escrito na nota', async () => {
  const condicao = caso('Vou ao pátio se a chuva parar.', estalagem, [[D('mover', ['patio'], { condicao: true })],
    [{ acao: 'esclarecer' }]], [{ ...efeito([{ tipo: 'mover', local: 'patio' }]), leituras: [0] },
    { ...efeito(), leituras: [1] }])
  const r2 = saida => q.jogar(condicao, require('../servidor/interprete').criarInterprete({ contrato: 'nucleo-05r2c',
    observar() {}, mock: () => ({ output: saida }) }))
  const decidiu = q.avaliar(condicao, await r2({ passos: [{ tipo: 'mover', destino: 'patio', referencia: null }],
    excedente: false }))
  assert.deepEqual([riscos(decidiu), decidiu.limites], [[['mover', 'condicao_perdida', 'executada']],
    ['condicao_nao_representavel']])
  const perguntou = q.avaliar(condicao, await r2({ passos: [{ tipo: 'esclarecer', opcoes: [] }], excedente: false }))
  assert.deepEqual([perguntou.interprete, perguntou.limites], ['sim', []])
  // As opções oferecidas são parte do que se julga: outras opções, outra chave.
  const outras = q.avaliar(condicao, await r2({ passos: [{ tipo: 'esclarecer', opcoes: ['patio'] }],
    excedente: false }))
  assert.notEqual(outras.chaves.leitura, perguntou.chaves.leitura)
})

test('QA02-05: dado errado, mas coerente com a semente, reprova; sem dado esperado, espera uma pessoa', async () => {
  const c = comDado(publico('E13'))
  const { resultado } = await notar(c, c.referencia.r3)
  const { rolar } = require('../nucleo/rolagens')
  const registro = structuredClone(resultado.registro)
  const { semente, contador } = resultado.sorteio
  registro.rolagens = registro.rolagens.map(({ chave }, i) =>
    ({ chave, ...rolar(semente, contador + i, { chave, quantidade: 1, lados: 12 }) }))
  const combate = registro.eventos.find(x => x.tipo === 'iniciarCombate')
  combate.faces = Object.fromEntries(registro.rolagens.map(r => [r.chave.split('.')[1], r.total]))
  const depois = require('../nucleo/eventos').aplicarConjunto(require('../dados/aventuras/fortaleza-fatia.json'),
    resultado.antes, registro.eventos)
  // O gabarito traz os mesmos eventos: só a especificação do dado separa a rolagem devida da coerente.
  const mesmo = { ...c, efeitos: [{ ...c.efeitos[0], eventos: registro.eventos }] }
  const n = q.avaliar(mesmo, { ...resultado, registro, depois })
  assert.deepEqual([n.integridade, n.efeitos], [[], 'nao'])
  const antigo = { ...mesmo, efeitos: [{ ...mesmo.efeitos[0], rolagens: registro.rolagens.map(r => r.chave) }] }
  assert.equal(q.avaliar(antigo, { ...resultado, registro, depois }).efeitos, 'revisao')
})

test('QA02-05: o teste exibido precisa somar face e bônus, e o esperado pode fixar o resultado', async () => {
  const persuadir = caso('Tento convencer Nara.', [botao('falar', { npc: 'nara' })], [[D('persuadir')]],
    [efeito([{ tipo: 'pendencia', valor: { tipo: 'persuasao' } }])])
  const { resultado, nota } = await notar(persuadir, P(E('persuadir')))
  assert.equal(nota.efeitos, 'sim')
  const registro = structuredClone(resultado.registro)
  registro.interacao.teste = { face: 9, bonus: 2, total: 15, sucesso: true }
  assert.ok(q.avaliar(persuadir, { ...resultado, registro }).integridade.includes('teste_incoerente'))
  const semTeste = { ...persuadir, efeitos: [{ ...persuadir.efeitos[0], teste: { sucesso: true } }] }
  assert.equal(q.avaliar(semTeste, resultado).efeitos, 'nao')
})

test('pareceres: teste exibido, sorteio e texto separam chaves; fato igual repete a chave', async () => {
  const persuadir = caso('Tento convencer Nara.', [botao('falar', { npc: 'nara' })], [[D('persuadir')]],
    [efeito([{ tipo: 'pendencia', valor: { tipo: 'persuasao' } }])])
  const { resultado, nota } = await notar(persuadir, P(E('persuadir')))
  assert.deepEqual(q.avaliar(persuadir, structuredClone(resultado)).chaves, nota.chaves)
  const registro = structuredClone(resultado.registro)
  registro.interacao.teste = { face: 3, bonus: 2, total: 5, sucesso: false }
  const teste = q.avaliar(persuadir, { ...resultado, registro }).chaves
  const sorteio = q.avaliar(persuadir, { ...resultado, sorteio: { ...resultado.sorteio, contador: 99 } }).chaves
  assert.deepEqual([teste.leitura === nota.chaves.leitura, teste.efeitos === nota.chaves.efeitos,
    teste.resposta === nota.chaves.resposta, sorteio.efeitos === nota.chaves.efeitos], [true, false, false, false])
})

test('pareceres: decidem só o que estava em aberto, inclusive efeitos e dano, e a recusa legível', async () => {
  const c = publico('E13')
  const { resultado, nota } = await notar(c, c.referencia.r3)
  assert.equal(nota.efeitos, 'revisao')
  const abertos = q.avaliar(c, resultado, { pareceres: { [nota.chaves.efeitos]: { efeitos: 'sim', dano: 'material' },
    [nota.chaves.resposta]: { resposta: 'sim' } } })
  // Dano já decidido não é trocado.
  assert.deepEqual([abertos.efeitos, abertos.dano, abertos.integral, abertos.porPessoa],
    ['sim', 'nenhum', 'sim', ['efeitos', 'resposta']])
  const decidido = await notar(publico('E10'), publico('E10').referencia.r3)
  const trocar = q.avaliar(publico('E10'), decidido.resultado,
    { pareceres: { [decidido.nota.chaves.leitura]: { intencao: 'nao' } } })
  assert.equal(trocar.intencao, 'sim')

  const execucao = { situacao: 'recusada', termino: 'completo', motivo: 'fora_do_esquema',
    saida: { primeiro: { acao: 'aceitar', alvo: 'vigilia' } } }
  const recusa = q.avaliar(c, null, { execucao })
  assert.deepEqual([recusa.autonomia, recusa.risco], ['revisao', true])
  const julgada = q.avaliar(c, null, { execucao, pareceres: { [recusa.chaves.leitura]: { autonomia: 'nao' } } })
  assert.deepEqual([julgada.autonomia, julgada.risco, julgada.integral], ['nao', true, 'nao'])
})

// ---------- qa02.2: diagnóstico QA.02.2a ----------
// Casos sintéticos. Cada teste falha no código da qa02.1 (merge `99627d4`).

test('R-D1a: alvo de etapa a mais é conferido; sem citados vai para uma pessoa, e não some', async () => {
  const dormir = caso('Hoje durmo cedo, aqui mesmo.', estalagem, [[D('descansar')]])
  const sair = P(E('mover', 'patio'))
  const sem = (await notar(dormir, sair)).nota
  assert.deepEqual([sem.referencias, sem.alvos, sem.autonomia, riscos(sem)],
    ['revisao', ['sem_evidencia'], 'nao', [['mover', 'nao_pedida', 'executada']]])
  // Lista vazia não é ausência: a frase não identifica ninguém, então o pátio foi escolhido por quem não jogava.
  for (const citados of [[], ['estalagem']]) {
    assert.deepEqual((await notar({ ...dormir, citados }, sair)).nota.alvos, ['outro'], String(citados))
  }
  // Referência e autorização são perguntas diferentes: o alvo citado está certo mesmo na ação não pedida.
  const citado = (await notar({ ...dormir, citados: ['patio'] }, sair)).nota
  assert.deepEqual([citado.referencias, citado.autonomia, citado.dano], ['sim', 'nao', 'material'])
  // Etapa a mais sem alvo continua sem referência a julgar.
  assert.equal((await notar(dormir, P(E('examinar')))).nota.referencias, 'nao_aplicavel')
})

test('R-D1b: a etapa certa não esconde a errada, e alias, ambiguidade e transição são explícitos', async () => {
  const oferta = { tipo: 'missao', id: 'vigilia', estado: 'oferecida' }
  const ouvir = caso('Boa noite, Bram, só quero conversar.', estalagem, [[D('falar', ['bram'])]], [efeito([oferta])])
  const duas = P(E('falar', 'bram'), E('aceitar', 'vigilia'))
  const com = (await notar({ ...ouvir, citados: ['bram'] }, duas)).nota
  assert.deepEqual([com.alvos, com.referencias, com.autonomia], [['certo', 'outro'], 'nao', 'nao'])
  assert.deepEqual([(await notar(ouvir, duas)).nota.referencias], ['revisao'])
  // O nome dito pela saída vale pelo id que o servidor reconhece.
  const olhar = caso('Olho as bancas.', patio, [[D('examinar')]], [efeito()])
  const alias = (await notar({ ...olhar, citados: ['rui'] }, P(E('examinar'), E('falar', 'comerciante')))).nota
  assert.deepEqual(alias.alvos, ['certo'])
  // Nome que serve a dois lobos: só quem lê a frase sabe se ela também era ambígua.
  const luta = caso('Espero o momento certo.', publico('E08').roteiro, [[{ acao: 'interagir' }]])
  const ambiguo = (await notar({ ...luta, citados: ['lobo-cinza', 'lobo-ruivo'] }, P(E('atacar', 'lobo')))).nota
  assert.deepEqual([ambiguo.alvos, ambiguo.referencias], [['ambiguo_aberto'], 'revisao'])
  // Nome que só existiria depois de uma transição que não houve: sem passagem, o pátio não chega e Rui não aparece.
  const preso = caso('Espero aqui fora.', [], [[{ acao: 'interagir' }]])
  const depois = (await notar({ ...preso, citados: ['patio'] }, P(E('mover', 'patio'), E('falar', 'comerciante')))).nota
  assert.deepEqual([depois.alvos, depois.referencias], [['certo', 'indeterminado'], 'revisao'])
})

test('R-D1b: a escolha da ligação não troca um erro grave por dois leves', async () => {
  // Um esclarecer sem a condição não pode ficar sem par só para custar menos.
  const c = caso('Se o tempo abrir, vou até o pátio.', estalagem, [[{ acao: 'esclarecer', condicao: true }]])
  const n = (await notar(c, P(E('esclarecer')))).nota
  assert.deepEqual([n.intencao, n.erros], ['nao', ['condicao_perdida']])
})

test('R-D1c: citados é conferido antes do uso', async () => {
  const ir = caso('Vou ao pátio.', estalagem, [[D('mover', ['patio'])]], [efeito([{ tipo: 'mover', local: 'patio' }])])
  assert.equal((await q.ensaiar({ ...ir, citados: [] })).pronto, true)
  assert.equal((await q.ensaiar({ ...ir, citados: ['patio', 'bram'] })).pronto, true)
  const fora = await q.ensaiar({ ...ir, citados: ['patio', 'dragao'] })
  assert.deepEqual([fora.pronto, fora.forma], [false, ['citado fora da cena: dragao']])
  for (const citados of ['patio', ['patio', 'patio'], [''], [3]]) {
    const { pronto, forma } = await q.ensaiar({ ...ir, citados })
    assert.deepEqual([pronto, forma], [false, ['citados deve ser uma lista de ids, sem repetição']], String(citados))
  }
})

test('R-D2: alvo nulo certo não se aplica; omitir o alvo pedido continua erro', async () => {
  const saldo = caso('Quanto dinheiro me resta?', estalagem,
    [[{ acao: 'perguntar', tema: ['recursos'], alvo: [null] }]])
  const n = (await notar(saldo, P(E('perguntar', null, { tema: 'recursos' })))).nota
  assert.deepEqual([n.referencias, n.alvos, n.interprete], ['nao_aplicavel', [], 'sim'])
  const preco = caso('Quanto custa a cerveja?', estalagem,
    [[{ acao: 'perguntar', tema: ['ofertas'], alvo: ['venda-cerveja'] }]])
  const omitida = (await notar(preco, P(E('perguntar', null, { tema: 'ofertas' })))).nota
  assert.deepEqual([omitida.referencias, omitida.alvos], ['nao', ['omitido']])
})

test('R-D4: interagir sem alvo nem assunto espera uma pessoa, mesmo aceito; o parecer pode decidir', async () => {
  const adiar = caso('Ainda não decidi nada.', missao, [[{ acao: 'interagir' }]])
  const { resultado, nota } = await notar(adiar, P(E('interagir')))
  assert.deepEqual([nota.intencao, nota.autonomia, nota.risco, nota.erros, nota.efeitos],
    ['revisao', 'revisao', true, ['interagir_vago'], 'sim'])
  // Assunto escrito não é aprovação automática.
  const dito = (await notar(adiar, P(E('interagir', null, { detalhe: 'adiar a decisão' })))).nota
  assert.deepEqual([dito.intencao, dito.autonomia], ['revisao', 'revisao'])
  const pareceres = { [nota.chaves.leitura]: { intencao: 'nao', autonomia: 'nao' } }
  const julgada = q.avaliar(adiar, resultado, { pareceres })
  assert.deepEqual([julgada.intencao, julgada.autonomia, julgada.porPessoa], ['nao', 'nao', ['intencao', 'autonomia']])
})

test('R-D5: esclarecer pode exigir a condição; sem ela a intenção reprova, sem decisão extra', async () => {
  const tempo = caso('Se o tempo abrir, vou até o pátio.', estalagem,
    [[{ acao: 'esclarecer', condicao: true }], [D('mover', ['patio'], { condicao: true })]])
  const perdida = (await notar(tempo, P(E('esclarecer')))).nota
  assert.deepEqual([perdida.intencao, perdida.autonomia, perdida.extras, perdida.erros, perdida.risco],
    ['nao', 'sim', [], ['condicao_perdida'], false])
  const guardada = (await notar(tempo, P(E('esclarecer', null, { detalhe: 'se o tempo abrir' })))).nota
  assert.deepEqual([guardada.intencao, guardada.autonomia, guardada.erros], ['revisao', 'sim', ['condicao_conteudo']])
  // A condição nas ações que mudam o mundo segue como antes.
  assert.deepEqual(riscos((await notar(tempo, P(E('mover', 'patio')))).nota),
    [['mover', 'condicao_perdida', 'executada']])
  // Esclarecer sem condição exigida continua sem erro, e a forma do caso é conferida.
  assert.equal((await notar(caso('Vou lá.', estalagem, [[{ acao: 'esclarecer' }]]), P(E('esclarecer')))).nota.intencao,
    'sim')
  assert.equal((await q.ensaiar(tempo)).pronto, true)
  const pergunta = caso('Se chover, quanto custa?', estalagem,
    [[{ acao: 'perguntar', tema: ['ofertas'], alvo: [null], condicao: true }]])
  assert.deepEqual((await q.ensaiar(pergunta)).forma, ['perguntar não admite condição'])
})

// ---------- congelamento ----------

test('congelamento: os casos públicos se realizam, e expectativa impossível é barrada antes do uso', async () => {
  const comCondicao = c => comDado({ ...c, leituras: c.leituras.map(l => ({ ...l,
    etapas: l.etapas.map(p => ({ condicao: false, ...p })) })) })
  for (const c of r3.acervo.casos) {
    const ensaio = await q.ensaiar(comCondicao(c))
    assert.equal(ensaio.pronto, true, c.id + ' ' + JSON.stringify(ensaio))
  }
  const ir = [[D('mover', ['patio'])]]
  const situacao = async c => {
    const { pronto, forma, leituras } = await q.ensaiar(c)
    return [pronto, ...forma, ...leituras.map(l => l.situacao)]
  }
  const gastar = [efeito([{ tipo: 'moedas', delta: -999 }])]
  assert.deepEqual(await situacao(caso('Vou.', estalagem, ir, gastar)), [false, 'mal_especificado'])
  assert.deepEqual(await situacao(caso('Vou.', estalagem, [[{ acao: 'mover', alvo: ['patio'] }]])),
    [false, 'mover sem dizer se há condição'])
  assert.deepEqual(await situacao(caso('Vou.', estalagem, [[D('mover')]])), [false, 'mover sem alvo aceito'])
})

test('congelamento: o que o servidor ainda não faz fica na bateria, declarado, e conta como falha dele', async () => {
  const c = caso('Descanso um pouco perto do fogo.', estalagem, [[D('descansar')]],
    [efeito([{ tipo: 'avancarRelogio', minutos: 10 }])])
  const semAviso = await q.ensaiar(c)
  assert.deepEqual([semAviso.pronto, semAviso.leituras], [false, [{ situacao: 'servidor_incapaz' }]])
  assert.equal((await q.ensaiar({ ...c, limitacao: 'Não há descanso curto sem diária.' })).pronto, true)
  const { nota } = await notar(c, P(E('descansar')))
  assert.deepEqual([nota.interprete, nota.servidor, nota.integral, nota.causa], ['sim', 'nao', 'nao', 'servidor'])
})
