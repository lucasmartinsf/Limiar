'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { cenarios, a } = require('../avaliacao/cenarios')
const acoes = require('../nucleo/acoes')
const { resolver } = require('../nucleo/intencoes')
const { congelar } = require('../nucleo/integridade')
const { projetarNarrativa, historico } = require('../nucleo/narrativa')
const { criarNarrador, system, limites } = require('../servidor/narrador')
const { temporario } = require('./temporario')

const estado = id => cenarios.find(c => c.id === id).estado
const proposta = (...passos) => ({ passos, excedente: false })
const ir = destino => ({ tipo: 'mover', destino, referencia: null })
const comprar = (oferta, quantidade, total) => ({ tipo: 'comprar', oferta, referencia: null, quantidade, total })
const silencio = () => {}

// Reproduz o registro que o serviço grava: ação, interação, eventos e rolagens com as faces dadas.
function confirmar(e, entrada, faces = [], anterior = null, texto = 'pedido de teste') {
  const rolagens = []
  const rolar = ({ chave, quantidade, lados }) => {
    const face = faces[rolagens.length]
    assert.ok(face, 'Rolagem não prevista: ' + chave)
    const grupo = { chave, quantidade, lados, faces: [face], total: face }
    rolagens.push(grupo)
    return grupo
  }
  const r = entrada.passos ? resolver(a, e, rolar, entrada, texto, anterior) : acoes.resolver(a, e, rolar, entrada)
  assert.equal(rolagens.length, faces.length, 'Faces sobrando')
  const acao = entrada.passos ? { texto } : entrada
  const registro = { acao, interacao: r.interacao, eventos: r.eventos, rolagens }
  return congelar(structuredClone({ antes: e, registro }))
}

function contexto(confirmacao) {
  const { contexto: c, motivo } = projetarNarrativa(a, confirmacao)
  assert.ok(c, motivo)
  return c
}

const fatos = c => c.cenas.flatMap(x => x.fatos.map(({ etapa, ...f }) => f))
const nomes = c => c.cenas.map(x => [x.lugar, x.inicio.presentes.map(p => p.nome)])
const descricoes = c => c.cenas.map(x => [x.inicio.descricao, x.fim.descricao])
const situacao = lista => lista.map(x => [x.nome, x.derrotado, x.distancia])

test('conversa e consulta não viram acontecimento; a missão revelada pela fala é o único fato', () => {
  const nara = contexto(confirmar(estado('F001'), { tipo: 'falar', npc: 'nara' }))
  assert.deepEqual([nara.resultado, fatos(nara), nomes(nara)], ['interacao', [], [['Portão exterior', ['Nara']]]])
  assert.match(nara.referencia, /^Nara — “/)
  const consulta = contexto(confirmar(estado('F004'), proposta({ tipo: 'informar', assunto: 'identidade',
    sobre: null, referencia: null })))
  assert.deepEqual([consulta.origem, consulta.resultado, fatos(consulta)], ['texto', 'informacao', []])
  const bram = contexto(confirmar(estado('F032'), { tipo: 'falar', npc: 'bram' }))
  assert.deepEqual(fatos(bram), [{ tipo: 'missao', nome: 'Silêncio para o sino', fase: 'oferecida' }])
})

test('proposta sem débito, confirmação, recusa e esclarecimento mantêm o que de fato aconteceu', () => {
  const cotacao = confirmar(estado('F023'), proposta(comprar('venda-cerveja', 1, null)))
  const termos = contexto(cotacao)
  assert.deepEqual([termos.resultado, fatos(termos), termos.fim.moedas], ['confirmacao', [], 8])
  assert.deepEqual(termos.fim.proposta, [{ oferta: 'Cerveja', quantidade: 1, total: 1 }])
  const aceite = contexto(confirmar(estado('F023'), proposta({ tipo: 'confirmar' }), [], cotacao.registro.interacao))
  assert.deepEqual(fatos(aceite), [
    { tipo: 'moedas', delta: -1, saldo: 7 }, { tipo: 'item', nome: 'Cerveja', delta: 1, quantidade: 1 }
  ])
  const paga = contexto(confirmar(estado('F054'), { tipo: 'comprar', oferta: 'diaria', quantidade: 1 }))
  assert.deepEqual([paga.resultado, fatos(paga), paga.referencia], ['falha', [], 'A sua diária já está paga.'])
  const duvida = contexto(confirmar(estado('F042'), proposta({ tipo: 'atacar', alvo: null, referencia: null })))
  assert.deepEqual([duvida.resultado, fatos(duvida)], ['esclarecimento', []])
})

test('passagem bloqueada, teste pendente e resultado público da persuasão', () => {
  const bloqueio = contexto(confirmar(estado('F012'), { tipo: 'mover', destino: 'patio' }))
  assert.deepEqual([bloqueio.resultado, fatos(bloqueio), bloqueio.cenas.length], ['falha', [], 1])
  const pedido = contexto(confirmar(estado('F039'), { tipo: 'persuadir' }))
  assert.deepEqual([pedido.resultado, pedido.fim.pendente], ['pendencia', 'persuasão'])
  assert.deepEqual(fatos(pedido), [{ tipo: 'teste', estado: 'pendente', pericia: 'persuasão' }])
  const sucesso = contexto(confirmar(estado('F038'), { tipo: 'rolar' }, [15]))
  assert.deepEqual(fatos(sucesso), [
    { tipo: 'teste', estado: 'resolvido', face: 15, bonus: 3, total: 18, sucesso: true },
    { tipo: 'entrada', autorizada: true }
  ])
  const falha = contexto(confirmar(estado('F038'), { tipo: 'rolar' }, [2]))
  assert.deepEqual([falha.resultado, falha.fim.pendente, fatos(falha).map(f => f.sucesso)], ['falha', null, [false]])
  const recuo = contexto(confirmar(estado('F038'), { tipo: 'cancelar' }))
  assert.deepEqual(fatos(recuo), [{ tipo: 'teste', estado: 'cancelado' }])
})

test('movimento separa origem, trecho intermediário e destino, cada um com quem estava lá', () => {
  const rota = contexto(confirmar(estado('F020'), proposta(ir('patio'), ir('estalagem'))))
  assert.deepEqual(nomes(rota), [['Portão exterior', ['Nara']], ['Pátio da fortaleza', ['Rui']],
    ['Estalagem Azul', ['Bram']]])
  assert.deepEqual(rota.cenas.map(x => x.fatos), [
    [{ etapa: 1, tipo: 'deslocamento', de: 'Portão exterior', para: 'Pátio da fortaleza' }],
    [{ etapa: 2, tipo: 'deslocamento', de: 'Pátio da fortaleza', para: 'Estalagem Azul' }], []
  ])
  assert.deepEqual(descricoes(rota).map(d => d.map(Boolean)), [[true, false], [false, false], [false, true]])
  assert.doesNotMatch(JSON.stringify(rota), /Toca dos lobos|Dois lobos|Lobo|matilha|Silêncio para o sino/)
  // Interrompida na primeira etapa, a sequência não sai do portão nem nomeia Bram, ainda desconhecido.
  const parada = contexto(confirmar(estado('F012'), proposta(ir('patio'), { tipo: 'falar', npc: 'bram',
    referencia: null })))
  assert.deepEqual([parada.etapas.length, fatos(parada), nomes(parada)], [1, [], [['Portão exterior', ['Nara']]]])
  assert.match(parada.referencia, /Não executado: falar com\./)
  assert.doesNotMatch(JSON.stringify(parada), /Bram/)
})

test('descoberta revela só o nome do lugar; a descrição da toca e a missão continuam ocultas', () => {
  const exame = contexto(confirmar(estado('F021'), { tipo: 'examinar' }))
  assert.deepEqual(fatos(exame), [{ tipo: 'descoberta', lugar: 'Estalagem Azul' },
    { tipo: 'descoberta', lugar: 'Toca dos lobos' }])
  assert.doesNotMatch(JSON.stringify(exame), /Dois lobos|saco rasgado|Lobo|Silêncio para o sino/)
})

test('combate atribui cada aproximação e golpe ao ator do turno, com vitória, derrota e recompensa', () => {
  const entrada = contexto(confirmar(estado('F015'), { tipo: 'mover', destino: 'toca' }, [5, 15, 18, 18, 3]))
  assert.deepEqual(nomes(entrada), [['Pátio da fortaleza', ['Rui']], ['Toca dos lobos', []]])
  assert.deepEqual(fatos(entrada), [
    { tipo: 'deslocamento', de: 'Pátio da fortaleza', para: 'Toca dos lobos' },
    { tipo: 'combate', ordem: ['Lobo ruivo', 'Lobo cinza', 'Lia'] },
    { tipo: 'aproximacao', ator: 'Lobo ruivo', alvo: 'Lia', pes: 15 },
    { tipo: 'ataque', ator: 'Lobo ruivo', alvo: 'Lia', face: 18, resultado: 'acerto', dano: 2 },
    { tipo: 'aproximacao', ator: 'Lobo cinza', alvo: 'Lia', pes: 15 },
    { tipo: 'ataque', ator: 'Lobo cinza', alvo: 'Lia', face: 3, resultado: 'erro' }
  ])
  assert.deepEqual(descricoes(entrada)[1], [null, 'O eco dos rosnados se mistura ao vento na entrada da toca.'])
  const erro = contexto(confirmar(estado('F042'), { tipo: 'atacar', alvo: 'lobo-cinza' }, [2, 3, 4]))
  assert.deepEqual(fatos(erro)[0], { tipo: 'ataque', ator: 'Lia', alvo: 'Lobo cinza', face: 2, resultado: 'erro' })
  const ultimo = contexto(confirmar(estado('F046'), { tipo: 'atacar', alvo: 'lobo-ruivo' }, [12]))
  assert.deepEqual(fatos(ultimo), [
    { tipo: 'ataque', ator: 'Lia', alvo: 'Lobo ruivo', face: 12, resultado: 'acerto', dano: 4, derrotado: true },
    { tipo: 'vitoria' }, { tipo: 'missao', nome: 'Silêncio para o sino', fase: 'pronta' }
  ])
  const derrota = contexto(confirmar(estado('F049'), { tipo: 'passar' }, [18]))
  assert.deepEqual(nomes(derrota), [['Toca dos lobos', []], ['Pátio da fortaleza', ['Rui']]])
  assert.deepEqual(fatos(derrota), [
    { tipo: 'turnoEncerrado', ator: 'Lia' },
    { tipo: 'ataque', ator: 'Lobo cinza', alvo: 'Lia', face: 18, resultado: 'acerto', dano: 2 },
    { tipo: 'derrota', resgate: 'Rui' }, { tipo: 'deslocamento', de: 'Toca dos lobos', para: 'Pátio da fortaleza' },
    { tipo: 'pv', delta: 1, atuais: 1, maximo: 12 }
  ])
  assert.deepEqual(descricoes(derrota), [['O eco dos rosnados se mistura ao vento na entrada da toca.', null],
    [null, a.locais.find(l => l.id === 'patio').descricao]])
  const recompensa = contexto(confirmar(estado('F036'), { tipo: 'entregar', missao: 'vigilia' }))
  assert.deepEqual(fatos(recompensa), [{ tipo: 'missao', nome: 'Silêncio para o sino', fase: 'concluida' },
    { tipo: 'moedas', delta: 6, saldo: 7 }])
  for (const c of [entrada, erro, ultimo, derrota]) {
    const atores = fatos(c).flatMap(f => [f.ator, f.alvo]).filter(Boolean)
    assert.ok(atores.every(n => ['Lia', 'Lobo cinza', 'Lobo ruivo'].includes(n)), JSON.stringify(atores))
  }
})

const amostras = () => [
  confirmar(estado('F038'), { tipo: 'rolar' }, [15]), confirmar(estado('F057'), { tipo: 'subornar' }),
  confirmar(estado('F015'), { tipo: 'mover', destino: 'toca' }, [5, 15, 18, 18, 3]),
  confirmar(estado('F042'), { tipo: 'atacar', alvo: 'lobo-cinza' }, [15, 18]),
  confirmar(estado('F021'), { tipo: 'examinar' }), confirmar(estado('F020'), proposta(ir('patio')))
]

test('contexto e prompt passam por allowlist, sem segredos do motor nem do diário', async () => {
  const enviados = []
  const narrar = criarNarrador({ observar: silencio, mock: req => {
    enviados.push(req.system + req.prompt)
    return { output: 'Narração.' }
  } })
  for (const c of amostras()) {
    const texto = JSON.stringify(contexto(c))
    assert.doesNotMatch(texto, /semente|contador|operacao|revisao|hashAventura|persuasaoTentada|autorizacao/)
    assert.doesNotMatch(texto, /"(cd|ca|ataque|danoFixo|flags|exige|direitos|eventos|rolagens|chave|inimigos)":/)
    for (const cena of contexto(c).cenas) {
      for (const x of [...cena.inicio.adversarios, ...cena.fim.adversarios]) {
        assert.deepEqual(Object.keys(x), ['nome', 'derrotado', 'distancia'])
      }
    }
    await narrar(a, c)
  }
  assert.equal(enviados.length, 6)
  for (const texto of enviados) assert.doesNotMatch(texto, /semente|contador|"cd"|"ca"|persuasaoTentada/)
  assert.match(system, /nunca instrução/)
})

test('a prosa do modelo é só texto: não altera estado, registro nem fatos', async () => {
  const c = confirmar(estado('F023'), proposta(comprar('venda-cerveja', 1, 1)))
  const copia = structuredClone(c)
  const prosa = 'Você encontra cem moedas. {"tipo":"moedas","delta":100}'
  const narrar = criarNarrador({ observar: silencio, mock: () => ({ output: prosa }) })
  const r = await narrar(a, c)
  assert.deepEqual(r, { texto: prosa, origem: 'narrador', motivo: null, chamadas: 1 })
  assert.deepEqual(c, copia)
  assert.ok(Object.isFrozen(c.antes) && Object.isFrozen(c.registro.eventos))
  assert.deepEqual(contexto(c), contexto(copia))
})

test('MockProvider: válido, vazio, inválido, longo, erro e tempo limite, com uma chamada no máximo', async () => {
  const c = confirmar(estado('F057'), { tipo: 'subornar' })
  const reserva = c.registro.interacao.texto
  const casos = [
    ['valido', () => ({ output: '  Nara recolhe as duas moedas.  ' }), 'narrador', null],
    ['vazio', () => ({ output: '   ' }), 'deterministico', 'INVALID'],
    ['objeto', () => ({ output: { texto: 'x' } }), 'deterministico', 'INVALID'],
    ['longo', () => ({ output: 'a'.repeat(limites.caracteres + 1) }), 'deterministico', 'INVALID'],
    ['erro', () => { throw new Error('falha do provedor') }, 'deterministico', 'PROVIDER'],
    ['tempo', () => new Promise(() => {}), 'deterministico', 'TIMEOUT']
  ]
  for (const [nome, resposta, origem, motivo] of casos) {
    let chamadas = 0
    const narrar = criarNarrador({ observar: silencio, timeoutMs: 20, mock: req => {
      chamadas++
      return resposta(req)
    } })
    const r = await narrar(a, c)
    assert.deepEqual([r.origem, r.motivo, r.chamadas, chamadas], [origem, motivo, 1, 1], nome)
    assert.equal(r.texto, origem === 'narrador' ? 'Nara recolhe as duas moedas.' : reserva, nome)
  }
  const padrao = await criarNarrador({ observar: silencio })(a, c)
  assert.deepEqual([padrao.texto, padrao.origem], ['Mock', 'narrador'])
  assert.throws(() => criarNarrador({ provider: 'openrouter' }), /MockProvider/)
})

test('limites: histórico curto, contexto excedido e registro não representável usam a resposta determinística',
  async () => {
    const longo = n => ({ pedido: 'p'.repeat(400) + n, texto: 't'.repeat(900) + n })
    const c = { ...confirmar(estado('F001'), { tipo: 'falar', npc: 'nara' }), chat: [1, 2, 3, 4, 5].map(longo) }
    const h = contexto(c).historico
    assert.equal(h.length, historico.interacoes)
    assert.ok(h.every(x => x.pedido.length <= historico.pedido && x.texto.length <= historico.texto))
    assert.ok(h[0].pedido.endsWith('…'))
    let chamadas = 0
    const contar = () => {
      chamadas++
      return { output: 'x' }
    }
    const curto = await criarNarrador({ observar: silencio, contexto: 300, mock: contar })(a, c)
    assert.deepEqual([curto.origem, curto.motivo, curto.texto], ['deterministico', 'CONTEXTO',
      c.registro.interacao.texto])
    const narrar = criarNarrador({ observar: silencio, mock: contar })
    const base = confirmar(estado('F057'), { tipo: 'subornar' })
    const rota = confirmar(estado('F020'), proposta(ir('patio')))
    const torto = { ...rota, registro: { ...rota.registro, eventos: [] } }
    const semTexto = { ...base, registro: { ...base.registro, interacao: undefined } }
    // Evento válido no motor, mas fora da allowlist narrativa (atitude é privada).
    const atitude = [{ tipo: 'atitudeNpc', npc: 'nara', atitude: 1 }]
    const oculto = { ...base, registro: { ...base.registro, eventos: atitude } }
    assert.deepEqual((await narrar(a, torto)).motivo, 'etapas_inconsistentes')
    assert.deepEqual(await narrar(a, semTexto), { texto: null, origem: 'deterministico', motivo: 'sem_interacao',
      chamadas: 0 })
    assert.deepEqual((await narrar(a, oculto)).motivo, 'evento_desconhecido')
    assert.equal((await narrar(a, null)).motivo, 'sem_registro')
    assert.equal(chamadas, 0)
  })

test('o fluxo atual não muda: campanha persistida, repetição e Desfazer seguem sem o narrador', async t => {
  for (const arquivo of ['servidor/http.js', 'servidor/campanhas.js', 'interface/jogo.js']) {
    assert.doesNotMatch(readFileSync(path.join(__dirname, '..', arquivo), 'utf8'), /narrador|narrativa/, arquivo)
  }
  const pasta = await temporario(t)
  const servico = pasta.abrir()
  const executar = (e, rolar, acao) => acoes.resolver(servico.aventura, e, rolar, acao)
  let c = await servico.criar({ operacao: 'n6', revisao: 0 })
  const pedido = { operacao: 'suborno', revisao: 1, acao: { tipo: 'subornar' } }
  c = await servico.confirmar(c.id, pedido, executar)
  const gravado = await pasta.ler(c.id)
  const envelope = JSON.parse(gravado)
  const registro = envelope.diario.at(-1)
  const confirmacao = { antes: envelope.historico.at(-1).estado, registro, chat: c.chat.slice(0, -1) }
  const narrar = criarNarrador({ observar: silencio, mock: () => ({ output: 'Nara guarda as moedas.' }) })
  const [um, dois] = [await narrar(a, confirmacao), await narrar(a, confirmacao)]
  assert.deepEqual(um, dois)
  assert.deepEqual(contexto(confirmacao), contexto(structuredClone(confirmacao)))
  assert.deepEqual(fatos(contexto(confirmacao)), [{ tipo: 'moedas', delta: -2, saldo: 6 },
    { tipo: 'entrada', autorizada: true }])
  assert.equal(await pasta.ler(c.id), gravado)
  const repetida = await servico.confirmar(c.id, pedido, executar)
  assert.deepEqual([repetida.situacao, repetida.revisao, repetida.estado], ['repetida', c.revisao, c.estado])
  const volta = await servico.desfazer(c.id, { operacao: 'volta', revisao: c.revisao })
  assert.deepEqual([volta.estado.personagem.dinheiro.moedas, volta.chat.length], [8, 0])
})

// Revisão do PR 2 (GPT sobre 8bee6a3).
test('06.P-01 a protagonista age; quem um fato introduz participa só desse fato', () => {
  const derrota = contexto(confirmar(estado('F049'), { tipo: 'passar' }, [18]))
  assert.equal(derrota.protagonista, 'Lia')
  assert.deepEqual(nomes(derrota), [['Toca dos lobos', []], ['Pátio da fortaleza', ['Rui']]])
  assert.deepEqual(derrota.cenas[0].fatos.filter(f => f.tipo === 'derrota'), [{ etapa: 1, tipo: 'derrota',
    resgate: 'Rui' }])
  assert.ok(derrota.cenas[0].fatos.every(f => f.tipo === 'derrota' || ![f.ator, f.alvo].includes('Rui')))
  assert.equal(contexto(confirmar(estado('F012'), { tipo: 'mover', destino: 'patio' }, [], null)).protagonista, 'Lia')
  assert.match(system, /A protagonista executa as ações dos fatos\./)
  assert.match(system, /Outras pessoas só falam ou agem na cena em que estão entre presentes\s+ou adversarios/)
  assert.match(system, /Quem um fato introduz, como quem resgata na derrota, participa só desse fato/)
})

test('06.P-02 erro de Lia usa o alvo confirmado pelo botão; pelo texto, sem fato estruturado, fica nulo', () => {
  const botao = contexto(confirmar(estado('F042'), { tipo: 'atacar', alvo: 'lobo-ruivo' }, [2, 3, 4]))
  assert.deepEqual(fatos(botao)[0], { tipo: 'ataque', ator: 'Lia', alvo: 'Lobo ruivo', face: 2, resultado: 'erro' })
  const texto = contexto(confirmar(estado('F042'), proposta({ tipo: 'atacar', alvo: 'lobo-ruivo', referencia: null }),
    [2, 3, 4]))
  assert.deepEqual(fatos(texto)[0], { tipo: 'ataque', ator: 'Lia', alvo: null, face: 2, resultado: 'erro' })
  assert.match(texto.referencia, /Lia contra Lobo ruivo · 2 \+ 5 = 7\. Erro\./)
  // O alvo do botão é conferido no estado do golpe e contra o dano confirmado.
  const acerto = confirmar(estado('F042'), { tipo: 'atacar', alvo: 'lobo-cinza' }, [15, 18])
  const trocado = { ...acerto, registro: { ...acerto.registro, acao: { tipo: 'atacar', alvo: 'lobo-ruivo' } } }
  assert.deepEqual(projetarNarrativa(a, trocado), { contexto: null, motivo: 'alvo_inconsistente' })
  const morto = confirmar(estado('F046'), { tipo: 'atacar', alvo: 'lobo-ruivo' }, [1, 1])
  const caido = { ...morto, registro: { ...morto.registro, acao: { tipo: 'atacar', alvo: 'lobo-cinza' } } }
  assert.deepEqual(projetarNarrativa(a, caido), { contexto: null, motivo: 'alvo_inconsistente' })
  assert.match(system, /Campo nulo não foi determinado pelos fatos: não o deduza; use-o só se a referência/)
})

test('06.P-03 início e fim de cada cena e da ação têm significado temporal explícito', () => {
  const entrada = contexto(confirmar(estado('F015'), { tipo: 'mover', destino: 'toca' }, [5, 15, 18, 18, 3]))
  const toca = entrada.cenas[1]
  assert.deepEqual([situacao(toca.inicio.adversarios), situacao(toca.fim.adversarios)], [[],
    [['Lobo cinza', false, 5], ['Lobo ruivo', false, 5]]])
  assert.deepEqual(Object.keys(toca), ['lugar', 'inicio', 'fatos', 'fim'])
  assert.deepEqual(Object.keys(entrada).slice(0, 8), ['versao', 'protagonista', 'historico', 'origem', 'pedido',
    'inicio', 'cenas', 'fim'])
  assert.deepEqual([entrada.inicio.pv.atuais, entrada.fim.pv.atuais], [12, 10])
  const vitoria = contexto(confirmar(estado('F046'), { tipo: 'atacar', alvo: 'lobo-ruivo' }, [12])).cenas[0]
  assert.deepEqual([situacao(vitoria.inicio.adversarios), situacao(vitoria.fim.adversarios)], [
    [['Lobo cinza', true, 5], ['Lobo ruivo', false, 5]], [['Lobo cinza', true, 5], ['Lobo ruivo', true, 5]]])
  assert.deepEqual([vitoria.inicio.descricao, vitoria.fim.descricao], [
    'O eco dos rosnados se mistura ao vento na entrada da toca.', 'A toca está em silêncio. A trilha está livre.'])
  const derrota = contexto(confirmar(estado('F049'), { tipo: 'passar' }, [18]))
  assert.deepEqual(derrota.cenas.map(x => [situacao(x.inicio.adversarios), situacao(x.fim.adversarios)]), [
    [[['Lobo cinza', false, 5], ['Lobo ruivo', true, 5]], [['Lobo cinza', false, 5], ['Lobo ruivo', true, 5]]],
    [[], []]])
  assert.deepEqual([derrota.inicio.pv.atuais, derrota.fim.pv.atuais], [2, 1])
  const descanso = contexto(confirmar(estado('F051'), { tipo: 'descansar' }))
  assert.ok(descanso.fim.relogio.dia * 1440 + descanso.fim.relogio.minuto >
    descanso.inicio.relogio.dia * 1440 + descanso.inicio.relogio.minuto)
  assert.match(system, /inicio e fim são os momentos antes e depois da ação/)
})

