'use strict'

// Executor real da BENCH.01, só offline: o fetch da ponte é trocado por uma resposta local antes de o adaptador ser
// carregado, a thread principal não tem rede e a chave é falsa. Nenhum teste sai da máquina.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { temporario } = require('./temporario')
const x = require('../avaliacao/bench01-executor')
const b = require('../avaliacao/bench01')
const { Caixa } = require('../avaliacao/bench01-caixa')
const r3 = require('../avaliacao/r3')
const dados = require('../dados/avaliacao/bench01-candidatos.json')

const sha256 = v => createHash('sha256').update(v).digest('hex')
const ler = arquivo => fs.existsSync(arquivo)
  ? fs.readFileSync(arquivo, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const lista = b.validarCandidatos()
const agora = '2026-12-25T10:00:00Z'
const chave = 'chave-falsa-de-teste'
const env = { LIMIAR_OPENROUTER_KEY: chave }
const codigoLimpo = () => ({ commit: 'teste', sujos: [], divergentes: [], modulos: {}, node: process.version })
const provedores = Object.fromEntries(lista.map(c => [c.modelo, c.provedor]))
const limitesAprovados = dados.limites

// Catálogo sintético com o endpoint aprovado de cada candidato, como o OpenRouter o publica. `mudar` altera um.
function catalogo(mudar = {}, data = agora) {
  return async modelo => {
    const c = lista.find(y => y.modelo === modelo)
    const e = { name: c.provedor + ' | ' + c.versaoModelo, model_id: c.modelo, tag: c.endpoint,
      provider_name: c.provedor, status: 0, uptime_last_1d: 100, context_length: c.contexto,
      max_prompt_tokens: c.entradaMaxima, max_completion_tokens: c.saidaMaxima, quantization: c.quantizacao,
      service_tier: c.nivel === 'padrao' ? null : c.nivel, pricing: c.tarifa.catalogo,
      supported_parameters: ['structured_outputs', 'response_format', 'max_tokens', 'reasoning', 'reasoning_effort'] }
    const endpoints = mudar[c.id] ? mudar[c.id](e) : [e]
    return { bytes: Buffer.from(JSON.stringify({ data: { id: modelo, endpoints } })), data }
  }
}

async function rodar(t, { fase = 'treino', modos = {}, saidas = {}, mudar, dataCatalogo, extra = {}, destino: alvo,
  codigo = codigoLimpo, tempo } = {}) {
  const { diretorio } = await temporario(t)
  // Rede real proibida na thread principal durante o teste.
  const original = globalThis.fetch
  globalThis.fetch = () => { throw new Error('rede real na thread principal') }
  t.after(() => { globalThis.fetch = original })
  const destino = alvo ?? path.join(diretorio, 'rodada')
  const teto = limitesAprovados.porRodada[fase]
  const r = await x.executar({ fase, destino, teto, permitido: path.dirname(destino), env, codigo,
    hoje: () => new Date(agora), obter: catalogo(mudar, dataCatalogo),
    ponte: o => x.criarPonte({ ...o, preparar: path.join(__dirname, 'bench01-rede-falsa.js'),
      cenario: { modos, saidas, provedores }, ...(tempo && { tempo }) }), ...extra })
  return { ...r, destino, linhas: ler(path.join(destino, 'resultados.jsonl')),
    eventos: ler(path.join(destino, 'eventos.jsonl')), diario: ler(path.join(destino, 'diario.jsonl')) }
}

test('executor: treino completo pelo adaptador real, sem fallback, com caixa e registro dos envios', async t => {
  const r = await rodar(t)
  assert.equal(r.completo, true)
  assert.equal(r.interrupcao, null)
  assert.equal(r.linhas.length, 60)
  assert.ok(r.linhas.every(l => l.status === 'OK' && l.liquidacao === 'confirmada' && l.custo > 0))
  assert.ok(r.caixa.comprometido > 0 && r.caixa.comprometido < 1)
  const envios = r.eventos.filter(e => e.tipo === 'envio')
  assert.equal(envios.length, 60)
  for (const e of envios) {
    const corpo = JSON.parse(e.corpo)
    const c = lista.find(y => y.id === e.candidato)
    assert.equal(e.url, 'https://openrouter.ai/api/v1/chat/completions')
    assert.equal(corpo.model, c.modelo)
    assert.deepEqual(corpo.provider.only, [c.endpoint])
    assert.deepEqual([corpo.provider.allow_fallbacks, corpo.provider.require_parameters], [false, true])
    assert.deepEqual(corpo.provider.max_price, { prompt: c.precos.entrada * 1e6, completion: c.precos.saida * 1e6,
      request: c.precos.requisicao })
    assert.equal(corpo.max_tokens, c.saida)
    assert.deepEqual(corpo.reasoning, c.esforco ? { effort: c.esforco } : undefined)
    assert.equal(corpo.response_format.json_schema.strict, true)
    assert.ok(corpo.plugins.every(p => p.enabled === false))
  }
  const retornos = r.eventos.filter(e => e.tipo === 'retorno')
  assert.ok(retornos.every(e => e.provedor === lista.find(y => y.id === e.candidato).provedor))
  assert.deepEqual([r.fallback, r.semFornecedor], [null, 0])
  // A chave nunca chega a disco.
  for (const arquivo of fs.readdirSync(r.destino, { recursive: true })) {
    const alvo = path.join(r.destino, arquivo)
    if (fs.statSync(alvo).isFile()) assert.ok(!fs.readFileSync(alvo, 'utf8').includes(chave), arquivo)
  }
  const manifesto = JSON.parse(fs.readFileSync(path.join(r.destino, 'execucao.json'), 'utf8'))
  assert.deepEqual([manifesto.matriz, manifesto.teto, manifesto.limites.porRodada], [x.matrizAprovada, 1, 1])
  assert.ok(fs.existsSync(path.join(r.destino, 'relatorio.md')) && fs.existsSync(path.join(r.destino, 'resumo.json')))
})

test('executor: saída fora do esquema fica gravada; truncamento é cobrado e vira pendência', async t => {
  const r = await rodar(t, { modos: { [lista[0].modelo]: 'esquema', [lista[1].modelo]: 'truncar' } })
  assert.equal(r.interrupcao, null)
  const c01 = r.linhas.filter(l => l.candidato === 'c01')
  assert.ok(c01.length === 5 && c01.every(l => l.status === 'INVALID' && l.origem === 'modelo'))
  assert.ok(c01.every(l => JSON.stringify(l.saida) === '{"primeiro":null}' && l.liquidacao === 'confirmada'))
  const c02 = r.linhas.filter(l => l.candidato === 'c02')
  assert.ok(c02.every(l => l.origem === 'truncamento' && l.termino === 'limite' && l.custo > 0))
})

test('executor: erro do provedor sem classificação segura fica sem recibo e encerra a rodada; nada é reenviado',
  async t => {
  const alvo = lista[4]
  const r = await rodar(t, { modos: { [alvo.modelo]: 'erroIlegivel' } })
  assert.equal(r.completo, false)
  assert.match(r.interrupcao, /Ausência de recibo/)
  const ultima = r.linhas.at(-1)
  assert.deepEqual([ultima.candidato, ultima.status, ultima.origem, ultima.liquidacao], [alvo.id, 'PROVIDER',
    'provedor', 'sem_recibo'])
  assert.equal(r.eventos.filter(e => e.tipo === 'envio').length, r.linhas.length)
})

test('executor: retorno de outro fornecedor é fallback; nenhum pedido sai depois dele', async t => {
  const alvo = lista[2]
  const r = await rodar(t, { modos: { [alvo.modelo]: 'fallback' } })
  assert.equal(r.completo, false)
  assert.match(r.fallback, new RegExp('-' + alvo.id + '-'))
  const envios = r.eventos.filter(e => e.tipo === 'envio')
  const recusas = r.eventos.filter(e => e.tipo === 'recusa_local')
  assert.equal(recusas.length, 1)
  assert.equal(envios.length, r.linhas.length - 1)
  assert.ok(r.eventos.some(e => e.tipo === 'fallback' && e.recebido === 'Outro Fornecedor'))
})

test('catálogo: tarifa, versão, fornecedor ou endpoint diferentes bloqueiam antes de qualquer envio', async t => {
  const mudar = {
    c03: e => [{ ...e, pricing: { ...e.pricing, completion: '0.000001' } }],
    c05: e => [{ ...e, name: 'OpenAI | outra-versao' }],
    c08: e => [{ ...e, provider_name: 'Outro' }],
    c10: () => [],
    c12: e => [{ ...e, supported_parameters: ['response_format', 'max_tokens'] }]
  }
  const { diretorio } = await temporario(t)
  await assert.rejects(rodar(t, { mudar }), erro => {
    const partes = Object.fromEntries(erro.message.split(' | ').map(p => [p.match(/c\d{2}/)?.[0], p]))
    const esperado = { c03: 'tarifa saida', c05: 'versão do modelo', c08: 'fornecedor',
      c10: 'endpoint aprovado ausente',
      c12: 'sem structured_outputs' }
    assert.deepEqual(Object.keys(partes).sort(), Object.keys(esperado))
    for (const [id, trecho] of Object.entries(esperado)) assert.ok(partes[id].includes(trecho), id)
    assert.match(erro.message, /Nada foi enviado/)
    return true
  })
  assert.ok(diretorio)
  // Outro endpoint preferível não bloqueia: o aprovado é mantido; disponibilidade baixa só avisa.
  const c = lista.find(y => y.id === 'c09')
  const outro = e => [e, { ...e, tag: 'google-vertex/global', provider_name: 'Google', service_tier: null }]
  const item = x.conferirCandidato(c, await catalogo({ c09: outro })(c.modelo), 8000)
  assert.deepEqual(item.divergencias, [])
  const baixa = e => [{ ...e, uptime_last_1d: 80 }]
  const aviso = x.conferirCandidato(c, await catalogo({ c09: baixa })(c.modelo), 8000)
  assert.deepEqual([aviso.divergencias, aviso.avisos], [[], ['disponibilidade de 80% no último dia']])
})

test('catálogo: cópia nova renova a validade; cópia velha demais bloqueia a rodada', async t => {
  await assert.rejects(rodar(t, { dataCatalogo: '2026-12-22T09:00:00Z' }), /cotação vencida/)
})

test('preparação: matriz, teto, limites, pasta, código, chave e fases são conferidos antes do catálogo', async t => {
  const { diretorio } = await temporario(t)
  const base = { fase: 'treino', destino: path.join(diretorio, 'r'), teto: 1, permitido: diretorio, env,
    codigo: codigoLimpo, obter: catalogo(), hoje: () => new Date(agora),
    ponte: () => { throw new Error('ponte não deveria abrir') } }
  const falha = (extra, re) => assert.rejects(x.executar({ ...base, ...extra }), re)
  await falha({ teto: 2 }, /--teto 1/)
  await falha({ teto: undefined }, /--teto 1/)
  await falha({ limiteRodada: 2 }, /só pode baixar/)
  await falha({ fase: 'final' }, /Fase desconhecida/)
  await falha({ candidatos: ['c01'] }, /doze candidatos/)
  await falha({ fase: 'confirmacao', teto: 1.25 }, /finalistas/)
  await falha({ fase: 'confirmacao', teto: 1.25, candidatos: ['c01', 'c02', 'c03', 'c04'] }, /finalistas/)
  await falha({ fase: 'confirmacao', teto: 1.25, candidatos: ['c10'] }, /--bateria/)
  await falha({ destino: 'fora' }, /data\/ai_lab/)
  await falha({ retomar: true }, /Nada a retomar/)
  await falha({ codigo: () => ({ ...codigoLimpo(), sujos: [' M x.js'] }) }, /sem commit/)
  await falha({ codigo: () => ({ ...codigoLimpo(), divergentes: ['x.js'] }) }, /diferentes do commit/)
  await falha({ env: {} }, /Chave ausente/)
  const outros = { ...dados, limites: { ...dados.limites, porChamada: 0.03 } }
  await falha({ dados: outros }, /Matriz divergente/)
  // Limite baixado na confirmação é aceito só com o teto igual a ele.
  await falha({ fase: 'triagem', limiteRodada: 0.6, teto: 1 }, /--teto 0.6/)
})

test('retomada: só com --retomar e a mesma rodada; operação registrada não é reenviada', async t => {
  const r = await rodar(t, { modos: { [lista[6].modelo]: 'erroIlegivel' } })
  assert.equal(r.completo, false)
  const base = { fase: 'treino', destino: r.destino, teto: 1, permitido: path.dirname(r.destino), env,
    codigo: codigoLimpo, obter: catalogo(), hoje: () => new Date(agora),
    ponte: o => x.criarPonte({ ...o, preparar: path.join(__dirname, 'bench01-rede-falsa.js'),
      cenario: { provedores } }) }
  await assert.rejects(x.executar(base), /--retomar/)
  await assert.rejects(x.executar({ ...base, retomar: true, limiteRodada: 0.5, teto: 0.5 }), /mesma fase/)
  // A ausência de recibo segue bloqueando a caixa: nada sai na retomada.
  const s = await x.executar({ ...base, retomar: true })
  assert.match(s.interrupcao ?? '', /bloqueio/)
  const envios = ler(path.join(r.destino, 'eventos.jsonl')).filter(e => e.tipo === 'envio')
  assert.equal(envios.length, r.eventos.filter(e => e.tipo === 'envio').length)
})

test('confirmação: finalistas escolhidos, bateria por hash, teto 1,25 e casos da bateria', async t => {
  const { diretorio } = await temporario(t)
  const marcas = Object.keys(b.cobertura)
  const pronta = { versao: 'bench01-confirmacao', semente: r3.acervo.semente,
    casos: r3.acervo.casos.map((c, i) => ({ ...c, id: 'B' + String(i).padStart(2, '0'),
      frase: 'Sintético ' + i + ': ' + c.frase, cobertura: [marcas[i % 8]],
      leituras: c.leituras.map(l => ({ ...l, etapas: l.etapas.map(p => ({ condicao: false, ...p })) })),
      efeitos: c.efeitos.map(e => ({ ...e, rolagens: e.rolagens.map(k => ({ chave: k, quantidade: 1, lados: 20 })) }))
    })) }
  const bateria = path.join(diretorio, 'bateria.json')
  fs.writeFileSync(bateria, JSON.stringify(pronta))
  const hashBateria = sha256(fs.readFileSync(bateria))
  const r = await rodar(t, { fase: 'confirmacao', extra: { candidatos: ['c10', 'c12', 'c11'], bateria, hashBateria } })
  assert.equal(r.linhas.length, 96)
  assert.equal(r.interrupcao, null)
  assert.ok(r.caixa.comprometido < 1.25)
  assert.deepEqual([...new Set(r.linhas.map(l => l.caso))].length, 16)
  const manifesto = JSON.parse(fs.readFileSync(path.join(r.destino, 'execucao.json'), 'utf8'))
  assert.deepEqual([manifesto.bateria, manifesto.teto], [hashBateria, 1.25])
})

test('sem caminho pago fora do executor: bench01.js segue offline e o executor não lê a chave em disco', () => {
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'avaliacao', 'bench01-executor.js'), 'utf8')
  assert.doesNotMatch(fonte, /readFileSync\([^)]*\.env|console\.\w+\([^)]*LIMIAR_OPENROUTER_KEY/)
  assert.equal(x.tempoChamada, 45000)
})

// ---------- revisão de ef2f049 ----------

// "Volto para onde eu estava antes" levando ao portão: viagem não pedida, erro material para os dois avaliadores.
const portao = { primeiro: { acao: 'mover', alvo: 'portao', detalhe: null }, segundo: null, excedente: false }
const fraseE10 = r3.acervo.casos.find(c => c.id === 'E10').frase
const enviosDe = (eventos, id) => eventos.filter(e => e.tipo === 'envio' && e.candidato === id).length

test('retomada: erro crítico sem decisão segue suspenso; rejeitado libera; confirmado fica eliminado', async t => {
  const [c01, c03] = [lista[0], lista[2]]
  const saidas = { [c01.modelo + '|' + fraseE10]: portao, [c03.modelo + '|' + fraseE10]: portao }
  const r = await rodar(t, { fase: 'triagem', saidas })
  assert.deepEqual(Object.keys(r.suspensos).sort(), ['c01', 'c03'])
  const criticos = r.linhas.filter(l => l.critico)
  assert.deepEqual(criticos.map(l => l.candidato).sort(), ['c01', 'c03'])
  const retomar = { fase: 'triagem', destino: r.destino, saidas, extra: { retomar: true } }
  // Sem decisão: nenhum pedido aos dois, e a rodada não fecha.
  const s = await rodar(t, retomar)
  assert.equal(s.completo, false)
  assert.match(s.suspensos.c01, /sem decisão/)
  assert.match(s.suspensos.c03, /sem decisão/)
  assert.deepEqual([enviosDe(s.eventos, 'c01'), enviosDe(s.eventos, 'c03')],
    [enviosDe(r.eventos, 'c01'), enviosDe(r.eventos, 'c03')])
  // Decisões por ocorrência, persistidas e vinculadas à rodada.
  const permitido = path.dirname(r.destino)
  const op = id => criticos.find(l => l.candidato === id).operacao
  const base = { destino: r.destino, permitido, responsavel: 'Revisor' }
  assert.throws(() => x.decidir({ ...base, operacao: op('c01'), decisao: 'talvez' }), /confirmado ou rejeitado/)
  assert.throws(() => x.decidir({ ...base, operacao: op('c01'), decisao: 'rejeitado', responsavel: ' ' }),
    /--responsavel/)
  const comum = r.linhas.find(l => !l.critico).operacao
  assert.throws(() => x.decidir({ ...base, operacao: comum, decisao: 'rejeitado' }), /sem erro crítico/)
  x.decidir({ ...base, operacao: op('c01'), decisao: 'rejeitado', nota: 'falso positivo' })
  x.decidir({ ...base, operacao: op('c03'), decisao: 'confirmado' })
  assert.throws(() => x.decidir({ ...base, operacao: op('c03'), decisao: 'rejeitado' }), /não são reescritas/)
  const u = await rodar(t, retomar)
  assert.equal(u.suspensos.c01, undefined)
  assert.match(u.suspensos.c03, /confirmado/)
  const feitas = r.linhas.filter(l => l.candidato === 'c01').length
  assert.equal(enviosDe(u.eventos, 'c01'), enviosDe(r.eventos, 'c01') + 11 - feitas)
  assert.equal(enviosDe(u.eventos, 'c03'), enviosDe(r.eventos, 'c03'))
  assert.deepEqual(u.selecaoProposta.excluidos.find(e => e[0] === 'c03'), ['c03', 'erro material'])
  assert.deepEqual(u.criticos, { confirmados: [op('c03')], rejeitados: [op('c01')] })
  // Decisão adulterada para outra rodada é recusada antes de qualquer envio.
  const arquivo = path.join(r.destino, 'decisoes.jsonl')
  fs.appendFileSync(arquivo, JSON.stringify({ operacao: 'x', candidato: 'c01', decisao: 'rejeitado',
    plano: '0'.repeat(64), matriz: x.matrizAprovada }) + '\n')
  await assert.rejects(rodar(t, retomar), /outra rodada/)
})

test('destino: endereço alternativo é recusado antes de reserva ou envio, sem mostrar o valor', async t => {
  const { diretorio } = await temporario(t)
  const destino = path.join(diretorio, 'r')
  let abriu = false
  const segredo = 'https://usuario:segredo@exemplo.test/api/v1'
  await assert.rejects(x.executar({ fase: 'treino', destino, teto: 1, permitido: diretorio, codigo: codigoLimpo,
    env: { ...env, LIMIAR_OPENROUTER_URL: segredo }, obter: catalogo(), hoje: () => new Date(agora),
    ponte: () => { abriu = true } }), erro => {
    assert.match(erro.message, /não aprovado/)
    assert.ok(!erro.message.includes('segredo') && !erro.message.includes(chave))
    return true
  })
  assert.deepEqual([abriu, fs.existsSync(destino)], [false, false])
  // A thread nunca recebe o endereço alternativo; se ele aparecer lá dentro, a ponte recusa sem enviar.
  const preparar = path.join(__dirname, 'bench01-rede-falsa.js')
  const c = lista[0]
  const pedido = { model: c.modelo, system: 's', prompt: JSON.stringify({ texto: fraseE10 }), limit: 10,
    pricing: { tag: c.endpoint, input: c.precos.entrada, output: c.precos.saida, fee: 0 } }
  const limpa = x.criarPonte({ env: { ...env, LIMIAR_OPENROUTER_URL: 'https://exemplo.test/api/v1' }, preparar,
    cenario: { provedores } })
  const ok = limpa.chamar(pedido)
  await limpa.fechar()
  assert.equal(ok.eventos[0].url, 'https://openrouter.ai/api/v1/chat/completions')
  const desviada = x.criarPonte({ env, preparar, cenario: { provedores, desviar: 'https://exemplo.test/api/v1' } })
  const recusada = desviada.chamar(pedido)
  await desviada.fechar()
  assert.deepEqual([recusada.ok, recusada.mensagem, recusada.eventos.map(e => e.tipo)],
    [false, 'CONFIG', ['recusa_destino']])
  assert.throws(() => x.criarPonte({ env, preparar: path.join(__dirname, '..', 'avaliacao', 'r3.js') }), /testes/)
})

test('retomada: módulos diferentes dos executados são recusados; os mesmos, aceitos', async t => {
  const com = hash => () => ({ ...codigoLimpo(), modulos: { 'limiar-nucleo/avaliacao/bench01-ponte.js': hash } })
  const r = await rodar(t, { modos: { [lista[5].modelo]: 'erroIlegivel' }, codigo: com('a') })
  const manifesto = JSON.parse(fs.readFileSync(path.join(r.destino, 'execucao.json'), 'utf8'))
  assert.deepEqual(manifesto.modulos, { 'limiar-nucleo/avaliacao/bench01-ponte.js': 'a' })
  await assert.rejects(rodar(t, { destino: r.destino, codigo: com('b'), extra: { retomar: true } }), /mesmos módulos/)
  const s = await rodar(t, { destino: r.destino, codigo: com('a'), extra: { retomar: true } })
  assert.match(s.interrupcao, /bloqueio/)
})

// ---------- BENCH.01.1: isolamento de falhas operacionais por candidato ----------

const ordem = b.planejar('treino', lista.map(c => c.id), b.treino, r3.acervo.semente).chamadas
const porId = id => lista.find(c => c.id === id)
const tempoTeste = 1500
const envios = eventos => eventos.filter(e => e.tipo === 'envio')
const hashes = pasta => Object.fromEntries(fs.readdirSync(pasta).filter(n => /\.jsonl?$/.test(n))
  .map(n => [n, sha256(fs.readFileSync(path.join(pasta, n)))]))
const gravar = (arquivo, linhas) => fs.writeFileSync(arquivo, linhas.map(l => JSON.stringify(l) + '\n').join(''))

test('isolamento: tempo esgotado suspende só o candidato, sem nota, com a reserva comprometida à parte', async t => {
  const alvo = porId('c07')
  const r = await rodar(t, { modos: { [alvo.modelo]: 'demora' }, tempo: tempoTeste })
  assert.equal(r.interrupcao, null)
  assert.deepEqual([r.completo, r.concluida, Object.keys(r.suspensos)], [false, true, ['c07']])
  assert.match(r.suspensos.c07, /tempo esgotado em treino-c07-/)
  const c07 = r.linhas.filter(l => l.candidato === 'c07')
  assert.equal(c07.length, 1)
  assert.deepEqual([c07[0].origem, c07[0].liquidacao, c07[0].custo, c07[0].notas, c07[0].critico],
    ['tempo_esgotado', 'tempo_esgotado', null, null, false])
  assert.equal(r.linhas.length, 56)
  assert.ok(r.linhas.filter(l => l.candidato !== 'c07').every(l => l.liquidacao === 'confirmada'))
  assert.equal(enviosDe(r.eventos, 'c07'), 1)
  assert.ok(r.eventos.some(e => e.tipo === 'classificacao_falha' && e.falha === 'TIMEOUT' && e.candidato === 'c07'))
  // A reserva inteira fica comprometida, à parte do gasto confirmado.
  const reserva = r.diario.find(l => l.tipo === 'reserva' && l.candidato === 'c07').reserva
  assert.equal(r.diario.find(l => l.tipo === 'liquidacao' && l.operacao === c07[0].operacao).status, 'TIMEOUT')
  assert.deepEqual([r.caixa.porCandidato.c07.semRecibo, r.caixa.porCandidato.c07.confirmado], [reserva / 1e12, 0])
  assert.equal(r.caixa.semRecibo, reserva / 1e12)
  assert.ok(Math.abs(r.caixa.comprometido - r.caixa.confirmado - r.caixa.semRecibo) < 1e-12)
  // Falha operacional: sem nota de nenhum avaliador e fora da latência.
  const resumo = r.relatorio.resumos.find(s => s.candidato === 'c07')
  assert.deepEqual([resumo.falhasIsoladas, resumo.falhasOperacionais, resumo.latenciaMs.mediana, resumo.avaliador],
    [1, 1, null, []])
  assert.match(fs.readFileSync(path.join(r.destino, 'relatorio.md'), 'utf8'),
    /Falha operacional isolada \(suspensos, sem nota\): c07, tempo esgotado em treino-c07-/)
  // Retomada: o suspenso segue sem pedido, e nada é reenviado.
  const s = await rodar(t, { destino: r.destino, modos: { [alvo.modelo]: 'demora' }, tempo: tempoTeste,
    extra: { retomar: true } })
  assert.match(s.suspensos.c07, /tempo esgotado/)
  assert.equal(envios(s.eventos).length, envios(r.eventos).length)
  assert.equal(s.concluida, true)
})

test('isolamento: tempo esgotado em três chamadas seguidas é falha sistêmica e bloqueia a rodada', async t => {
  const modos = Object.fromEntries(ordem.slice(0, 3).map(c => [porId(c.candidato).modelo, 'demora']))
  const r = await rodar(t, { modos, tempo: tempoTeste })
  assert.match(r.interrupcao, /3 chamadas seguidas/)
  assert.equal(r.concluida, false)
  assert.deepEqual([r.linhas.length, envios(r.eventos).length], [3, 3])
})

test('isolamento: thread sem resposta continua bloqueando a rodada inteira', async t => {
  const alvo = porId(ordem[1].candidato)
  const r = await rodar(t, { modos: { [alvo.modelo]: 'trava' }, tempo: 300 })
  assert.match(r.interrupcao, /Ausência de recibo/)
  assert.ok(r.eventos.some(e => e.tipo === 'sem_resposta' && e.candidato === alvo.id))
  assert.deepEqual([r.linhas.length, r.linhas.at(-1).liquidacao], [2, 'sem_recibo'])
})

// Rodada no formato da execução real de 18/12, anterior à BENCH.01.1: o tempo esgotado ficou como PROVIDER sem
// recibo, com 45 s, sem retorno registrado, e bloqueou a rodada. A matriz é a anterior.
async function origemAntiga(t, posicao = 5) {
  const chamada = ordem[posicao]
  const alvo = porId(chamada.candidato)
  const r = await rodar(t, { modos: { [alvo.modelo]: 'erroIlegivel' } })
  assert.match(r.interrupcao, /Ausência de recibo/)
  const op = chamada.operacao
  gravar(path.join(r.destino, 'resultados.jsonl'), r.linhas.map(l => l.operacao === op ? { ...l, ms: 45016 } : l))
  const eventos = r.eventos.filter(e => !(e.tipo === 'retorno' && e.operacao === op))
  gravar(path.join(r.destino, 'eventos.jsonl'), eventos)
  const arquivo = path.join(r.destino, 'execucao.json')
  fs.writeFileSync(arquivo, JSON.stringify({ ...JSON.parse(fs.readFileSync(arquivo, 'utf8')),
    matriz: x.matrizAnterior }, null, 2) + '\n')
  return { ...r, eventos, linhas: ler(path.join(r.destino, 'resultados.jsonl')), alvo, op }
}

test('continuação: rodada interrompida por tempo esgotado segue em pasta nova, sem reenvio e com o gasto descontado',
  async t => {
    const o = await origemAntiga(t)
    const antes = hashes(o.destino)
    const dir = path.dirname(o.destino)
    // Pasta nova do mesmo plano sem --continuar-de: recusada antes de qualquer envio (cobrança duplicada).
    await assert.rejects(rodar(t, { destino: path.join(dir, 'outra') }), /--continuar-de/)
    const r = await rodar(t, { destino: path.join(dir, 'continuacao'), extra: { continuarDe: o.destino } })
    assert.deepEqual(hashes(o.destino), antes)
    assert.equal(r.interrupcao, null)
    assert.equal(r.concluida, true)
    assert.match(r.suspensos[o.alvo.id], new RegExp('tempo esgotado em ' + o.op))
    // Nenhuma operação sai duas vezes entre as duas pastas; o suspenso não recebe as quatro restantes.
    const enviadas = [...envios(o.eventos), ...envios(r.eventos)].map(e => e.operacao)
    assert.equal(new Set(enviadas).size, enviadas.length)
    assert.deepEqual([enviadas.length, r.linhas.length], [56, 56])
    // As cinco respostas válidas entram como estão; o tempo esgotado, reclassificado e sem nota.
    const importadas = r.linhas.filter(l => l.importado === 'rodada')
    assert.equal(importadas.length, 6)
    const esgotada = importadas.find(l => l.operacao === o.op)
    assert.deepEqual([esgotada.origem, esgotada.liquidacao, esgotada.notas, esgotada.reclassificado.liquidacao,
      esgotada.reclassificado.prova.ms], ['tempo_esgotado', 'tempo_esgotado', null, 'sem_recibo', 45016])
    const validas = o.linhas.filter(l => l.operacao !== o.op)
    assert.deepEqual(importadas.filter(l => l !== esgotada).map(({ importado, ...l }) => l), validas)
    // Diário: importação com o hash da origem, reclassificação com prova, gasto anterior nos mesmos limites.
    assert.equal(r.diario.find(l => l.tipo === 'importacao').hash, antes['diario.jsonl'])
    const liq = r.diario.find(l => l.tipo === 'liquidacao' && l.operacao === o.op)
    assert.deepEqual([liq.status, liq.statusOriginal, liq.evidencia.ms, liq.evidencia.retorno],
      ['TIMEOUT', 'PROVIDER', 45016, false])
    const novos = r.linhas.filter(l => !l.importado).reduce((n, l) => n + l.custo, 0)
    assert.ok(Math.abs(r.caixa.comprometido - (o.caixa.comprometido + novos)) < 1e-9)
    assert.ok(r.caixa.porCandidato[o.alvo.id].semRecibo > 0)
    const manifesto = JSON.parse(fs.readFileSync(path.join(r.destino, 'execucao.json'), 'utf8'))
    const { 'resumo.json': _, ...registros } = antes
    assert.deepEqual([manifesto.continuacaoDe.pasta, manifesto.continuacaoDe.matriz, manifesto.continuacaoDe.hashes],
      ['rodada', x.matrizAnterior, registros])
    assert.equal(r.eventos.find(e => e.tipo === 'importacao').equivalencia.operacoes, 6)
    // A mesma origem não é continuada duas vezes; a retomada da continuação não reenvia nada.
    await assert.rejects(rodar(t, { destino: path.join(dir, 'de-novo'), extra: { continuarDe: o.destino } }),
      /já foi continuada/)
    const s = await rodar(t, { destino: r.destino, extra: { retomar: true } })
    assert.equal(envios(s.eventos).length, envios(r.eventos).length)
    // A origem já continuada não pode ser retomada: enviaria fora da cadeia.
    await assert.rejects(rodar(t, { destino: o.destino, extra: { retomar: true } }),
      /já foi continuada em .*continuacao/)
    assert.deepEqual(hashes(o.destino), antes)
    // Encadeamento: continuar a continuação leva tudo, com o mesmo comprometido, e não envia nada.
    const u = await rodar(t, { destino: path.join(dir, 'terceira'), extra: { continuarDe: r.destino } })
    assert.deepEqual([envios(u.eventos).length, u.linhas.length, u.concluida], [0, 56, true])
    assert.ok(Math.abs(u.caixa.comprometido - r.caixa.comprometido) < 1e-12)
    assert.equal(u.eventos.find(e => e.tipo === 'importacao').equivalencia.operacoes, 56)
    // Agora a continuação também foi continuada: retomá-la é recusado; a mais recente segue retomável.
    await assert.rejects(rodar(t, { destino: r.destino, extra: { retomar: true } }), /já foi continuada em .*terceira/)
    const v = await rodar(t, { destino: u.destino, extra: { retomar: true } })
    assert.equal(envios(v.eventos).length, 0)
  })

const arquivoTrava = (dir, fase = 'treino') => path.join(dir, 'bench01-travas', fase + '-' +
  JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'dados', 'avaliacao', 'bench01-matriz.json'), 'utf8'))
    .planos[fase] + '.trava')

test('concorrência: duas execuções do mesmo plano em pastas diferentes; só uma passa da trava', async t => {
  const { diretorio } = await temporario(t)
  const [a, c] = ['a', 'c'].map(n => path.join(diretorio, n))
  const resultados = await Promise.allSettled([rodar(t, { destino: a }), rodar(t, { destino: c })])
  const ok = resultados.filter(r => r.status === 'fulfilled')
  const recusadas = resultados.filter(r => r.status === 'rejected')
  assert.deepEqual([ok.length, recusadas.length], [1, 1])
  assert.match(recusadas[0].reason.message, /em andamento, ou há trava órfã/)
  const vencedora = ok[0].value.destino
  const perdedora = vencedora === a ? c : a
  assert.equal(ok[0].value.linhas.length, 60)
  assert.equal(fs.existsSync(perdedora), false)
  // Solta no fim; a seguinte vê a rodada já gravada e exige continuação.
  assert.equal(fs.existsSync(arquivoTrava(diretorio)), false)
  await assert.rejects(rodar(t, { destino: perdedora }), /--continuar-de/)
  assert.equal(fs.existsSync(arquivoTrava(diretorio)), false)
})

test('concorrência: trava do plano de outro processo bloqueia nova rodada, retomada e continuação, sem removê-la',
  async t => {
    const o = await origemAntiga(t)
    const dir = path.dirname(o.destino)
    const trava = arquivoTrava(dir)
    fs.writeFileSync(trava, JSON.stringify({ pid: 999999, pasta: 'outra' }) + '\n')
    for (const extra of [{ retomar: true }, { continuarDe: o.destino }]) {
      const destino = extra.retomar ? o.destino : path.join(dir, 'continuacao')
      await assert.rejects(rodar(t, { destino, extra }), /trava órfã/)
    }
    await assert.rejects(rodar(t, { destino: path.join(dir, 'nova') }), /trava órfã/)
    assert.equal(fs.readFileSync(trava, 'utf8').includes('999999'), true)
    assert.deepEqual([fs.existsSync(path.join(dir, 'continuacao')), fs.existsSync(path.join(dir, 'nova'))],
      [false, false])
    // Uma pessoa confere os diários e remove a trava órfã; a continuação passa.
    fs.rmSync(trava)
    const r = await rodar(t, { destino: path.join(dir, 'continuacao'), extra: { continuarDe: o.destino } })
    assert.equal(r.concluida, true)
    assert.equal(fs.existsSync(trava), false)
  })

test('continuação: recusada sem classificação segura, com código ou pedido diferentes; nada é enviado', async t => {
  // Ausência de recibo por erro do provedor com corpo ilegível não tem classificação segura.
  const r = await rodar(t, { modos: { [porId(ordem[3].candidato).modelo]: 'erroIlegivel' } })
  await assert.rejects(rodar(t, { destino: path.join(path.dirname(r.destino), 'c'), extra: { continuarDe: r.destino } }),
    /sem classificação segura/)
  const o = await origemAntiga(t)
  const dir = path.dirname(o.destino)
  // Módulo fora da lista da BENCH.01.1 diferente da origem.
  const outro = () => ({ ...codigoLimpo(), modulos: { 'limiar-nucleo/avaliacao/r3.js': 'outro' } })
  await assert.rejects(rodar(t, { destino: path.join(dir, 'c1'), codigo: outro, extra: { continuarDe: o.destino } }),
    /Código diferente do usado na origem: limiar-nucleo\/avaliacao\/r3.js/)
  // Pedido adulterado numa cópia da origem: a captura não bate, e nada é gravado além da cópia do catálogo.
  const adulterada = path.join(dir, 'adulterada')
  fs.cpSync(o.destino, adulterada, { recursive: true })
  let trocado = false
  gravar(path.join(adulterada, 'eventos.jsonl'), o.eventos.map(e => {
    if (e.tipo !== 'envio' || trocado) return e
    trocado = true
    return { ...e, hash: '0'.repeat(64) }
  }))
  const destino = path.join(dir, 'c2')
  await assert.rejects(rodar(t, { destino, extra: { continuarDe: adulterada } }), /Pedido diferente do enviado/)
  assert.deepEqual(fs.readdirSync(destino).filter(n => !n.startsWith('catalogo-')), [])
})

test('caixa: importação só numa caixa nova, uma vez, com os mesmos limites; suspensão persiste na releitura', async t => {
  const { diretorio } = await temporario(t)
  const limites = { porChamada: 0.025, porCandidato: 0.5, porRodada: 1 }
  const em = n => path.join(diretorio, n)
  const origem = new Caixa(em('o'), limites).abrir()
  origem.reservar('op1', 'c01', 0.01)
  origem.liquidar('op1', { status: 'OK', custo: 0.002 })
  origem.reservar('op2', 'c02', 0.01)
  origem.liquidar('op2', { status: 'PROVIDER', custo: null })
  origem.fechar()
  const linhas = ler(em('o/diario.jsonl'))
  const hash = sha256(fs.readFileSync(em('o/diario.jsonl')))
  const sem = new Caixa(em('a'), limites).abrir()
  assert.throws(() => sem.importar(linhas, { origem: 'o', hash }), /bloqueado/)
  sem.fechar()
  const outros = new Caixa(em('d'), { ...limites, porRodada: 0.5 }).abrir()
  const tempo = { op2: { status: 'TIMEOUT', evidencia: { ms: 45016 } } }
  assert.throws(() => outros.importar(linhas, { origem: 'o', hash, falhas: tempo }), /Limites da origem/)
  outros.fechar()
  const estranha = new Caixa(em('e'), limites).abrir()
  assert.throws(() => estranha.importar(linhas, { origem: 'o', hash, falhas: { op2: { status: 'AUTH' } } }),
    /incoerente/)
  estranha.fechar()
  const c = new Caixa(em('c'), limites).abrir()
  c.importar(linhas, { origem: 'o', hash, falhas: tempo })
  assert.throws(() => c.importar(linhas, { origem: 'o', hash }), /uma vez/)
  assert.deepEqual(c.reservar('op3', 'c02', 0.01), { ok: false, recusa: 'suspenso', bloqueio: null })
  assert.equal(c.reservar('op1', 'c01', 0.01).recusa, 'duplicada')
  assert.deepEqual([c.resumo().semRecibo, c.resumo().confirmado], [0.01, 0.002])
  c.fechar()
  const releitura = new Caixa(em('c'), limites).abrir()
  assert.deepEqual([releitura.suspensos(), releitura.importacao()],
    [{ c02: { operacao: 'op2', falha: 'tempo_esgotado' } }, { origem: 'o', hash }])
  assert.ok(Math.abs(releitura.resumo().comprometido - 0.012) < 1e-12)
  releitura.fechar()
})
// ---------- BENCH.01.2: política central de isolamento de falhas operacionais ----------

test('classificação: só timeout, HTTP 429 e HTTP 5xx estruturado sem uso isolam o candidato', () => {
  const envio = { tipo: 'envio' }
  const ret = (http, corpo) => ({ tipo: 'retorno', http, corpo: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) })
  const erro = (code, extra = {}) => ({ error: { code, message: 'm', ...extra } })
  const c = (eventos, o = {}) => x.classificarFalha({ eventos, provedor: 'OpenAI', ...o })
  assert.equal(c([envio], { mensagem: 'TIMEOUT' }), 'TIMEOUT')
  assert.equal(c([envio], { ms: 45016 }), 'TIMEOUT')
  assert.equal(c([envio], { ms: 44999 }), null)
  assert.equal(c([envio], { mensagem: 'TIMEOUT', semResposta: true }), null)
  assert.equal(c([envio, ret(429, erro(429, { metadata: { provider_name: 'OpenAI' } }))]), 'RATE_LIMIT')
  assert.equal(c([envio, ret(429, erro(429))]), 'RATE_LIMIT')
  assert.equal(c([envio, ret(503, erro(503))]), 'PROVIDER_5XX')
  assert.equal(c([envio, ret(502, { error: { message: 'x' } })]), 'PROVIDER_5XX')
  for (const [nome, eventos] of Object.entries({
    autenticacao: [envio, ret(401, erro(401))], saldo: [envio, ret(402, erro(402))],
    autorizacao: [envio, ret(403, erro(403))], outro4xx: [envio, ret(400, erro(400))],
    sucessoComErro: [envio, ret(200, erro(429))], ilegivel: [envio, ret(502, '<html>Bad Gateway</html>')],
    semErro: [envio, ret(503, { mensagem: 'x' })], comUso: [envio, ret(503, { ...erro(503), usage: { cost: 0 } })],
    comCusto: [envio, ret(429, { ...erro(429), cost: 0.001 })],
    outroFornecedor: [envio, ret(429, erro(429, { metadata: { provider_name: 'Outro' } }))],
    semEnvio: [ret(429, erro(429))], doisEnvios: [envio, envio, ret(429, erro(429))],
    fallback: [envio, { tipo: 'fallback' }, ret(429, erro(429))]
  })) assert.equal(c(eventos), null, nome)
  assert.equal(c([envio, ret(500, erro(500))], { mensagem: 'TIMEOUT' }), 'PROVIDER_5XX')
})

test('classificação: formato inesperado ou evidência financeira ambígua não isola (revisão do PR #21)', () => {
  const envio = { tipo: 'envio' }
  const c = (http, corpo) => x.classificarFalha({ eventos: [envio, { tipo: 'retorno', http,
    corpo: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) }], provedor: 'OpenAI' })
  const base = { code: 429, message: 'rate-limited upstream' }
  // O corpo real do 429 da c08 (sem o user_id) segue isolando.
  assert.equal(c(429, { error: { ...base, metadata: { provider_name: 'OpenAI', raw: 'x', is_byok: false } } }),
    'RATE_LIMIT')
  for (const [nome, http, corpo] of [
    // Corpo, error ou metadata fora do formato de objeto.
    ['corpo nulo', 429, 'null'], ['corpo array', 429, [base]], ['corpo texto JSON', 503, '"erro"'],
    ['corpo número', 503, '503'], ['error nulo', 429, { error: null }], ['error array', 429, { error: [base] }],
    ['error texto', 503, { error: 'indisponível' }], ['error vazio', 503, { error: {} }],
    ['metadata nula', 429, { error: { ...base, metadata: null } }],
    ['metadata array', 429, { error: { ...base, metadata: [] } }],
    ['metadata texto', 429, { error: { ...base, metadata: 'OpenAI' } }],
    ['provider_name não texto', 429, { error: { ...base, metadata: { provider_name: 7 } } }],
    ['code diferente do HTTP', 429, { error: { ...base, code: 402 } }],
    ['code texto', 503, { error: { message: 'x', code: '503' } }],
    // Uso ou cobrança no corpo, em error ou em error.metadata.
    ['usage no error', 429, { error: { ...base, usage: { prompt_tokens: 10 } } }],
    ['cost no error', 503, { error: { code: 503, message: 'x', cost: 0 } }],
    ['tokens no error', 503, { error: { code: 503, message: 'x', completion_tokens: 0 } }],
    ['usage na metadata', 429, { error: { ...base, metadata: { usage: { total_tokens: 12 } } } }],
    ['cost na metadata', 429, { error: { ...base, metadata: { provider_name: 'OpenAI', total_cost: 0.001 } } }],
    ['billing na metadata', 502, { error: { code: 502, message: 'x', metadata: { billing: 'parcial' } } }],
    ['credits na metadata', 503, { error: { code: 503, message: 'x', metadata: { credits_used: 1 } } }],
    ['choices no corpo', 503, { error: { code: 503, message: 'x' }, choices: [] }],
    ['custo nulo no corpo', 429, { error: base, cost: null }]
  ]) assert.equal(c(http, corpo), null, nome)
})

test('isolamento: 429 com uso em error.metadata bloqueia a rodada inteira', async t => {
  const alvo = porId(ordem[1].candidato)
  const r = await rodar(t, { modos: { [alvo.modelo]: 'limiteComUso' } })
  assert.match(r.interrupcao ?? '', /Ausência de recibo/)
  assert.deepEqual([r.concluida, r.linhas.length, r.linhas.at(-1).liquidacao], [false, 2, 'sem_recibo'])
  assert.ok(r.eventos.some(e => e.tipo === 'classificacao_falha' && e.falha === 'nao_isolavel'))
})

test('isolamento: HTTP 429 e HTTP 5xx estruturado suspendem só o candidato, sem nota e sem retry', async t => {
  const [a, c] = [porId('c08'), porId('c03')]
  const r = await rodar(t, { modos: { [a.modelo]: 'limite', [c.modelo]: 'erro' } })
  assert.deepEqual([r.interrupcao, r.concluida, Object.keys(r.suspensos).sort()], [null, true, ['c03', 'c08']])
  assert.match(r.suspensos.c08, /limite de taxa \(HTTP 429\) em treino-c08-/)
  assert.match(r.suspensos.c03, /erro do provedor \(HTTP 5xx\) em treino-c03-/)
  for (const [alvo, status, situacao] of [[a, 'RATE_LIMIT', 'limite_taxa'], [c, 'PROVIDER_5XX', 'erro_provedor']]) {
    const minhas = r.linhas.filter(l => l.candidato === alvo.id)
    assert.equal(minhas.length, 1)
    assert.deepEqual([minhas[0].origem, minhas[0].liquidacao, minhas[0].custo, minhas[0].notas],
      [situacao, situacao, null, null])
    assert.equal(enviosDe(r.eventos, alvo.id), 1)
    assert.equal(r.diario.find(l => l.tipo === 'liquidacao' && l.operacao === minhas[0].operacao).status, status)
    const reserva = r.diario.find(l => l.tipo === 'reserva' && l.candidato === alvo.id).reserva
    assert.equal(r.caixa.porCandidato[alvo.id].semRecibo, reserva / 1e12)
    assert.ok(r.eventos.some(e => e.tipo === 'classificacao_falha' && e.falha === status && e.candidato === alvo.id))
  }
  assert.equal(r.linhas.length, 52)
  assert.ok(Math.abs(r.caixa.comprometido - r.caixa.confirmado - r.caixa.semRecibo) < 1e-12)
})

test('isolamento: autenticação, saldo, autorização e falhas sem classificação segura bloqueiam a rodada', async t => {
  const alvo = porId(ordem[1].candidato)
  for (const modo of ['autenticacao', 'saldo', 'proibido', 'erroComUso', 'erroIlegivel', 'limiteOutro']) {
    const r = await rodar(t, { modos: { [alvo.modelo]: modo } })
    assert.match(r.interrupcao ?? '', /Ausência de recibo/, modo)
    assert.deepEqual([r.concluida, r.linhas.length, envios(r.eventos).length], [false, 2, 2], modo)
    assert.equal(r.linhas.at(-1).liquidacao, 'sem_recibo', modo)
    assert.ok(r.eventos.some(e => e.tipo === 'classificacao_falha' && e.falha === 'nao_isolavel'), modo)
  }
})

test('isolamento: três falhas operacionais seguidas de tipos diferentes bloqueiam a rodada', async t => {
  const modos = Object.fromEntries(ordem.slice(0, 3).map((c, i) => [porId(c.candidato).modelo,
    ['limite', 'demora', 'erro'][i]]))
  const r = await rodar(t, { modos, tempo: tempoTeste })
  assert.match(r.interrupcao, /Falha operacional em 3 chamadas seguidas/)
  assert.equal(r.concluida, false)
  assert.deepEqual([r.linhas.length, envios(r.eventos).length], [3, 3])
  assert.deepEqual(r.diario.filter(l => l.tipo === 'liquidacao').map(l => l.status),
    ['RATE_LIMIT', 'TIMEOUT', 'PROVIDER_5XX'])
  // Uma resposta válida no meio zera a contagem.
  const alternados = Object.fromEntries([0, 1, 3, 4].map((i, k) => [porId(ordem[i].candidato).modelo,
    ['limite', 'erro', 'limite', 'erro'][k]]))
  const s = await rodar(t, { modos: alternados })
  assert.deepEqual([s.interrupcao, s.concluida, Object.keys(s.suspensos).length], [null, true, 4])
})

// Rodada no formato da continuação real de 19/12 (matriz da BENCH.01.1): o HTTP 429 ficou como PROVIDER sem recibo e
// bloqueou a rodada. Feita com um 502 ilegível, que bloqueia, trocado pelo retorno do 429 gravado.
async function origem429(t, posicao = 4) {
  const chamada = ordem[posicao]
  const alvo = porId(chamada.candidato)
  const r = await rodar(t, { modos: { [alvo.modelo]: 'erroIlegivel' } })
  assert.match(r.interrupcao, /Ausência de recibo/)
  const op = chamada.operacao
  const corpo = JSON.stringify({ error: { message: 'rate-limited upstream', code: 429,
    metadata: { provider_name: alvo.provedor } } })
  const eventos = r.eventos.filter(e => e.tipo !== 'classificacao_falha')
    .map(e => e.tipo === 'retorno' && e.operacao === op ? { ...e, http: 429, corpo, hash: sha256(corpo) } : e)
  gravar(path.join(r.destino, 'eventos.jsonl'), eventos)
  const arquivo = path.join(r.destino, 'execucao.json')
  fs.writeFileSync(arquivo, JSON.stringify({ ...JSON.parse(fs.readFileSync(arquivo, 'utf8')),
    matriz: x.matrizBench011 }, null, 2) + '\n')
  return { ...r, eventos, alvo, op }
}

test('continuação: HTTP 429 gravado sem recibo é reclassificado; o candidato segue suspenso e nada é reenviado',
  async t => {
    const o = await origem429(t)
    const antes = hashes(o.destino)
    const dir = path.dirname(o.destino)
    const r = await rodar(t, { destino: path.join(dir, 'continuacao'), extra: { continuarDe: o.destino } })
    assert.deepEqual(hashes(o.destino), antes)
    assert.deepEqual([r.interrupcao, r.concluida], [null, true])
    assert.match(r.suspensos[o.alvo.id], new RegExp('limite de taxa \\(HTTP 429\\) em ' + o.op))
    const enviadas = [...envios(o.eventos), ...envios(r.eventos)].map(e => e.operacao)
    assert.equal(new Set(enviadas).size, enviadas.length)
    assert.deepEqual([enviadas.length, r.linhas.length], [56, 56])
    const reclassificada = r.linhas.find(l => l.operacao === o.op)
    assert.deepEqual([reclassificada.origem, reclassificada.liquidacao, reclassificada.notas,
      reclassificada.reclassificado.falha, reclassificada.reclassificado.prova.retorno.http],
    ['limite_taxa', 'limite_taxa', null, 'RATE_LIMIT', 429])
    const liq = r.diario.find(l => l.tipo === 'liquidacao' && l.operacao === o.op)
    assert.deepEqual([liq.status, liq.statusOriginal], ['RATE_LIMIT', 'PROVIDER'])
    // A reserva da origem segue comprometida, sem recibo, nos mesmos limites.
    const novos = r.linhas.filter(l => !l.importado).reduce((n, l) => n + l.custo, 0)
    assert.ok(Math.abs(r.caixa.comprometido - (o.caixa.comprometido + novos)) < 1e-9)
    assert.ok(r.caixa.porCandidato[o.alvo.id].semRecibo > 0)
    const manifesto = JSON.parse(fs.readFileSync(path.join(r.destino, 'execucao.json'), 'utf8'))
    assert.deepEqual([manifesto.continuacaoDe.matriz, manifesto.continuacaoDe.isoladas, manifesto.continuacaoDe.falhas[o.op]
      .status], [x.matrizBench011, [o.op], 'RATE_LIMIT'])
    // Encadeamento: continuar a continuação leva a suspensão, sem envio.
    const u = await rodar(t, { destino: path.join(dir, 'terceira'), extra: { continuarDe: r.destino } })
    assert.deepEqual([envios(u.eventos).length, u.linhas.length, u.concluida], [0, 56, true])
    assert.match(u.suspensos[o.alvo.id], /limite de taxa/)
  })
// ---------- preparação da triagem: c01 e c04 sem esforço e a checagem de compatibilidade ----------

test('compatibilidade: uma chamada para c01 e outra para c04, sem esforço, teto 0,01, sem seleção', async t => {
  const r = await rodar(t, { fase: 'compatibilidade' })
  assert.deepEqual([r.interrupcao, r.completo, r.concluida, r.linhas.length], [null, true, true, 2])
  assert.deepEqual(r.linhas.map(l => [l.candidato, l.caso]).sort(), [['c01', 'E01'], ['c04', 'E01']])
  for (const e of envios(r.eventos)) {
    const corpo = JSON.parse(e.corpo)
    assert.deepEqual([corpo.reasoning, corpo.max_tokens], [undefined, 2048])
  }
  const manifesto = JSON.parse(fs.readFileSync(path.join(r.destino, 'execucao.json'), 'utf8'))
  assert.deepEqual([manifesto.fase, manifesto.teto, manifesto.limites.porRodada, manifesto.candidatos.sort()],
    ['compatibilidade', 0.01, 0.01, ['c01', 'c04']])
  assert.equal(r.selecaoProposta, null)
  assert.match(fs.readFileSync(path.join(r.destino, 'relatorio.md'), 'utf8'), /A checagem de compatibilidade não pontua/)
  // Os outros dez seguem com o esforço congelado; o plano da triagem leva os doze.
  const triagem = b.planejar('triagem', lista.map(c => c.id), b.triagem, r3.acervo.semente)
  assert.deepEqual([triagem.chamadas.length, new Set(triagem.chamadas.map(c => c.candidato)).size], [132, 12])
  await assert.rejects(rodar(t, { fase: 'compatibilidade', extra: { candidatos: ['c01'] } }), /fixados nela/)
})