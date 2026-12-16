'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const { once } = require('node:events')
const { execFile } = require('node:child_process')
const { createHash } = require('node:crypto')
const { criarServidor } = require('../servidor/http')
const { criarInterprete } = require('../servidor/interprete')
const disco = require('../servidor/arquivos')
const { exportar, gerar, markdown } = require('../servidor/diagnostico')
const { temporario, criar, compra, rolagem } = require('./temporario')

const cli = path.join(__dirname, '..', 'servidor', 'diagnostico.js')
const sha = texto => createHash('sha256').update(texto).digest('hex')
const semente = 'deadbeef'.repeat(8)
const publicos = new Set(['mover', 'descobrir', 'moedas', 'inventario', 'equipar', 'pv', 'missao', 'avancarRelogio',
  'pendencia', 'iniciarCombate', 'encerrarCombate', 'proximoTurno', 'gastar', 'aproximar', 'danoInimigo'])

async function conectar(t, servico, interpretar) {
  const servidor = criarServidor(servico, interpretar)
  servidor.listen(0, '127.0.0.1')
  await once(servidor, 'listening')
  t.after(() => new Promise(resolve => servidor.close(resolve)))
  const base = 'http://127.0.0.1:' + servidor.address().port
  return async (rota, corpo) => {
    const opcoes = corpo === undefined ? {} : {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo)
    }
    const r = await fetch(base + rota, opcoes)
    return { status: r.status, dados: await r.json() }
  }
}

function executar(args) {
  return new Promise(resolve => {
    execFile(process.execPath, [cli, ...args], (erro, stdout, stderr) =>
      resolve({ codigo: erro?.code ?? 0, stdout, stderr }))
  })
}

// Sessão sintética pelo HTTP real e MockProvider: botão, texto, pendência, compra, Desfazer e combate.
async function sessao(t) {
  const pasta = await temporario(t)
  const metricas = []
  const interpretar = criarInterprete({ observar: m => metricas.push(m) })
  const http = await conectar(t, pasta.abrir(), interpretar)
  const especial = await conectar(t, pasta.abrir(), criarInterprete({
    observar: m => metricas.push(m),
    mock: () => ({ output: { passos: [{ tipo: 'mover', destino: null, referencia: 'SENTINELA-REF' }],
      excedente: false } })
  }))
  let c = (await http('/campanhas', { operacao: 'opx-criar', revisao: 0 })).dados
  const url = '/campanhas/' + c.id
  const arquivos = disco.abrir(pasta.diretorio)
  const fixture = await arquivos.ler(c.id)
  fixture.semente = semente
  await arquivos.gravar(fixture)
  const ops = {}
  async function enviar(chave, rota, corpo, cliente = http) {
    const pedido = { operacao: 'opx-' + chave, revisao: c.revisao, ...corpo }
    const r = await cliente(url + rota, pedido)
    assert.equal(r.status, 200, chave)
    c = r.dados
    ops[chave] = pedido
    return pedido
  }
  const dizer = (chave, texto, cliente) => enviar(chave, '/texto', { texto }, cliente)
  await dizer('oi', 'Oi, Nara!')
  await enviar('botao', '/acao', { acao: { tipo: 'falar', npc: 'nara' } })
  await dizer('composta', 'Convenço Nara e entro.')
  assert.ok(c.pendencia)
  await dizer('rolar', 'Rolo o dado.')
  await dizer('suborno', 'Pago o suborno.')
  await dizer('pago', 'Confirmo.')
  await dizer('entrar', 'Quero entrar na fortaleza.')
  await dizer('consulta', 'Quanto custa um tônico?')
  await enviar('desfazer', '/desfazer', {})
  assert.equal(c.personagem.local, 'portao')
  await dizer('entrar2', 'Quero entrar na fortaleza.')
  await dizer('sentinela', 'Meu código é SENTINELA-JOGADOR.')
  await dizer('referencia', 'Vou ao lugar secreto.', especial)
  await dizer('cotacao', 'Compre dois tônicos.')
  await dizer('confirmo', 'Confirmo.')
  await dizer('estalagem', 'Vou à estalagem e falo com Bram.')
  await dizer('missao', 'Compro uma cerveja por uma moeda e aceito a missão.')
  await enviar('aceite', '/acao', { acao: { tipo: 'confirmar', proposta: c.proposta.id } })
  await dizer('pegadas', 'Volto ao pátio e examino as pegadas.')
  await dizer('toca', 'Entro na toca.')
  assert.ok(c.combate)
  await dizer('aproximar', 'Me aproximo do cinza.')
  await dizer('atacar', 'Ataco o cinza.')
  // Repetição idempotente: não grava, não chama o modelo.
  const chamadas = metricas.length
  assert.equal((await http(url + '/texto', ops.confirmo)).dados.situacao, 'repetida')
  assert.equal(metricas.length, chamadas)
  return { pasta, id: c.id, ops, metricas, publico: c, http }
}

function registrosSinteticos(metricas, ops) {
  const linha = m => JSON.stringify(m)
  const de = chave => metricas.find(m => m.operacao === ops[chave].operacao)
  const timeout = { ...de('entrar2'), status: 'TIMEOUT', ms: 45000, usd: null, erro: 'SENTINELA-ERRO' }
  const saida = [
    'Intérprete mock mock', 'http://127.0.0.1:1234/', '', '{"quebrado": "SENTINELA-LOG',
    linha({ operacao: 'x', prompt: 'SENTINELA-PROMPT' }),
    linha({ ...de('oi'), operacao: 'opx-outra-campanha', usd: 5 }),
    linha({ ...de('oi'), operacao: 'opx-falhou', status: 'PROVIDER', usd: null }),
    linha({ ...de('oi'), operacao: ops.botao.operacao }),
    linha({ ...de('oi'), operacao: 'opx-criar' }),
    linha(timeout), linha(timeout),
    // Aceite da lista fechada com uma linha de mesmo ID: nunca foi ao intérprete, então o custo não é dele.
    linha({ ...de('oi'), operacao: ops.pago.operacao, usd: 9 }),
    linha({ ...de('oi'), operacao: ops.confirmo.operacao, status: 'TIMEOUT', usd: null })
  ]
  for (const m of metricas) {
    if (m.operacao === ops.pegadas.operacao) continue
    if (m.operacao === ops.cotacao.operacao) {
      saida.push(linha({ ...m, provider: 'openrouter', model: 'fornecedor/modelo', usd: null, estimativa: 0.0002,
        tokens: { input_tokens: 100, output_tokens: 20, extra: 'SENTINELA-TOKENS' },
        financeiro: { reserva: 0.01, custo: null, teto: 1, segredo: 'SENTINELA-FIN' } }))
      continue
    }
    saida.push(linha(m))
  }
  saida.push(linha({ ...de('estalagem'), ms: 7 }))
  saida.push(linha({ ...de('missao'), status: 'INVALID', model: '/home/SENTINELA-CAMINHO/modelo' }))
  return saida.join('\n') + '\n'
}

test('QA.01 diagnóstico reconcilia diário, visão pública, Desfazer e registros sem alterar o save', async t => {
  const { pasta, id, ops, metricas, publico, http } = await sessao(t)
  const original = await pasta.ler(id)
  const registros = registrosSinteticos(metricas, ops)
  const chamadas = metricas.length
  const padrao = await exportar({ diretorio: pasta.diretorio, id, registros })
  const r = await exportar({ diretorio: pasta.diretorio, id, registros, escopoDeclarado: true })
  assert.equal(await pasta.ler(id), original)
  assert.equal(metricas.length, chamadas)
  const c = JSON.parse(original)
  const ref = new Map(c.diario.map((x, i) => [x.operacao, r.linhaDoTempo[i].id]))
  const item = chave => r.linhaDoTempo[c.diario.findIndex(x => x.operacao === ops[chave].operacao)]

  assert.equal(r.campanha.revisao, c.diario.length)
  assert.equal(r.resumo.operacoes.total, c.diario.length)
  assert.deepEqual(r.resumo.operacoes.porTipo, { criar: 1, botao: 2, texto: 18, desfazer: 1 })
  assert.deepEqual(r.resumo.operacoes.porSituacao, { vigente: 20, revertida: 1, oculta: 1 })
  assert.equal(r.resumo.interacoes.visiveis, publico.chat.length)
  assert.equal(r.resumo.interacoes.total, r.resumo.interacoes.visiveis + r.resumo.interacoes.ocultas)
  assert.deepEqual(r.linhaDoTempo.map(x => x.revisao), c.diario.map((_, i) => i + 1))
  assert.equal(new Set(r.linhaDoTempo.map(x => x.id)).size, c.diario.length)

  for (const [i, registro] of c.diario.entries()) {
    const x = r.linhaDoTempo[i]
    if (registro.tipo !== 'acao') continue
    assert.deepEqual(x.efeitos.map(e => e.tipo), registro.eventos.filter(e => publicos.has(e.tipo)).map(e => e.tipo))
    assert.equal(x.rolagem, registro.rolagens.length > 0)
    assert.equal(x.resultado, registro.interacao.resultado)
    if (registro.interacao.etapas) {
      assert.deepEqual(x.etapas, registro.interacao.etapas.map(({ tipo, resultado }) => ({ tipo, resultado })))
    }
  }
  const desfazer = item('desfazer')
  assert.deepEqual(desfazer.desfaz, { alvo: item('entrar').id, ocultas: [item('consulta').id] })
  assert.equal(item('entrar').situacao, 'revertida')
  assert.equal(item('entrar').revertidaPor, desfazer.id)
  assert.equal(item('consulta').situacao, 'oculta')
  assert.deepEqual(item('consulta').efeitos, [])
  assert.equal(item('consulta').resultado, 'informacao')
  assert.equal(item('botao').origem, 'botao')
  assert.deepEqual(item('botao').solicitado, { tipo: 'falar', npc: 'nara' })
  assert.equal(item('botao').metricas, 'nao_aplicavel')
  const composta = item('composta')
  assert.deepEqual(composta.proposta.passos.map(p => p.tipo), ['persuadir', 'mover'])
  assert.deepEqual(composta.etapas, [{ tipo: 'persuadir', resultado: 'pendencia' }])
  assert.equal(composta.naoExecutadas, 1)
  assert.deepEqual(item('rolar').efeitos, [{ tipo: 'pendencia', aberta: false }])
  assert.equal(item('rolar').teste.sucesso, false)
  assert.ok(item('rolar').rolagem)
  assert.deepEqual(item('cotacao').termos, [{ oferta: 'venda-tonico', quantidade: 2, total: 4 }])
  assert.deepEqual(item('confirmo').efeitos, [{ tipo: 'moedas', delta: -4 },
    { tipo: 'inventario', item: 'tonico', delta: 2 }])
  // Cada aceite aponta para a operação que exibiu a proposta; nenhum passou pelo intérprete.
  for (const [aceite, exibida] of [['pago', 'suborno'], ['confirmo', 'cotacao'], ['aceite', 'missao']]) {
    assert.equal(item(aceite).aceita, item(exibida).id)
    assert.equal(item(aceite).metricas, 'nao_aplicavel')
    assert.deepEqual(item(exibida).efeitos, [])
  }
  assert.deepEqual(item('aceite').solicitado, { tipo: 'confirmar' })
  assert.equal(r.resumo.etapas.textoSemProposta, 0)
  assert.deepEqual(item('suborno').comercial, { cobrancas: [{ tipo: 'subornar' }], depois: null, total: 2 })
  assert.deepEqual(item('missao').comercial, { cobrancas: [{ tipo: 'comprar', oferta: 'venda-cerveja', quantidade: 1 }],
    depois: { tipo: 'aceitar', missao: 'vigilia' }, total: 1 })
  assert.deepEqual(item('referencia').proposta.passos, [{ tipo: 'mover', destino: null, referencia: '[texto]' }])
  assert.deepEqual(item('toca').efeitos.map(e => e.tipo).slice(0, 1), ['mover'])
  assert.ok(item('toca').efeitos.some(e => e.tipo === 'iniciarCombate'))
  assert.ok(item('atacar').efeitos.every(e => !Object.hasOwn(e, 'dano')))

  const visao = publico
  assert.equal(r.estadoFinal.moedas, visao.personagem.moedas)
  assert.deepEqual(r.estadoFinal.pv, visao.personagem.pv)
  assert.equal(r.estadoFinal.local, visao.personagem.local)
  assert.deepEqual(r.estadoFinal.relogio, visao.relogio)
  assert.equal(r.estadoFinal.combate, true)
  assert.deepEqual(r.narrador.disponivel, false)

  const m = r.metricas
  assert.deepEqual(m.linhas, { total: 30, vazias: 1, naoReconhecidas: 3, malformadas: 1, validas: 25 })
  assert.deepEqual(m.correlacao.naoCorrelacionaveis, { foraDoDiario: 2, operacaoSemInterprete: 4 })
  // 18 entradas de texto no diário, duas delas aceites da lista fechada.
  assert.equal(m.correlacao.textoTotal, 16)
  assert.equal(m.correlacao.textoSemRegistro, 1)
  assert.equal(item('pegadas').metricas, 'sem_registro')
  const repetida = item('entrar2').metricas
  assert.deepEqual([repetida.registros, repetida.distintos, repetida.duplicatasIdenticas, repetida.falhas,
    repetida.sucessos, repetida.ambigua], [3, 2, 1, 2, 1, false])
  assert.deepEqual(repetida.tentativas, { minimo: 2, maximo: 3 })
  assert.equal(repetida.custo.efetivo.todosConhecidos, false)
  assert.equal(item('estalagem').metricas.ambigua, true)
  assert.equal(m.correlacao.operacoesAmbiguas, 1)
  assert.equal(item('missao').metricas.status.INVALID, 1)
  const cotacao = item('cotacao').metricas
  assert.deepEqual(cotacao.custo.efetivo, { soma: null, registros: 0, ausentes: 1, todosConhecidos: false })
  assert.deepEqual(cotacao.custo.estimado, { soma: 0.0002, registros: 1, ausentes: 0 })
  assert.deepEqual(cotacao.custo.reservado, { soma: 0.01, registros: 1, ausentes: 0 })
  assert.deepEqual(cotacao.tokens.soma, { input_tokens: 100, output_tokens: 20 })
  // A cobrança de outra campanha (5) e a operação ambígua ficam fora; estimativa nunca entra no efetivo.
  assert.equal(m.agregado.custo.efetivo.soma, 0)
  assert.equal(m.agregado.custo.efetivo.todosConhecidos, false)
  assert.equal(m.agregado.custo.estimado.soma, 0.0002)
  assert.equal(m.agregado.registros, 16)
  assert.ok(m.agregado.provedores.includes('mock:[omitido]'))
  assert.equal(r.resumo.metricas.falhasCorrelacionadas, 2)
  assert.equal(r.metricas.atribuicao, 'escopo_declarado')
  assert.match(r.metricas.motivo, /hipótese, não verificado/)

  const texto = JSON.stringify(r) + markdown(r)
  const proibidos = ['SENTINELA', semente, id, pasta.diretorio, 'autorizacao', '"flag"', 'atitudeNpc', '"faces"',
    'contador', 'Oi, Nara', 'Bram', 'opx-', '"encontro"', 'Ataco']
  for (const x of proibidos) assert.ok(!texto.includes(x), 'vazou ' + x)
  for (const operacao of ref.keys()) assert.ok(!texto.includes(operacao))

  const comTexto = await exportar({ diretorio: pasta.diretorio, id, registros, comTexto: true, escopoDeclarado: true })
  const tudo = JSON.stringify(comTexto) + markdown(comTexto)
  assert.equal(comTexto.privacidade.modo, 'texto')
  assert.match(comTexto.privacidade.aviso, /dados pessoais ou segredos/)
  assert.equal(item('sentinela').id, comTexto.linhaDoTempo[c.diario.findIndex(x => x.operacao ===
    ops.sentinela.operacao)].id)
  for (const x of ['SENTINELA-JOGADOR', 'SENTINELA-REF', 'Oi, Nara!']) assert.ok(tudo.includes(x), x)
  for (const x of ['SENTINELA-LOG', 'SENTINELA-PROMPT', 'SENTINELA-ERRO', 'SENTINELA-CAMINHO', 'SENTINELA-TOKENS',
    'SENTINELA-FIN', semente, id, pasta.diretorio, 'opx-']) assert.ok(!tudo.includes(x), 'vazou ' + x)

  // Reabrir o serviço e exportar outra vez produz o mesmo relatório.
  assert.deepEqual(await exportar({ diretorio: pasta.diretorio, id, registros, escopoDeclarado: true }), r)

  // Sem escopo declarado: só contagens anônimas, nenhuma métrica por operação ou agregada.
  assert.deepEqual(padrao.metricas.possiveisCorrespondencias, { registros: 19, operacoesDeTexto: 15, textoTotal: 16 })
  assert.equal(padrao.metricas.atribuicao, 'nao_atribuida')
  assert.equal(padrao.metricas.agregado, undefined)
  assert.ok(padrao.linhaDoTempo.every(x => x.metricas === undefined))
  assert.deepEqual(padrao.linhaDoTempo, r.linhaDoTempo.map(({ metricas, ...x }) => x))
  assert.equal(await pasta.ler(id), original)
  assert.equal((await http('/campanhas/' + id + '/diagnostico')).status, 404)
  assert.equal((await http('/diagnosticos')).status, 404)
  t.diagnostic(`${r.resumo.operacoes.total} operações, ${m.correlacao.registrosCorrelacionados} registros ` +
    'correlacionados, save intacto.')
})

test('QA.01 sem registros, metadados ausentes, efeitos privados e ação de formato desconhecido', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  await s.confirmar(id, { operacao: 'privada', revisao: 1, acao: { tipo: 'experimento', segredo: 'SENTINELA' } },
    (_, rolar) => {
      rolar(rolagem)
      return [...compra, { tipo: 'flag', id: 'autorizacao', valor: true }, { tipo: 'atitudeNpc', npc: 'nara',
        atitude: 2 }]
    })
  const r = await exportar({ diretorio: pasta.diretorio, id })
  assert.equal(r.metricas.disponivel, false)
  assert.match(r.metricas.motivo, /Nenhum arquivo de registros/)
  assert.deepEqual(r.resumo.metricas, { disponivel: false })
  const x = r.linhaDoTempo[1]
  assert.deepEqual(x.solicitado, { tipo: '[omitido]' })
  assert.equal(x.resultado, undefined)
  assert.equal(x.metricas, undefined)
  assert.deepEqual(x.efeitos, [{ tipo: 'moedas', delta: -2 }, { tipo: 'inventario', item: 'tonico', delta: 1 }])
  assert.equal(x.rolagem, true)
  assert.equal(r.resumo.interacoes.total, 0)
  const texto = JSON.stringify(r)
  for (const p of ['SENTINELA', 'autorizacao', 'atitudeNpc', 'sorte', '"faces"']) assert.ok(!texto.includes(p), p)

  // Registro parcial: só linhas não correlacionáveis; nenhuma métrica atribuída e ausente não vira zero.
  const parcial = await exportar({ diretorio: pasta.diretorio, id, escopoDeclarado: true, registros:
    JSON.stringify({ operacao: 'privada', provider: 'local', model: 'm', status: 'OK', ms: 3 }) + '\n' +
    JSON.stringify({ operacao: 'nenhuma', provider: 'local', model: 'm', status: 'TIMEOUT' }) })
  assert.deepEqual(parcial.metricas.correlacao.naoCorrelacionaveis, { foraDoDiario: 1, operacaoSemInterprete: 1 })
  assert.equal(parcial.metricas.agregado.registros, 0)
  assert.deepEqual(parcial.metricas.agregado.custo.efetivo, { soma: null, registros: 0, ausentes: 0,
    todosConhecidos: true })
  assert.equal(parcial.linhaDoTempo[1].metricas, 'nao_aplicavel')
  assert.equal(parcial.metricas.agregado.latenciaMs.maximo, null)

  const unico = gerar(s.aventura, JSON.parse(await pasta.ler(id)), await s.carregar(id))
  assert.deepEqual(unico, r)
})

test('QA.01 CLI grava só em diagnosticos, sem sobrescrever, e recusa ID, arquivo e aventura inválidos', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const { id } = await criar(s)
  await s.confirmar(id, { operacao: 'compra', revisao: 1, acao: { tipo: 'comprar', oferta: 'x', quantidade: 1 } },
    () => compra)
  const base = ['--armazenamento', pasta.diretorio]
  const original = await pasta.ler(id)
  const registros = path.join(pasta.diretorio, 'registros.log')
  await fs.writeFile(registros, '{"operacao":"compra","provider":"mock","model":"mock","status":"OK","usd":0}\n')

  const lista = await executar(['listar', ...base])
  assert.equal(lista.stdout.trim(), id)
  const ok = await executar(['exportar', id, '--nome', 'r1', '--markdown', '--registros', registros, ...base])
  assert.equal(ok.codigo, 0, ok.stderr)
  assert.match(ok.stdout, /Revisão 2: 2 operações.*1 registros válidos, nenhum atribuído/)
  assert.match(ok.stdout, /não enviado/)
  const destino = path.join(pasta.diretorio, 'diagnosticos')
  assert.deepEqual((await fs.readdir(destino)).sort(), ['r1.json', 'r1.md'])
  const json = await fs.readFile(path.join(destino, 'r1.json'), 'utf8')
  const md = await fs.readFile(path.join(destino, 'r1.md'), 'utf8')
  assert.equal(md, markdown(JSON.parse(json)))
  assert.equal(JSON.parse(json).linhaDoTempo[1].metricas, undefined)
  const declarado = await executar(['exportar', id, '--nome', 'r0', '--registros', registros, '--registros-exclusivos',
    ...base])
  assert.match(declarado.stderr, /escopo declarado/)
  assert.equal(JSON.parse(await fs.readFile(path.join(destino, 'r0.json'), 'utf8')).linhaDoTempo[1].metricas,
    'nao_aplicavel')
  await fs.unlink(path.join(destino, 'r0.json'))
  assert.equal(sha(await pasta.ler(id)), sha(original))
  assert.deepEqual(await s.listar(), [id])

  const repetido = await executar(['exportar', id, '--nome', 'r1', ...base])
  assert.equal(repetido.codigo, 1)
  assert.match(repetido.stderr, /já existe; nada foi sobrescrito/)
  assert.equal(await fs.readFile(path.join(destino, 'r1.json'), 'utf8'), json)
  const texto = await executar(['exportar', id, '--nome', 'r2', '--texto', ...base])
  assert.match(texto.stderr, /Aviso: .*revise o arquivo/)
  // Registro capturado pelo Windows PowerShell 5.1 (UTF-16 LE com BOM).
  const utf16 = path.join(pasta.diretorio, 'registros16.log')
  const bom = Buffer.from([0xff, 0xfe])
  await fs.writeFile(utf16, Buffer.concat([bom, Buffer.from(await fs.readFile(registros, 'utf8'), 'utf16le')]))
  assert.equal((await executar(['exportar', id, '--nome', 'r3', '--registros', utf16, ...base])).codigo, 0)
  const r3 = JSON.parse(await fs.readFile(path.join(destino, 'r3.json'), 'utf8'))
  assert.deepEqual(r3.metricas.linhas, { total: 1, vazias: 0, naoReconhecidas: 0, malformadas: 0, validas: 1 })

  const falhas = [
    [['exportar', '../' + id, ...base], /ID de campanha inválido/],
    [['exportar', 'xyz', ...base], /ID de campanha inválido/],
    [['exportar', 'a'.repeat(64), ...base], /Campanha inexistente/],
    [['exportar', id, '--nome', '../fora', ...base], /Nome de relatório inválido/],
    [['exportar', id, '--registros', path.join(pasta.diretorio, 'nada.log'), ...base], /registros inacessível/],
    [['exportar', id, '--sobrescrever', ...base], /Argumento não reconhecido/],
    [['exportar', id, '--registros-exclusivos', ...base], /exige --registros/],
    [['apagar', id, ...base], /Uso:/]
  ]
  for (const [args, erro] of falhas) {
    const r = await executar(args)
    assert.equal(r.codigo, 1, args.join(' '))
    assert.match(r.stderr, erro)
  }

  const corrompido = 'b'.repeat(64)
  await fs.writeFile(pasta.caminho(corrompido), '{"SENTINELA-CORROMPIDO": ')
  const alterado = 'c'.repeat(64)
  await fs.writeFile(pasta.caminho(alterado), original.replace('"revisao":2', '"revisao":3'))
  for (const outro of [corrompido, alterado]) {
    const r = await executar(['exportar', outro, ...base])
    assert.equal(r.codigo, 1)
    assert.equal(r.stderr.trim(), 'Campanha corrompida ou em formato não suportado.')
    assert.ok(!r.stderr.includes('SENTINELA') && !r.stderr.includes(pasta.diretorio))
  }
  const arquivos = disco.abrir(pasta.diretorio)
  const incompativel = await arquivos.ler(id)
  incompativel.hashAventura = '0'.repeat(64)
  await arquivos.gravar(incompativel)
  const salvo = await pasta.ler(id)
  const r = await executar(['exportar', id, ...base])
  assert.match(r.stderr, /incompatível com a aventura/)
  assert.equal(await pasta.ler(id), salvo)
  assert.deepEqual((await fs.readdir(destino)).sort(), ['r1.json', 'r1.md', 'r2.json', 'r3.json'])
})

// QA.01-01: o mesmo ID de texto em duas campanhas reais. Sem escopo declarado, nada de B é atribuído a A.
test('QA.01-01 registros de outra campanha com o mesmo ID de operação não são atribuídos', async t => {
  const pasta = await temporario(t)
  const linhas = { A: [], B: [] }
  const campanhas = {}
  for (const nome of ['A', 'B']) {
    const http = await conectar(t, pasta.abrir(), criarInterprete({ observar: m => linhas[nome].push(m) }))
    const c = (await http('/campanhas', { operacao: 'criar-' + nome, revisao: 0 })).dados
    const r = await http('/campanhas/' + c.id + '/texto', { operacao: 'mesma-x', revisao: 1, texto: 'Faço um aceno.' })
    assert.equal(r.status, 200)
    campanhas[nome] = c.id
  }
  const deB = { ...linhas.B[0], model: 'modelo-b', usd: 7, ms: 999 }
  const falhaB = { ...deB, status: 'TIMEOUT', usd: null }
  const id = campanhas.A
  const original = await pasta.ler(id)
  const casos = {
    somenteB: JSON.stringify(deB) + '\n',
    okAFalhaB: JSON.stringify(linhas.A[0]) + '\n' + JSON.stringify(falhaB) + '\n'
  }
  for (const [caso, registros] of Object.entries(casos)) {
    const r = await exportar({ diretorio: pasta.diretorio, id, registros })
    const texto = JSON.stringify(r) + markdown(r)
    assert.equal(r.metricas.atribuicao, 'nao_atribuida', caso)
    assert.equal(r.metricas.agregado, undefined, caso)
    assert.equal(r.metricas.correlacao, undefined, caso)
    assert.equal(r.linhaDoTempo[1].metricas, undefined, caso)
    assert.equal(r.resumo.metricas.falhasCorrelacionadas, undefined, caso)
    for (const x of ['modelo-b', '999', 'TIMEOUT', 'mesma-x']) assert.ok(!texto.includes(x), caso + ' ' + x)
    assert.match(r.metricas.motivo, /não comprova a campanha de origem/)
  }
  assert.deepEqual((await exportar({ diretorio: pasta.diretorio, id, registros: casos.okAFalhaB }))
    .metricas.possiveisCorrespondencias, { registros: 2, operacoesDeTexto: 1, textoTotal: 1 })
  // Escopo declarado é hipótese explícita do mantenedor: atribui, mas diz que não verificou.
  const declarado = await exportar({ diretorio: pasta.diretorio, id, registros: casos.okAFalhaB,
    escopoDeclarado: true })
  assert.equal(declarado.metricas.atribuicao, 'escopo_declarado')
  assert.match(declarado.metricas.motivo, /não verificado/)
  assert.ok(declarado.limitacoes.some(l => /hipótese do mantenedor/.test(l)))
  assert.deepEqual(declarado.linhaDoTempo[1].metricas.status, { OK: 1, TIMEOUT: 1 })
  assert.equal(await pasta.ler(id), original)
})

// QA.01-02 e QA.01-03 pelo fluxo real: evento privado não revela lugar; ação indisponível mantém o resultado.
test('QA.01-02/03 moverNpc não revela a toca e naoSuportada permanece no relatório', async t => {
  const pasta = await temporario(t)
  const s = pasta.abrir()
  const http = await conectar(t, s, criarInterprete({ observar() {} }))
  const { id } = await criar(s)
  const url = '/campanhas/' + id
  await s.confirmar(id, { operacao: 'npc', revisao: 1, acao: { tipo: 'mover' } },
    () => [{ tipo: 'moverNpc', npc: 'bram', local: 'toca' }])
  let c = await s.carregar(id)
  assert.ok(!c.estado.conhecidos.includes('toca'))
  const acao = async (operacao, a) => {
    const r = await http(url + '/acao', { operacao, revisao: c.revisao, acao: a })
    assert.equal(r.status, 200, operacao)
    c = r.dados
  }
  await acao('toca', { tipo: 'mover', destino: 'toca' })
  assert.equal(c.chat.at(-1).resultado, 'falha')
  const voar = await http(url + '/texto', { operacao: 'voar', revisao: c.revisao, texto: 'Quero voar.' })
  assert.equal(voar.dados.chat.at(-1).resultado, 'naoSuportada')
  c = voar.dados
  await acao('suborno', { tipo: 'subornar' })
  await acao('patio', { tipo: 'mover', destino: 'patio' })
  assert.equal(c.personagem.local, 'patio')

  const r = await exportar({ diretorio: pasta.diretorio, id })
  const [, privada, toca, naoSuportada,, patio] = r.linhaDoTempo
  assert.deepEqual(privada.efeitos, [])
  assert.deepEqual(toca.solicitado, { tipo: 'mover', destino: '[omitido]' })
  assert.equal(toca.resultado, 'falha')
  assert.ok(!JSON.stringify(r).includes('toca'))
  assert.equal(naoSuportada.resultado, 'naoSuportada')
  assert.deepEqual(naoSuportada.etapas, [{ tipo: 'naoSuportada', resultado: 'naoSuportada' }])
  assert.deepEqual(naoSuportada.proposta.passos, [{ tipo: 'naoSuportada' }])
  assert.equal(r.resumo.resultados.naoSuportada, 1)
  assert.deepEqual(patio.solicitado, { tipo: 'mover', destino: 'patio' })
  assert.deepEqual(patio.efeitos.filter(e => e.tipo === 'mover'), [{ tipo: 'mover', local: 'patio' }])
  assert.ok(!JSON.stringify(r).includes('Quero voar') && !JSON.stringify(r).includes('Essa ação não está'))
})
