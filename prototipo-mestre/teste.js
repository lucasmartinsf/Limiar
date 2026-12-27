'use strict'
// node --test prototipo-mestre/teste.js — sem rede e sem gasto. Usa só dados sintéticos.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { iniciar, passo, conferir, cena } = require('./mesa')
const { validar } = require('./regras')
const { turno, separar, executarLista, limites, mensagens } = require('./mestre')
const { criarIA, cotar } = require('./ia')
const { criarPartida, salvar, carregar, jogarFala, desfazer, vista } = require('./partida')
const { principal, servir, teto, tetoDaVez } = require('./jogar')

const historia = {
  formato: 'mesa-1', titulo: 'Exemplo', inicio: { local: 'cais' },
  lugares: [{ id: 'cais', nome: 'Cais', descricao: 'Tábuas.', saidas: ['galpao'] }, { id: 'galpao', nome: 'Galpão', descricao: 'Caixas.', saidas: ['cais'] }],
  pessoas: [
    { id: 'otto', nome: 'Otto Ramalho', visto: 'o vigia de barba', papel: 'vigia', local: 'cais', quer: 'testar', sabe: ['a chave existe'], naoSabe: ['onde está'], luta: { pv: 8, ca: 10, ataque: 2, dano: 5 } },
    { id: 'nina', nome: 'Nina', local: 'cais' }
  ],
  itens: [{ id: 'lanca', nome: 'Lança', pessoa: 'otto', dano: 5 }],
  fatos: [{ id: 'fundo', texto: 'Uma caixa azul do galpão tem fundo falso com moedas.' }], derrota: { local: 'cais' }
}
const nova = () => iniciar(historia, 'a'.repeat(64))
const motor = (...comandos) => ({ role: 'assistant', content: null, reasoning_details: [{ type: 'x' }], tool_calls: [{ id: 'c1', type: 'function', function: { name: 'motor', arguments: JSON.stringify({ comandos }) } }] })
const vazio = { onde: '', presentes: [], reconheceu: [], descobertas: [], combinados: [], diario: '' }
const fala = (narracao, extra = {}) => ({ role: 'assistant', content: null, tool_calls: [{ id: 'n1', type: 'function', function: { name: 'narrar', arguments: JSON.stringify({ narracao, ...vazio, ...extra }) } }] })
const roteiro = (...respostas) => { const vistas = []; return { vistas, pedir: async p => { vistas.push(structuredClone({ ...p, limite: null })); return respostas.shift() } } }
const base = p => ({ aventura: 'Aventura.', anteriores: [], fala: 'Oi', ...p })

test('a história sintética é válida', () => assert.deepEqual(validar(historia), []))

test('separa textos entre aspas retas e curvas', () => {
  assert.deepEqual(separar('improvisar "empurra a caixa" --efeito abalar'), ['improvisar', 'empurra a caixa', '--efeito', 'abalar'])
  assert.deepEqual(separar('soube otto “viu tudo”'), ['soube', 'otto', 'viu tudo'])
})

test('o mestre chama o motor, recebe o resultado e só então narra; os números vêm do motor', async () => {
  const partida = nova()
  const r = roteiro(motor('moedas +2 "aposta"', 'mover galpao'), fala('Ele paga. Você ganhou uma fortuna.'))
  const t = await turno(base({ partida, fala: 'Vou ao galpão', pedir: r.pedir }))
  assert.equal(partida.estado.p.moedas, 10)
  assert.deepEqual(t.numeros, ['moedas 8 → 10 · dia 1, 08:10'])
  const segunda = r.vistas[1].mensagens
  assert.deepEqual(segunda.at(-2).reasoning_details, [{ type: 'x' }])
  assert.match(segunda.at(-1).content, /Saldo: 10/)
  assert.equal(conferir(partida), null)
})

test('narrar sem o motor não muda nada', async () => {
  const partida = nova()
  const antes = JSON.stringify(partida)
  const t = await turno(base({ partida, pedir: roteiro(fala('Você perde a vida e ganha um castelo.')).pedir }))
  assert.equal(JSON.stringify(partida), antes)
  assert.deepEqual(t.numeros, [])
})

test('recusa para a lista, não muda o estado e volta ao mestre', async () => {
  const partida = nova()
  const r = roteiro(motor('comprar espada 1', 'moedas +5 "depois"'), fala('Nada feito.'))
  const t = await turno(base({ partida, pedir: r.pedir }))
  assert.equal(partida.estado.p.moedas, 8)
  assert.equal(t.chamadas.length, 1)
  assert.match(r.vistas[1].mensagens.at(-1).content, /RECUSADO/)
})

test('comandos de controle, pedidos malformados e opções desconhecidas são recusados', async () => {
  for (const c of ['desfazer', 'nova x', 'nome "Ana"', 'registro /tmp/x', 'teste "x" --inexistente 3', '']) {
    const partida = nova()
    const antes = JSON.stringify(partida.estado)
    assert.equal(executarLista(partida, [c])[0].ok, false, c)
    assert.equal(JSON.stringify(partida.estado), antes)
  }
  const ruim = { role: 'assistant', content: '', tool_calls: [{ id: 'x', type: 'function', function: { name: 'motor', arguments: '{quebrado' } }] }
  const t = await turno(base({ partida: nova(), pedir: roteiro(ruim, fala('Segue.')).pedir }))
  assert.equal(t.texto, 'Segue.')
})

test('a última rodada proíbe ferramentas, e mestre que nunca narra é erro do modelo', async () => {
  const r = roteiro(...Array.from({ length: limites.rodadas + limites.extras }, () => motor('ver')))
  await assert.rejects(turno(base({ partida: nova(), pedir: r.pedir })), /SEM_NARRACAO/)
  assert.deepEqual(r.vistas.map(v => v.final), [false, false, false, false, false, false, true, true, true])
})

test('luta: ferimento, vida e falha aparecem nos números', async () => {
  const partida = nova()
  const t = await turno(base({ partida, pedir: roteiro(motor('combate otto --perto', 'atacar otto'), fala('A luta começa.')).pedir }))
  assert.ok(t.numeros.some(l => /d20 \d+/.test(l)))
})

const preco = { tag: 'openai/flex', entrada: 0.0625e-6, saida: 0.25e-6, prompt: 0.05e-6, completion: 0.25e-6 }
const resposta = (status, corpo) => ({ ok: status < 400, status, json: async () => corpo })
const certa = { model: 'openai/gpt-6-luna', choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'oi' } }], usage: { cost: 0.0002, prompt_tokens: 10, completion_tokens: 5 } }
const pedido = { mensagens: [{ role: 'user', content: 'x' }], ferramentas: [], final: false }

test('IA: recibo troca a reserva pelo custo, a rota é única e a chave não fica guardada', async () => {
  const caixa = { teto: 0.1, itens: [] }
  let enviado
  const ia = criarIA({ chave: 'sk-or-segredo', preco, caixa, buscar: async (_, o) => { enviado = JSON.parse(o.body); return resposta(200, certa) } })
  assert.equal((await ia.pedir(pedido)).content, 'oi')
  assert.equal(ia.gasto(), 0.0002)
  assert.equal(enviado.tool_choice, 'required')
  assert.deepEqual(enviado.provider.only, ['openai/flex'])
  assert.equal(enviado.provider.allow_fallbacks, false)
  assert.ok(!JSON.stringify(caixa).includes('segredo'))
})

test('IA: falha sem recibo conta a reserva inteira, repete no máximo três vezes e respeita o teto', async () => {
  const caixa = { teto: 0.1, itens: [] }
  let n = 0
  const ia = criarIA({ chave: 'k', preco, caixa, pausa: 1, buscar: async () => { n++; return resposta(503, { error: { code: 503 } }) } })
  await assert.rejects(ia.pedir(pedido), /HTTP_503/)
  assert.equal(n, 3)
  assert.ok(ia.gasto() >= 3 * 6000 * preco.saida)
  caixa.teto = ia.gasto() + 0.0001
  await assert.rejects(ia.pedir(pedido), /TETO/)
  assert.equal(n, 3)
})

test('IA: chave recusada não repete nem conta gasto', async () => {
  let n = 0
  const ia = criarIA({ chave: 'k', preco, caixa: { teto: 0.1, itens: [] }, pausa: 1, buscar: async () => { n++; return resposta(401, { error: { code: 401 } }) } })
  await assert.rejects(ia.pedir(pedido), /HTTP_401/)
  assert.equal(n, 1)
  assert.equal(ia.gasto(), 0)
})

test('cotação: exige ferramentas, segue a ordem das rotas e para se o preço subir', async () => {
  const duas = { rotas: ['openai/flex', 'openai'] }
  const e = (tag, prompt, extra = {}) => ({ tag, status: 0, supported_parameters: ['tools', 'reasoning', 'max_tokens'], pricing: { prompt, completion: '0.00000025', input_cache_write: prompt }, ...extra })
  const de = lista => async () => resposta(200, { data: { endpoints: lista } })
  assert.equal((await cotar(de([e('openai', '0.0000001'), e('openai/flex', '0.00000005')]), duas)).tag, 'openai/flex')
  assert.equal((await cotar(de([e('openai/flex', '0.00000005', { supported_parameters: ['max_tokens'] }), e('openai', '0.0000001')]), duas)).tag, 'openai')
  await assert.rejects(cotar(de([e('openai', '0.00001')])), /preço subiu/)
  // No jogo não há volta escondida para a rota lenta.
  await assert.rejects(cotar(de([e('openai/flex', '0.00000005')])), /não está disponível/)
  await assert.rejects(cotar(de([e('azure', '0.0000001')])), /não está disponível/)
})

const lutar = (partida, ...linhas) => executarLista(partida, linhas).flatMap(r => { assert.ok(r.ok, r.linhas.join()); return r.linhas })
// Procura uma semente em que o desarme dá certo, para o teste não depender de sorte.
function desarmar(comando = 'improvisar "bate na mão" --efeito desarmar --alvo otto') {
  for (let i = 0; i < 40; i++) {
    const partida = iniciar(historia, String(i).padStart(64, '0'))
    lutar(partida, 'combate otto --perto')
    if (lutar(partida, comando).some(l => l.includes('SUCESSO'))) return partida
  }
  throw new Error('Nenhuma semente serviu.')
}

test('desarmar com sucesso tira a arma do estado, e o golpe seguinte é de mão vazia', () => {
  const partida = desarmar()
  const s = partida.estado
  assert.equal(s.onde.lanca, 'cais')
  assert.match(cena(partida).join('\n'), /dano 1/)
  assert.match(cena(partida).join('\n'), /Itens aqui: Lança \(lanca\)/)
  assert.equal(executarLista(partida, ['improvisar "de novo" --efeito desarmar --alvo otto'])[0].ok, false)
  lutar(partida, 'pegar lanca "do chão"')
  assert.equal(partida.estado.p.bolsa.lanca, 1)
  assert.equal(conferir(partida), null)
})

test('desarmar fora de luta tira a arma sem começar briga', () => {
  let certo = false
  for (let i = 0; i < 40 && !certo; i++) {
    const partida = iniciar(historia, String(i).padStart(64, '0'))
    const linhas = lutar(partida, 'improvisar "puxa a lança" --efeito desarmar --alvo otto')
    assert.equal(partida.estado.combate, null)
    certo = linhas.some(l => l.includes('SUCESSO'))
    assert.equal(partida.estado.onde.lanca, certo ? 'cais' : 'otto')
  }
  assert.ok(certo)
  assert.equal(executarLista(nova(), ['improvisar "puxa" --efeito desarmar --alvo nina'])[0].ok, false)
})

test('desarmar quem não tem arma é recusado e não gasta o turno', () => {
  const partida = nova()
  lutar(partida, 'combate nina --perto')
  const rodada = partida.estado.combate.rodada
  const r = executarLista(partida, ['improvisar "bate na mão" --efeito desarmar --alvo nina'])
  assert.equal(r[0].ok, false)
  assert.equal(partida.estado.combate.rodada, rodada)
})

test('força não faz ninguém gostar mais da protagonista', () => {
  const partida = nova()
  assert.equal(executarLista(partida, ['improvisar "empurra" --efeito atitude --alvo otto --com forca'])[0].ok, false)
  assert.equal(partida.estado.pessoas[0].atitude, 0)
  assert.equal(executarLista(partida, ['improvisar "elogia" --efeito atitude --alvo otto --com persuasao'])[0].ok, true)
})

test('o declarado em narrar entra no motor: fato para quem estava ali, nome, combinado e diário', async () => {
  const partida = nova()
  const extra = { presentes: ['Nina', 'ninguem'], descobertas: ['fundo'], reconheceu: ['otto'], combinados: ['Encontro no galpão'], diario: 'Lia ouviu falar da caixa.' }
  await turno(base({ partida, pedir: roteiro(fala('“Sou Otto. A caixa azul do galpão tem fundo falso.”', extra)).pedir }))
  const s = partida.estado
  assert.deepEqual(s.revelados, ['fundo'])
  assert.deepEqual(s.sabem, { nina: [historia.fatos[0].texto] })
  assert.equal(s.pessoas[0].visto, undefined)
  assert.deepEqual([s.lembrar, s.diario], [['Encontro no galpão'], ['Lia ouviu falar da caixa. [ali: nina]']])
  assert.match(mensagens(base({ partida })).at(-1).content, /O QUE JÁ ACONTECEU\]\n- Lia ouviu falar da caixa/)
  assert.equal(conferir(partida), null)
  // Fato dentro de um objeto, como o modelo já mandou, vale igual.
  const outra = nova()
  await turno(base({ partida: outra, pedir: roteiro(fala('A caixa azul do galpão tem fundo falso.', { descobertas: [{ fato: 'fundo' }] })).pedir }))
  assert.deepEqual(outra.estado.revelados, ['fundo'])
})

test('segredo contado só a alguns fica só com eles, na lista do que sabem e no diário', async () => {
  const saberes = async (descobertas, presentes = ['nina', 'otto']) => {
    const partida = nova()
    // Otto vem para o cais: os dois estão na cena, e Rute continua longe.
    for (const id of presentes) partida.estado.pessoas.find(x => x.id === id).local = partida.estado.local
    await turno(base({ partida, pedir: roteiro(fala('A caixa azul do galpão tem fundo falso.', { presentes, descobertas, diario: 'Lia ouviu da caixa.' })).pedir }))
    const s = partida.estado
    return [s.revelados.join(), Object.keys(s.sabem).sort().join(), s.diario[0].match(/\[ali: (.*)\]/)?.[1] ?? '']
  }
  for (const todos of ['fundo', 'fundo: todos', 'fundo.']) assert.deepEqual(await saberes([todos]), ['fundo', 'nina,otto', 'otto, nina'], todos)
  for (const so of ['fundo: nina', 'fundo:nina', 'fundo (Nina)', 'fundo: nina, alguém', { fato: 'fundo', ouviram: ['nina'] }, { fato: 'fundo', pessoa: 'nina' }]) {
    assert.deepEqual(await saberes([so]), ['fundo', 'nina', 'nina'], JSON.stringify(so))
  }
  assert.deepEqual(await saberes(['fundo: nina', 'fundo: otto']), ['fundo', 'nina,otto', 'otto, nina'])
  assert.deepEqual(await saberes(['fundo', 'fundo: nina']), ['fundo', 'nina', 'nina'])
  assert.deepEqual(await saberes(['fundo: nina', 'fundo']), ['fundo', 'nina', 'nina'])
  // Quem escutou de longe fica sabendo do segredo, mas não estava na cena.
  assert.deepEqual(await saberes(['fundo: nina, otto'], ['nina']), ['fundo', 'nina,otto', 'nina'])
  // Na dúvida, ninguém: melhor esquecer do que saber o que não ouviu.
  for (const torto of ['fundo:', 'fundo: menos otto', 'fundo: só alguns', 'fundo, nina?', { fato: 'fundo', ouviram: null }, { fato: 'fundo', ouviram: [] }]) {
    assert.deepEqual(await saberes([torto]), ['fundo', '', ''], JSON.stringify(torto))
  }
})

test('fato contado e não declarado, nome cedo demais, algarismo e item perdido no texto voltam uma vez ao mestre', async () => {
  const casos = [['Ele conta que a caixa azul tem fundo falso.', {}, /o fato fundo/], ['Otto coça a barba.', {}, /o vigia de barba/],
    ['Você sofre 3 de dano.', {}, /algarismos/], ['O golpe pega em cheio. Seu escudo cai no chão.', {}, /entregar escudo/]]
  for (const [ruim, extra, aviso] of casos) {
    const r = roteiro(fala(ruim, extra), fala('O vento sopra.'))
    const t = await turno(base({ partida: nova(), pedir: r.pedir }))
    assert.equal(t.texto, 'O vento sopra.')
    assert.match(r.vistas[1].mensagens.at(-1).content, aviso)
  }
  const largou = roteiro(motor('entregar escudo'), fala('Seu escudo cai no chão.'))
  await turno(base({ partida: nova(), pedir: largou.pedir }))
  assert.equal(largou.vistas.length, 2)
  const dito = nova()
  const alto = roteiro(fala('Nina se vira. “Otto, cuidado!”'))
  await turno(base({ partida: dito, pedir: alto.pedir }))
  // Nome só dito em voz alta passa, e não diz ao motor nem ao jogador de quem é.
  assert.deepEqual([alto.vistas.length, dito.estado.pessoas[0].visto], [1, 'o vigia de barba'])
  const teimoso = await turno(base({ partida: nova(), pedir: roteiro(fala('Otto ri.'), fala('Otto ri.')).pedir }))
  assert.equal(teimoso.texto, 'Otto ri.')
  assert.match(teimoso.avisos.at(-1), /^Ficou: /)
  const direto = roteiro(fala('Nina ri.'))
  await turno(base({ partida: nova(), pedir: direto.pedir }))
  assert.equal(direto.vistas.length, 1)
})

test('narrar junto com o motor não vale: o mestre precisa ler o resultado antes', async () => {
  const junto = motor('mover galpao')
  junto.tool_calls.push(fala('Você chega.').tool_calls[0])
  const t = await turno(base({ partida: nova(), pedir: roteiro(junto, fala('Agora sim.')).pedir }))
  assert.equal(t.texto, 'Agora sim.')
})

test('texto solto é aceito só depois de pedir a ferramenta uma vez', async () => {
  const solto = { role: 'assistant', content: 'O mar está calmo.' }
  const r = roteiro(solto, solto)
  assert.equal((await turno(base({ partida: nova(), pedir: r.pedir }))).texto, 'O mar está calmo.')
  assert.equal(r.vistas.length, 2)
})

test('o jogador não vê o nome de quem não foi apresentado, nem nas linhas do motor', async () => {
  const partida = nova()
  const t = await turno(base({ partida, pedir: roteiro(motor('combate otto --perto', 'atacar otto'), fala('A luta começa.')).pedir }))
  assert.ok(t.numeros.length && !t.numeros.join().includes('Otto'))
  assert.match(t.numeros.join(), /o vigia de barba/i)
})

test('o histórico anda em blocos e não passa do limite', () => {
  const anteriores = Array.from({ length: 50 }, (_, i) => ({ j: 'j' + i, m: 'm' + i }))
  const quantos = n => (mensagens(base({ partida: nova(), anteriores: anteriores.slice(0, n) })).length - 2) / 2
  assert.equal(quantos(5), 5)
  for (let n = limites.falasMinimas; n <= 50; n++) assert.ok(quantos(n) >= limites.falasMinimas && quantos(n) < limites.falasMinimas + limites.bloco)
})

const aventura = { versao: 'v1', titulo: 'Exemplo', historia, mestre: 'Texto.', abertura: 'Você chega ao cais.' }
const semente = 'b'.repeat(64)

test('falha no meio da fala não muda a partida, e o gasto continua contado', async () => {
  const p = criarPartida(aventura, semente)
  const antes = JSON.stringify([p.motor, p.turnos])
  let n = 0
  const pedir = async () => { p.caixa.itens.push({ custo: 0.001 }); if (n++) throw new Error('TEMPO'); return motor('moedas +5 "sorte"') }
  await assert.rejects(jogarFala({ p, aventura, fala: 'Aposto', pedir }), /TEMPO/)
  assert.equal(JSON.stringify([p.motor, p.turnos]), antes)
  assert.equal(p.caixa.itens.length, 2)
})

test('salvar, retomar e desfazer a fala inteira, com o mesmo dado depois', async () => {
  const arquivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jogo-')), 'partida.mesa')
  const p = criarPartida(aventura, semente)
  const jogar = (q, ...r) => jogarFala({ p: q, aventura, fala: 'Tento', pedir: roteiro(...r).pedir })
  await jogar(p, motor('moedas +2 "aposta"'), fala('Boa.', { diario: 'Apostou.' }))
  const depoisDaPrimeira = JSON.stringify(p.motor.estado)
  await jogar(p, motor('teste "salta" --com atletismo'), fala('Pulo.', { diario: 'Saltou.' }))
  const dado = p.turnos[1].numeros
  salvar(arquivo, p)
  salvar(arquivo, p)
  assert.ok(!fs.readFileSync(arquivo, 'utf8').includes('Apostou'))
  const q = carregar(arquivo, aventura)
  assert.deepEqual(q, JSON.parse(JSON.stringify(p)))
  assert.equal(desfazer(q), true)
  assert.equal(JSON.stringify(q.motor.estado), depoisDaPrimeira)
  await jogar(q, motor('teste "salta" --com atletismo'), fala('Pulo.'))
  assert.deepEqual(q.turnos[1].numeros, dado)
  assert.equal(conferir(q.motor), null)
  desfazer(q)
  desfazer(q)
  assert.equal(desfazer(q), false)
  assert.equal(vista(q).ficha.moedas, 8)
  assert.throws(() => carregar(arquivo, { ...aventura, historia: { ...historia, titulo: 'Outra' } }), /outra aventura/)
  fs.writeFileSync(arquivo, 'lixo')
  assert.throws(() => carregar(arquivo, aventura), /não abriu/)
})

test('página: não vaza segredo, clique repetido não joga duas vezes e erro não perde a partida', async () => {
  const p = criarPartida(aventura, semente)
  let falhar = false
  let chamadas = 0
  const pedir = async () => { chamadas++; await new Promise(r => setTimeout(r, 30)); if (falhar) throw new Error('REDE'); return fala('O mar bate.', { diario: 'segredo do diário' }) }
  const s = await servir({ p, aventura, pedir, guardar() {}, pagina: fs.readFileSync(path.join(__dirname, 'jogo.html'), 'utf8') })
  try {
    const enviar = (rota, corpo) => fetch(s.url + rota, { method: 'POST', body: JSON.stringify(corpo) })
    const [a, b] = await Promise.all([enviar('/fala', { n: 0, fala: 'Olho' }), enviar('/fala', { n: 0, fala: 'Olho' })])
    assert.deepEqual([a.status, b.status].sort(), [200, 409])
    assert.equal((await enviar('/fala', { n: 0, fala: 'Olho' })).status, 409)
    assert.equal(chamadas, 1)
    const texto = await (await fetch(s.url + '/estado')).text()
    for (const x of ['Otto', 'fundo falso', 'segredo do diário', 'onde está']) assert.ok(!texto.includes(x), x)
    falhar = true
    const erro = await enviar('/fala', { n: 1, fala: 'Grito' })
    assert.equal(erro.status, 502)
    assert.match((await erro.json()).erro, /Nada mudou/)
    assert.equal(p.turnos.length, 1)
    assert.equal((await enviar('/fala', { n: 1, fala: '  ' })).status, 400)
    assert.equal((await enviar('/desfazer', { n: 1 })).status, 200)
    assert.equal((await enviar('/desfazer', { n: 1 })).status, 409)
    assert.equal(p.turnos.length, 0)
    assert.equal((await fetch(new URL('/', s.url))).status, 404)
  } finally { s.servidor.close(); s.servidor.closeAllConnections() }
})

test('prova técnica repete a cena pedida e para quando a chave é recusada', async () => {
  const { provar } = require('./prova')
  const cena = { id: 'um', vezes: 2, anteriores: [], fala: 'Oi', partida: nova() }
  const boas = await provar({ dados: { mestre: '', cenas: [cena] }, pedir: async () => fala('O mar bate.'), dizer() {} })
  assert.deepEqual(boas.map(r => [r.vez, r.texto]), [[1, 'O mar bate.'], [2, 'O mar bate.']])
  const ruins = await provar({ dados: { mestre: '', cenas: [cena] }, pedir: async () => { throw new Error('HTTP_401') }, dizer() {} })
  assert.equal(ruins.length, 1)
})

test('dormir avisa que é hora de parar, e só na fala em que acontece', async () => {
  const p = criarPartida(aventura, semente)
  const jogar = (...r) => jogarFala({ p, aventura, fala: 'Vou dormir', pedir: roteiro(...r).pedir })
  await jogar(motor('descansar "no galpão"'), fala('Você dorme.'))
  assert.equal(vista(p).dormiu, true)
  assert.match(vista(p).ficha.hora, /16:00/)
  await jogarFala({ p, aventura, fala: 'Acordo', pedir: roteiro(fala('Amanhece.')).pedir })
  assert.equal(vista(p).dormiu, false)
})

test('a aventura fechada, com prefixo no nome, vira um arquivo que abre', () => {
  const { lerAventura } = require('./empacotar')
  const { fechar } = require('./mesa')
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'aventura-'))
  const por = (nome, x) => fs.writeFileSync(path.join(pasta, nome), x)
  por('NÃO ABRA - historia.mesa', fechar(historia))
  por('NÃO ABRA - mestre.mesa', fechar('Segredo.'))
  assert.throws(() => lerAventura(pasta), /abertura.md/)
  por('abertura.md', 'Você chega.')
  const a = lerAventura(pasta)
  assert.deepEqual([a.mestre, a.abertura, a.titulo], ['Segredo.', 'Você chega.', 'Exemplo'])
  assert.equal(a.depois, undefined)
  por('NÃO ABRA - mestre-dia2.mesa', fechar('Manhã.'))
  assert.throws(() => lerAventura(pasta), /historia-dia2/)
  por('NÃO ABRA - historia-dia2.mesa', fechar({ ...historia, itens: [] }))
  assert.throws(() => lerAventura(pasta), /falta lanca/)
  por('NÃO ABRA - historia-dia2.mesa', fechar(historia))
  assert.equal(lerAventura(pasta).depois.mestre, 'Manhã.')
  assert.equal(lerAventura(pasta).teto, undefined)
  por('teto.txt', '0,10\n')
  assert.equal(lerAventura(pasta).teto, 0.1)
  por('teto.txt', 'dez')
  assert.throws(() => lerAventura(pasta), /teto.txt/)
  por('teto.txt', '0,10')
  por('NÃO ABRA - mestre.mesa', fechar('x'.repeat(9 * 1024 + 1)))
  assert.throws(() => lerAventura(pasta), /9 KB/)
})

test('quem ouviu o segredo e ficou para trás continua sabendo', async () => {
  const contar = async (...extras) => {
    const partida = nova()
    const r = roteiro(motor('mover galpao'), ...extras.map(x => fala('Você conta a Nina que a caixa azul do galpão tem fundo falso. Depois segue para lá.', { onde: 'galpao', descobertas: ['fundo'], diario: 'Lia contou da caixa a Nina e saiu.', ...x })))
    const t = await turno(base({ partida, fala: 'Conto a Nina da caixa e vou ao galpão', pedir: r.pedir }))
    assert.equal(partida.estado.local, 'galpao')
    assert.deepEqual(partida.estado.revelados, ['fundo'])
    return { sabem: Object.keys(partida.estado.sabem), diario: partida.estado.diario[0], envios: r.vistas.length, avisos: t.avisos }
  }
  const nomeada = { descobertas: ['fundo: nina'] }
  assert.deepEqual(await contar(nomeada), { sabem: ['nina'], diario: 'Lia contou da caixa a Nina e saiu.', envios: 2, avisos: [] })
  // Sem o nome dela, o programa lembra uma vez quem ficou lá.
  const lembrada = await contar({}, nomeada)
  assert.deepEqual([lembrada.sabem, lembrada.envios], [['nina'], 3])
  assert.match(lembrada.avisos[0], /mudou de lugar[^]*nina[^]*`fundo: /)
  // Sem dizer quem ouviu, nem mantendo Nina na cena: ela esquece.
  assert.deepEqual((await contar({ presentes: ['nina'] }, { presentes: ['nina'] })).sabem, [])
  assert.deepEqual((await contar({}, {})).sabem, [])
})

// Duas partes na mesma fala: Lia fala com Nina no cais e, depois de sair, com Rute no galpão.
const duasPartes = async ({ comandos, ...declarado }) => {
  const com = structuredClone(historia)
  com.pessoas.push({ id: 'rute', nome: 'Rute', local: 'galpao' })
  com.fatos.push({ id: 'chave', texto: 'Rute perdeu a chave do portão vermelho.' })
  const partida = iniciar(com, 'a'.repeat(64))
  const resposta = fala('Você conta a Nina o que viu e segue. No galpão, alguém espera.', { diario: 'Lia falou com Nina e depois com Rute.', ...declarado })
  await turno(base({ partida, fala: 'Conto tudo a Nina e vou ao galpão', pedir: roteiro(motor(...comandos), resposta, resposta).pedir }))
  assert.equal(conferir(partida), null)
  const de = Object.entries(partida.estado.sabem).map(([id, fatos]) => id + ' ' + fatos.length).join()
  return [de, partida.estado.diario[0].match(/\[ali: (.*)\]/)?.[1] ?? '']
}

test('quem é nomeado num segredo não ganha os outros segredos da mesma fala', async () => {
  const sabem = async (...descobertas) => (await duasPartes({ comandos: ['mover galpao'], onde: 'galpao', presentes: ['rute'], descobertas }))[0]
  assert.equal(await sabem('fundo: nina', 'chave: rute'), 'nina 1,rute 1')
  assert.equal(await sabem('chave: rute', 'fundo: nina'), 'rute 1,nina 1')
  assert.equal(await sabem('fundo: nina', 'chave: nina'), 'nina 2')
})

test('segredo sem nomes, numa fala com mudança de lugar, só vale para quem foi com ela', async () => {
  const sabem = async (comandos, presentes, ...descobertas) => (await duasPartes({ comandos, onde: 'galpao', presentes, descobertas }))[0]
  // Rute só apareceu na chegada: pode não ter ouvido o que foi dito a Nina no cais.
  assert.equal(await sabem(['mover galpao'], ['rute'], 'fundo', 'chave'), '')
  assert.equal(await sabem(['mover galpao', 'levar nina galpao'], ['nina', 'rute'], 'fundo'), 'nina 1')
})

test('quem não estava na resposta anterior não viu o começo da fala, mesmo no mesmo lugar', async () => {
  const partida = nova()
  const marca = async (presentes, anterior) => {
    const p = structuredClone(partida)
    await turno(base({ partida: p, anteriores: [{ j: 'Oi', m: 'Nina acena.', ...(anterior && { declarado: { presentes: anterior } }) }], pedir: roteiro(fala('Você cochicha e vira para o outro lado.', { presentes, diario: 'Lia cochichou só a Nina.' })).pedir }))
    return p.estado.diario[0].match(/\[ali: (.*)\]/)?.[1] ?? ''
  }
  assert.equal(await marca(['otto'], ['nina']), '')
  assert.equal(await marca(['nina', 'otto'], ['Nina']), 'nina')
  // Partida antiga, sem a lista: vale o que o motor sabe.
  assert.equal(await marca(['otto'], null), 'otto')
  // Quem foi junto, mas faltou na resposta anterior: o aviso diz que é esse o motivo.
  const aviso = async (anterior, ...comandos) => {
    const f = fala('Você conta a Nina que a caixa azul do galpão tem fundo falso.', { onde: 'galpao', presentes: ['nina'], descobertas: ['fundo'] })
    return (await turno(base({ partida: nova(), fala: 'Vou ao galpão', anteriores: [{ j: 'Oi', m: 'O vento muda.', declarado: { presentes: anterior } }], pedir: roteiro(motor(...comandos), f, f).pedir }))).avisos[0]
  }
  assert.match(await aviso([], 'mover galpao', 'levar nina galpao'), /nina foi junto, mas não estava em presentes na resposta anterior[^]*`fundo: nina`/)
  assert.doesNotMatch(await aviso(['nina'], 'mover galpao'), /resposta anterior/)
})

test('a frase do diário só fica com quem esteve na cena do começo ao fim', async () => {
  const marca = async x => (await duasPartes({ onde: 'galpao', ...x }))[1]
  // Quem só viu a chegada não ouviu o começo; quem ficou para trás não viu o fim.
  assert.equal(await marca({ comandos: ['mover galpao'], presentes: ['rute'] }), '')
  assert.equal(await marca({ comandos: ['mover galpao'], presentes: ['rute'], descobertas: ['fundo: nina'] }), '')
  assert.equal(await marca({ comandos: ['mover galpao', 'levar nina galpao'], presentes: ['nina', 'rute'] }), 'nina')
  assert.equal(await marca({ comandos: ['levar rute cais'], onde: 'cais', presentes: ['nina', 'rute'] }), 'nina')
  // Ida e volta: quem ficou esperando perdeu o meio.
  assert.equal(await marca({ comandos: ['mover galpao', 'mover cais'], onde: 'cais', presentes: ['nina'] }), '')
})

test('segredo não chega a quem está fora da cena, a menos que o mestre confirme que escutou do lugar ao lado', async () => {
  const com = structuredClone(historia)
  com.lugares[1].saidas.push('torre')
  com.lugares.push({ id: 'torre', nome: 'Torre', descricao: 'Vento.', saidas: ['galpao'] })
  com.pessoas.push({ id: 'zeca', nome: 'Zeca', local: 'galpao' }, { id: 'rute', nome: 'Rute', local: 'torre' })
  const contar = async (...respostas) => {
    const partida = iniciar(com, 'a'.repeat(64))
    const r = roteiro(...respostas.map(d => Array.isArray(d) ? fala('Você conta a Nina que a caixa azul do galpão tem fundo falso.', { presentes: ['nina'], descobertas: d }) : d))
    const t = await turno(base({ partida, fala: 'Conto a Nina da caixa', pedir: r.pedir }))
    assert.equal(conferir(partida), null)
    return [Object.keys(partida.estado.sabem).join(), r.vistas.length, t.avisos.join(' ')]
  }
  const zeca = await contar(['fundo: nina, zeca'], ['fundo: nina'])
  assert.deepEqual(zeca.slice(0, 2), ['nina', 2])
  assert.match(zeca[2], /Zeca \(zeca\) ficou sabendo de fundo, mas no motor está em Galpão/)
  assert.equal((await contar(['fundo: zeca'], ['fundo: zeca']))[0], 'zeca')
  assert.equal((await contar(['fundo: rute'], ['fundo: rute']))[0], '')
  // Só vale o que foi avisado: nome que aparece depois, ou resposta que não chegou, não confirma nada.
  assert.equal((await contar(['fundo', 'lua'], ['fundo: zeca']))[0], '')
  assert.equal((await contar(['fundo: zeca'], ...Array.from({ length: 20 }, () => ({ role: 'assistant', content: '' }))))[0], '')
  // Quem ouviu e foi mandado embora na mesma fala estava na cena.
  assert.deepEqual((await contar(motor('levar nina galpao', 'levar nina torre'), ['fundo: nina'], ['fundo: nina'])).slice(0, 1), ['nina'])
})

test('nome que nenhum texto trouxe não pode ser reconhecido', async () => {
  const partida = nova()
  const r = roteiro(fala('O vigia de barba boceja.', { reconheceu: ['otto'] }), fala('O vigia de barba boceja.', { reconheceu: ['otto'] }))
  const t = await turno(base({ partida, pedir: r.pedir }))
  assert.match(t.avisos[0], /Nenhum texto trouxe o nome de o vigia de barba/)
  assert.deepEqual([partida.estado.pessoas.find(x => x.id === 'otto').visto, t.declarado.reconheceu], ['o vigia de barba', []])
  // Nome lido numa fala antiga vale, mesmo fora das últimas respostas.
  const antigas = [{ j: null, m: '“Procure o Otto.”' }, ...Array.from({ length: 20 }, () => ({ j: 'Espero.', m: 'Nada muda.' }))]
  await turno(base({ partida, anteriores: antigas, pedir: roteiro(fala('Nina aponta para o vigia de barba: é ele.', { reconheceu: ['otto'] })).pedir }))
  assert.equal(partida.estado.pessoas.find(x => x.id === 'otto').visto, undefined)
})

test('conserto no texto e capítulo novo não derrubam a partida salva', async () => {
  const arquivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jogo-')), 'partida.mesa')
  const p = criarPartida(aventura, semente)
  const jogar = (q, a, ...r) => jogarFala({ p: q, aventura: a, fala: 'Vou', pedir: roteiro(...r).pedir })
  await jogar(p, aventura, motor('moedas +2 "aposta"', 'atitude nina +1 "riu"'), fala('“Boa. Sou Otto.”', { reconheceu: ['otto'] }))
  salvar(arquivo, p)

  const soTexto = carregar(arquivo, { ...aventura, mestre: 'Texto corrigido.', versao: 'v2' })
  assert.equal(soTexto.motor.registro.length, p.motor.registro.length)
  assert.deepEqual(soTexto.motor.estado, p.motor.estado)

  const maior = structuredClone(historia)
  maior.lugares.push({ id: 'farol', nome: 'Farol', saidas: ['cais'] })
  maior.lugares[0].saidas.push('farol')
  maior.pessoas[0].sabe.push('o farol apagou')
  maior.pessoas.push({ id: 'rui', nome: 'Rui', visto: 'o faroleiro', local: 'farol' })
  maior.itens.push({ id: 'lente', nome: 'Lente', local: 'farol' })
  maior.fatos.push({ id: 'luz', texto: 'O farol foi apagado de propósito.' })
  const q = carregar(arquivo, { ...aventura, historia: maior, versao: 'v3' })
  const s = q.motor.estado
  assert.deepEqual([s.p.moedas, s.pessoas[1].atitude, s.pessoas[0].visto], [10, 1, undefined])
  assert.equal(vista(q).podeDesfazer, false)
  await jogar(q, aventura, motor('mover farol', 'mover farol'), motor('mover farol', 'pegar lente'), fala('Você sobe.'))
  assert.deepEqual([q.motor.estado.local, q.motor.estado.p.bolsa.lente], ['farol', 1])
  assert.match(cena(q.motor).join(), /o faroleiro/)
  assert.equal(conferir(q.motor), null)
  assert.equal(desfazer(q), true)
  assert.equal(q.motor.estado.local, 'cais')
  assert.equal(conferir(q.motor), null)
  salvar(arquivo, q)
  assert.equal(carregar(arquivo, { ...aventura, historia: maior }).motor.registro.length, q.motor.registro.length)
  assert.throws(() => carregar(arquivo, { ...aventura, historia: { ...maior, itens: [] } }), /falta lanca[^]*está inteira em/)
})

test('mudar para um lugar que o jogador não citou pede confirmação uma vez', async () => {
  const jogar = async (dito, ...r) => { const partida = nova(); const x = roteiro(...r); await turno(base({ partida, fala: dito, pedir: x.pedir })); return [partida.estado.local, x.vistas.length] }
  assert.deepEqual(await jogar('Corro até a porta', motor('mover galpao'), fala('Você para na porta.')), ['cais', 2])
  assert.deepEqual(await jogar('Continuo pela viela', motor('mover galpao'), motor('mover galpao'), fala('Você entra.')), ['galpao', 3])
  assert.deepEqual(await jogar('Vou atrás dela', motor('mover galpao'), fala('Você entra.')), ['galpao', 2])
  assert.deepEqual(await jogar('Espero a noite', motor('tempo 300', 'mover galpao'), fala('É noite no galpão.')), ['galpao', 2])
  assert.deepEqual(await jogar('Entro no galpão', motor('mover galpao'), fala('Você entra.')), ['galpao', 2])
})

test('atravessar a passagem que o jogador acabou de abrir não pede confirmação', async () => {
  const fechada = structuredClone(historia)
  fechada.lugares[0].saidas = [{ para: 'galpao', fechada: 'grade' }]
  const partida = iniciar(fechada, semente)
  const r = roteiro(motor('abrir galpao "a grade cede"', 'mover galpao'), fala('Você rola por baixo.'))
  await turno(base({ partida, fala: 'Rolo por baixo da grade', pedir: r.pedir }))
  assert.deepEqual([partida.estado.local, r.vistas.length], ['galpao', 2])
})

test('quem perdeu a arma ataca de mãos vazias, e o texto que a devolve volta ao mestre', async () => {
  const partida = desarmar()
  assert.match(cena(partida).join(), /SEM ARMA NA MÃO/)
  assert.match(lutar(partida, 'passar').join(), /ataca de mãos vazias/)
  const r = roteiro(fala('O vigia de barba avança com sua lança em riste.'), fala('O vigia de barba avança de punhos fechados.'))
  await turno(base({ partida, pedir: r.pedir }))
  assert.match(r.vistas[1].mensagens.at(-1).content, /está sem arma/)
  lutar(partida, 'pegar lanca')
  assert.doesNotMatch(cena(partida).join(), /undefined/)
})

test('relatório conta sem mostrar nada da história', async () => {
  const { relatar, escrever, suspeitas } = require('./relatorio')
  const p = criarPartida(aventura, semente)
  let minuto = 0
  const jogar = (...r) => jogarFala({ p, aventura, fala: 'Tento', agora: () => new Date(Date.UTC(2026, 0, 1, 0, minuto)).toISOString(), pedir: roteiro(...r).pedir })
  await jogar(motor('improvisar "elogia" --efeito atitude --alvo nina --com persuasao --risco atitude'), fala('Nina ri.'))
  minuto = 10
  await jogar(fala('Otto ri.'), fala('Otto ri.'))
  minuto = 100
  await jogar(motor('combate otto --perto'), fala('A luta começa.'))
  await jogar(motor('moedas +1 "x"'), fala('Tilinta.'))
  desfazer(p)
  p.caixa.itens.push({ custo: 0.002, reserva: 0.004, status: 'ok' }, { custo: null, reserva: 0.004, status: 'TEMPO' })
  p.turnos[1].dormiu = true
  p.aberturas = [{ falas: 0 }, { falas: 2 }]
  const r = relatar(p)
  assert.deepEqual([r.retomadas, r.retomouDepoisDeDormir], [1, true])
  assert.deepEqual([r.falas, r.desfeitas, r.sessoes, Math.round(r.minutos), r.lutas, r.testes], [3, 1, 2, 10, 1, 1])
  assert.equal(r.improvisos + r.falhasComConsequencia, 1)
  assert.equal(r.gasto.toFixed(3), '0.006')
  assert.deepEqual([r.avisosQueFicaram, r.falhasDeChamada, r.confere], [1, { TEMPO: 1 }, 'sim'])
  assert.equal(suspeitas(p).length, 2)
  for (const x of ['Otto', 'Nina', 'Exemplo', 'cais', 'Tento']) assert.ok(!escrever(r).toLowerCase().includes(x.toLowerCase()), x)
})

test('conserto pega no que a partida ainda não tocou e respeita o que ela já mudou', () => {
  const { ampliar } = require('./regras')
  const velha = structuredClone(historia)
  velha.lugares[0].saidas = [{ para: 'galpao', fechada: 'trancada' }]
  velha.inimigos = [{ id: 'rato', nome: 'Rato', local: 'galpao', pv: 6, ca: 10, ataque: 1, dano: 1 }, { id: 'cao', nome: 'Cão', local: 'cais', pv: 6, ca: 10, ataque: 1, dano: 1 }]
  velha.itens.push({ id: 'cha', nome: 'Chá', local: 'cais', cura: 1 })
  const partida = iniciar(velha, semente)
  lutar(partida, 'pv -2 "tropeço" --alvo cao', 'pegar cha', 'levar nina galpao')
  const s0 = partida.estado
  const nova = structuredClone(velha)
  nova.lugares[0].saidas = ['galpao']
  for (const x of nova.inimigos) Object.assign(x, { ca: 14, pv: 9 })
  nova.itens.find(i => i.id === 'cha').cura = 3
  nova.itens.find(i => i.id === 'cha').local = 'galpao'
  nova.pessoas[0].local = 'galpao'
  const s = ampliar(velha, nova, s0)
  assert.equal(s.lugares[0].saidas[0].fechada, null)
  assert.deepEqual(s.inimigos.map(x => [x.ca, x.pv, x.max]), [[14, 9, 9], [14, 4, 9]])
  assert.deepEqual([s.itens.find(i => i.id === 'cha').cura, s.onde.cha, s.p.bolsa.cha], [3, undefined, 1])
  assert.deepEqual(s.pessoas.map(x => x.local), ['galpao', 'galpao'])
  // Voltar a trancar no papel não fecha o que o jogador abriu.
  const aberta = structuredClone(s0)
  aberta.lugares[0].saidas[0].fechada = null
  const outra = structuredClone(velha)
  outra.lugares[0].saidas[0].fechada = 'emperrada'
  assert.equal(ampliar(velha, outra, aberta).lugares[0].saidas[0].fechada, null)
})

test('quem muda de lugar já recebe a cena nova na resposta do motor', () => {
  const [r] = executarLista(nova(), ['mover galpao'])
  assert.match(r.linhas.join('\n'), /== Galpão \(galpao\)\nCaixas\./)
})

test('o segundo dia entra sozinho na primeira fala depois de dormir', async () => {
  const dia2 = structuredClone(historia)
  dia2.pessoas.push({ id: 'rui', nome: 'Rui', visto: 'o faroleiro', local: 'galpao', sabe: ['a lente quebrou'] })
  const a = { ...aventura, depois: { mestre: 'Texto da manhã.', historia: dia2 } }
  const nova2 = () => criarPartida(a, semente)
  const jogar = async (p, av, ...r) => { const x = roteiro(...r); await jogarFala({ p, aventura: av, fala: 'Vou ao galpão', pedir: x.pedir }); return x.vistas[0].mensagens[0].content }
  const p = nova2()
  assert.match(await jogar(p, a, motor('descansar "na rede"'), fala('Você dorme.')), /Texto\./)
  assert.equal(p.capitulo, 0)
  // Dormir ainda pode ser desfeito, porque a troca só acontece na fala seguinte.
  assert.equal(vista(p).podeDesfazer, true)
  const falhou = async () => { throw new Error('REDE') }
  await assert.rejects(jogarFala({ p, aventura: a, fala: 'Acordo', pedir: falhou }))
  assert.equal(p.capitulo, 0)
  assert.match(await jogar(p, a, motor('mover galpao'), fala('O faroleiro acena.')), /Texto da manhã/)
  assert.deepEqual([p.capitulo, p.motor.estado.local], [1, 'galpao'])
  const arquivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jogo-')), 'partida.mesa')
  salvar(arquivo, p)
  const q = carregar(arquivo, a)
  assert.equal(q.motor.registro.length, p.motor.registro.length)
  assert.equal(conferir(q.motor), null)
  assert.equal(desfazer(q), true)
  assert.deepEqual([q.motor.estado.local, desfazer(q), conferir(q.motor)], ['cais', false, null])
  assert.throws(() => carregar(arquivo, aventura), /segundo dia/)

  // Quem dormiu com o arquivo antigo recebe o segundo dia quando o arquivo novo chegar.
  const r = criarPartida(aventura, semente)
  await jogar(r, aventura, motor('descansar "na rede"'), fala('Você dorme.'))
  await jogar(r, aventura, fala('Amanhece.'))
  assert.match(await jogar(r, a, fala('Agora sim.')), /Texto da manhã/)
})

test('id criado na mesa e repetido no segundo dia não trava a partida', async () => {
  const dia2 = structuredClone(historia)
  dia2.pessoas.push({ id: 'rui', nome: 'Rui', local: 'galpao', sabe: ['a lente quebrou'] })
  dia2.itens.push({ id: 'chave', nome: 'Chave', local: 'galpao' })
  const a = { ...aventura, depois: { mestre: 'Manhã.', historia: dia2 } }
  const dormir = async (...antes) => {
    const p = criarPartida(a, semente)
    await jogarFala({ p, aventura: a, fala: 'Durmo', pedir: roteiro(motor(...antes, 'descansar "na rede"'), fala('Você dorme.')).pedir })
    await jogarFala({ p, aventura: a, fala: 'Acordo', pedir: roteiro(fala('Amanhece.')).pedir })
    assert.equal(conferir(p.motor), null)
    return p
  }
  const mesmo = await dormir('pessoa "Rui" --papel faroleiro', 'pegar chave')
  assert.equal(mesmo.motor.estado.pessoas.filter(x => x.id === 'rui').length, 1)
  assert.match(cena(mesmo.motor).join(), /a lente quebrou/)
  assert.deepEqual([mesmo.motor.estado.p.bolsa.chave, mesmo.motor.estado.onde.chave], [1, undefined])
  // Id de outro tipo: o da mesa muda de id, e os dois ficam.
  const outro = await dormir('lugar "Rui"')
  const e = outro.motor.estado
  assert.deepEqual([e.pessoas.some(x => x.id === 'rui'), e.lugares.some(x => x.id === 'rui-2'), e.lugares.some(x => x.id === 'rui')], [true, true, false])
  assert.ok(executarLista(outro.motor, ['mover rui-2', 'mover cais']).every(r => r.ok))
  // História que não serve: a fala é recusada, e a partida fica inteira para um arquivo corrigido.
  const p = criarPartida(a, semente)
  await jogarFala({ p, aventura: a, fala: 'Durmo', pedir: roteiro(motor('descansar "na rede"'), fala('Você dorme.')).pedir })
  const antes = JSON.stringify(p)
  const errada = { ...a, depois: { mestre: 'Manhã.', historia: { ...dia2, itens: [] } } }
  await assert.rejects(jogarFala({ p, aventura: errada, fala: 'Acordo', pedir: roteiro(fala('Não chega aqui.')).pedir }), /SEGUNDO_DIA/)
  assert.equal(JSON.stringify(p), antes)
  await jogarFala({ p, aventura: a, fala: 'Acordo', pedir: roteiro(fala('Amanhece.')).pedir })
  assert.equal(p.capitulo, 1)
})

test('aliado que cai na luta volta a ficar de pé quando ela termina', () => {
  const partida = nova()
  lutar(partida, 'pv -3 "queda" --alvo nina', 'combate otto --perto', 'entrar nina aliado')
  const nina = () => partida.estado.pessoas.find(x => x.id === 'nina')
  for (let i = 0; i < 60 && partida.estado.combate && nina().fora !== 'derrotado'; i++) lutar(partida, 'improvisar "se protege" --efeito proteger')
  assert.equal(nina().fora, 'derrotado')
  if (partida.estado.combate) lutar(partida, 'encerrar "todos param"')
  assert.deepEqual([nina().fora, nina().pv, conferir(partida)], [null, 1, null])
})

test('mudança de lugar sem confirmação não aparece feita no texto', async () => {
  const partida = nova()
  const x = roteiro(motor('mover galpao'), fala('Você entra no galpão.'), motor('mover galpao'), fala('Você entra no galpão.'))
  const r = await turno(base({ partida, fala: 'Continuo pela viela', pedir: x.pedir }))
  assert.match(r.avisos[0], /continua em/)
  assert.equal(partida.estado.local, 'galpao')
  assert.match(executarLista(partida, ['mover galpao'])[0].linhas[0], /já está em/)
})

test('fugir da luta por uma passagem fechada é um teste difícil, e ela continua fechada', () => {
  const fechada = structuredClone(historia)
  fechada.lugares[0].saidas = [{ para: 'galpao', fechada: 'grade' }]
  const visto = new Set()
  for (let i = 0; i < 40 && visto.size < 2; i++) {
    const partida = iniciar(fechada, String(i).padStart(64, '0'))
    const linha = lutar(partida, 'combate otto --perto', 'fugir galpao').find(l => l.startsWith('Fuga'))
    assert.match(linha, /contra 16/)
    const fugiu = linha.includes('SUCESSO')
    visto.add(fugiu)
    assert.equal(partida.estado.local, fugiu ? 'galpao' : 'cais')
    assert.equal(partida.estado.lugares[0].saidas[0].fechada, 'grade')
    assert.equal(conferir(partida), null)
  }
  assert.equal(visto.size, 2)
})

test('golpe em quem já caiu ou está ao lado dela não vai parar em outra pessoa', () => {
  const partida = nova()
  lutar(partida, 'combate otto --perto', 'entrar nina aliado')
  const vida = partida.estado.p.pv.atuais
  const r = executarLista(partida, ['atacar nina'])[0]
  assert.equal(r.ok, false)
  assert.match(r.linhas[0], /não é adversário de pé/)
  assert.equal(partida.estado.p.pv.atuais, vida)
})

test('quem cai na luta amanhece de pé; só morre quem o jogador mata depois de vencer', () => {
  const vencer = () => {
    const partida = nova()
    assert.match(executarLista(partida, ['matar otto "raiva"'])[0].linhas[0], /ainda está de pé/)
    lutar(partida, 'pv -4 "queda" --alvo otto', 'pv -4 "queda" --alvo otto')
    return partida
  }
  const otto = p => p.estado.pessoas.find(x => x.id === 'otto')
  const vivo = vencer()
  lutar(vivo, 'pv -3 "queda" --alvo nina')
  assert.equal(otto(vivo).fora, 'derrotado')
  lutar(vivo, 'descansar "no cais"')
  assert.deepEqual([otto(vivo).fora, otto(vivo).pv], [null, 4])
  assert.equal(vivo.estado.pessoas.find(x => x.id === 'nina').pv, 2)
  const morto = vencer()
  lutar(morto, 'matar otto "ela disse que mata"', 'descansar "no cais"')
  assert.deepEqual([otto(morto).fora, otto(morto).pv], ['morto', 0])
  assert.match(cena(morto).join('\n'), /Otto Ramalho.*morto/)
  assert.equal(executarLista(morto, ['combate otto'])[0].ok, false)
  assert.deepEqual([conferir(vivo), conferir(morto)], [null, null])
})

test('o que vinha depois de um dado que falhou não acontece', () => {
  const visto = new Set()
  for (let i = 0; i < 40 && visto.size < 2; i++) {
    const partida = iniciar(historia, String(i).padStart(64, '0'))
    const r = executarLista(partida, ['improvisar "convence o vigia" --efeito nenhum --com persuasao', 'moedas +4 "propina"'])
    const falhou = r[0].linhas.some(l => l.includes('FALHA'))
    visto.add(falhou)
    assert.equal(r.length, falhou ? 1 : 2)
    assert.equal(/não foram executadas: moedas/.test(r[0].linhas.at(-1)), falhou)
  }
  assert.equal(visto.size, 2)
})

test('em luta, uma fala do jogador vale um turno só', async () => {
  const partida = nova()
  const x = roteiro(motor('combate otto --perto', 'improvisar "se protege" --efeito proteger'), motor('improvisar "se protege" --efeito proteger'), fala('Você ergue a guarda.'))
  const r = await turno(base({ partida, fala: 'Levanto a guarda', pedir: x.pedir }))
  const ultima = r.chamadas.at(-1)
  assert.equal(partida.estado.combate ? ultima.ok : false, false)
  if (partida.estado.combate) assert.match(ultima.linhas[0], /já foi gasto/)
})

const cru = (name, args) => ({ role: 'assistant', content: null, tool_calls: [{ id: 'q', type: 'function', function: { name, arguments: args } }] })

test('resposta quebrada do modelo volta a ser pedida, sem ir quebrada na conversa', async () => {
  const x = roteiro(cru('motor', '{"comandos":["mover ga'), cru('mestre', '{}'), { role: 'assistant', content: '' }, cru('narrar', '{"narracao":"Cort'), fala('Tudo certo.'))
  const r = await turno(base({ partida: nova(), pedir: x.pedir }))
  assert.equal(r.texto, 'Tudo certo.')
  for (const v of x.vistas) for (const m of v.mensagens) for (const c of m.tool_calls ?? []) {
    assert.ok(JSON.parse(c.function.arguments))
    assert.ok(['motor', 'narrar'].includes(c.function.name))
  }
})

test('conversa de bastidor nunca chega ao jogador', async () => {
  const vazado = fala('O motor recusou o comando `mover torre`.')
  const x = roteiro(vazado, vazado, vazado, fala('A porta não cede.'))
  assert.equal((await turno(base({ partida: nova(), pedir: x.pedir }))).texto, 'A porta não cede.')
  const sempre = roteiro(...Array.from({ length: limites.rodadas + limites.extras }, () => vazado))
  await assert.rejects(turno(base({ partida: nova(), pedir: sempre.pedir })), /SEM_NARRACAO/)
})

test('na última chance, vale o texto inteiro de um pedido cortado; texto pela metade não vale', async () => {
  const total = limites.rodadas + limites.extras
  const jogar = fim => turno(base({ partida: nova(), pedir: roteiro(...Array.from({ length: total }, () => cru('narrar', fim))).pedir }))
  const r = await jogar('{"narracao":"Ela sorri. “Fica.”","descobertas":[{"fa')
  assert.equal(r.texto, 'Ela sorri. “Fica.”')
  assert.match(r.avisos.join(), /resposta quebrada/)
  await assert.rejects(jogar('{"narracao":"Ela sorri. “Fi'), /SEM_NARRACAO/)
})

test('ação do jogador narrada sem o motor é devolvida uma vez', async () => {
  const partida = nova()
  lutar(partida, 'combate otto --perto')
  const x = roteiro(fala('Você acerta em cheio.'), motor('improvisar "se protege" --efeito proteger'), fala('Você ergue o escudo.'))
  const r = await turno(base({ partida, fala: 'Me protejo', pedir: x.pedir }))
  assert.match(r.avisos[0], /não mandou nada ao motor/)
  assert.equal(r.chamadas.length, 1)
})

test('mestre que se perde recomeça a fala uma vez, do mesmo ponto e com os mesmos dados', async () => {
  const aventura = { historia, mestre: '', abertura: 'Começo.', versao: 'x' }
  const p = criarPartida(aventura, semente)
  const total = limites.rodadas + limites.extras
  const x = roteiro(motor('moedas +4 "achado"'), ...Array.from({ length: total - 1 }, () => motor('ver')), motor('moedas +4 "achado"'), fala('Quatro moedas.'))
  const moedas = p.motor.estado.p.moedas
  await jogarFala({ p, aventura, fala: 'Procuro moedas', pedir: x.pedir })
  assert.equal(p.motor.estado.p.moedas, moedas + 4)
  assert.equal(p.turnos.length, 1)
  assert.equal(conferir(p.motor), null)
})

test('a página abre sempre na mesma porta, e em outra se ela estiver ocupada', async () => {
  const p = criarPartida(aventura, semente)
  const abrir = porta => servir({ p, aventura, pedir: null, guardar() {}, pagina: '', porta })
  const a = await abrir(0)
  const { port } = a.servidor.address()
  const b = await abrir(port)
  assert.deepEqual([a.outraPorta, b.outraPorta], [false, true])
  await new Promise(r => a.servidor.close(r))
  const c = await abrir(port)
  assert.deepEqual([c.outraPorta, c.servidor.address().port], [false, port])
  b.servidor.close(); c.servidor.close()
})

test('palavras comuns não são tomadas por bastidor nem por ação sem motor', async () => {
  for (const [dito, texto] of [['Olho em volta', 'Ele empurra a ferramenta do ferreiro -- pesada -- e dá o comando: “Avancem!”'], ['Dou uma olhada e bato na porta', 'Ninguém responde.']]) {
    const x = roteiro(fala(texto))
    const r = await turno(base({ partida: nova(), fala: dito, pedir: x.pedir }))
    assert.deepEqual([r.texto, r.avisos, x.vistas.length], [texto, [], 1])
  }
  const x = roteiro(fala('Ele guarda.'), motor('moedas -1 "pago"'), fala('Ele guarda a moeda.'))
  assert.match((await turno(base({ partida: nova(), fala: 'Dou uma moeda', pedir: x.pedir }))).avisos[0], /não mandou nada ao motor/)
})

test('a variável de teto só baixa o limite de gasto', () => {
  const antes = process.env.LIMIAR_TETO
  const com = v => { process.env.LIMIAR_TETO = v; return tetoDaVez() }
  assert.deepEqual(['0.15', '5', '-1', 'x', ''].map(com), [0.15, teto, teto, teto, teto])
  if (antes === undefined) delete process.env.LIMIAR_TETO; else process.env.LIMIAR_TETO = antes
})

test('se o mestre insiste em falar de bastidor, só essa frase sai', async () => {
  const vazado = fala('A porta range e não cede, por mais que você empurre. O comando `mover torre` foi RECUSADO. Alguém tosse do outro lado.')
  const x = roteiro(vazado, vazado)
  const r = await turno(base({ partida: nova(), pedir: x.pedir }))
  assert.equal(r.texto, 'A porta range e não cede, por mais que você empurre. Alguém tosse do outro lado.')
  assert.match(r.avisos.join(), /tirei do texto/)
})

test('uma fala nunca passa do limite de envios nem de tempo, contando repetição de rede', async () => {
  const jogar = async (buscar, relogio) => {
    const p = criarPartida(aventura, semente)
    p.caixa.teto = 1
    let envios = 0
    const { pedir } = criarIA({ chave: 'x', preco, caixa: p.caixa, pausa: 0, buscar: async (...a) => { envios++; return buscar(envios, ...a) } })
    const antes = JSON.stringify(p.motor)
    let erro = null
    try { await jogarFala({ p, aventura, fala: 'Olho', pedir, relogio }) } catch (e) { erro = e.message; assert.equal(JSON.stringify(p.motor), antes) }
    return { p, envios, erro }
  }
  const responder = message => ({ ok: true, status: 200, json: async () => ({ choices: [{ message, finish_reason: 'tool_calls' }], usage: { cost: 0.0001 } }) })
  const quebrada = await jogar(async () => responder(cru('narrar', '{')))
  assert.deepEqual([quebrada.envios, quebrada.erro], [14, 'LIMITE'])
  let t = 0
  const lenta = await jogar(async () => { t += 50000; return responder(cru('motor', '{"comandos":["ver"]}')) }, () => t)
  assert.deepEqual([lenta.envios, lenta.erro], [2, 'LIMITE'])
  // A narração já conferida vale quando a seguinte não chega.
  const caiu = await jogar(async n => n === 1 ? responder(fala('Ela conta 3 barcos.')) : { ok: false, status: 502, json: async () => null })
  assert.deepEqual([caiu.erro, caiu.p.turnos[0].m], [null, 'Ela conta 3 barcos.'])
  assert.match(caiu.p.turnos[0].avisos.join(), /valeu a narração anterior.*Ficou: Há número em algarismos/)
})

test('jogo aberto em duas janelas: a mais velha avisa e não apaga o que a outra salvou', async t => {
  t.mock.method(console, 'log', () => {})
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'mestre-'))
  const abrir = () => principal({ dados: aventura, pagina: '', pasta, ensaio: async () => fala('O mar bate.') })
  const dizer = async (s, texto) => {
    const { n } = await (await fetch(s.url + '/estado')).json()
    return fetch(s.url + '/fala', { method: 'POST', body: JSON.stringify({ n, fala: texto }) })
  }
  const velha = await abrir()
  const nova = await abrir()
  try {
    assert.equal((await dizer(nova, 'Um')).status, 200)
    const recusa = await dizer(velha, 'Dois')
    assert.equal(recusa.status, 400)
    assert.match((await recusa.json()).erro, /outra janela/)
    assert.equal((await dizer(nova, 'Três')).status, 200)
    assert.deepEqual(carregar(path.join(pasta, 'partida-ensaio.mesa'), aventura).turnos.map(x => x.j), ['Um', 'Três'])
  } finally { for (const s of [velha, nova]) { s.servidor.close(); s.servidor.closeAllConnections() } }
})

test('ao mudar de lugar, o mestre é avisado de que a ficha já mostra o lugar novo', () => {
  const r = executarLista(nova(), ['mover galpao'])
  assert.match(r[0].linhas.join('\n'), /agora está em Galpão[^]*termina com ela lá/)
})

test('o mestre declara onde a cena termina e quem está nela, e o programa confere com o motor', async () => {
  const h = structuredClone(historia)
  h.pessoas.push({ id: 'rute', nome: 'Rute', local: 'galpao' })
  const jogar = async (f, ...r) => { const partida = iniciar(h, 'a'.repeat(64)); return (await turno(base({ partida, fala: f, pedir: roteiro(...r).pedir }))).avisos }
  const certo = fala('O cais está quieto.', { onde: 'cais', presentes: ['nina', 'otto'] })
  assert.deepEqual(await jogar('Olho em volta', certo), [])
  assert.match((await jogar('Olho em volta', fala('Rute sorri ao seu lado.', { onde: 'cais', presentes: ['rute'] }), certo))[0], /outro lugar: Rute em Galpão[^]*levar rute cais/)
  assert.match((await jogar('Olho em volta', fala('Você acorda entre caixas.', { onde: 'galpao', presentes: ['rute'] }), certo))[0], /termina em Galpão[^]*mover galpao\./)
  // Uma troca de lugar esquecida é um aviso só, já com quem foi junto.
  const junto = await jogar('Olho em volta', fala('Vocês acordam entre caixas.', { onde: 'galpao', presentes: ['rute', 'nina'] }), certo)
  assert.equal(junto.length, 1)
  assert.match(junto[0], /mover galpao · levar nina galpao\./)
  // Nome no lugar do id, mesmo sem acento, também é conferido.
  assert.match((await jogar('Olho em volta', fala('Você acorda entre caixas.', { onde: 'galpao'.toUpperCase(), presentes: ['Rute'] }), certo))[0], /mover galpao\./)
  assert.match((await jogar('Olho em volta', fala('Rute sorri.', { onde: 'Cais', presentes: ['rute', 'O vigia de barba'] }), certo))[0], /outro lugar: Rute em Galpão\. /)
  // Companheira que o texto leva junto, sem o motor saber.
  assert.match((await jogar('Vou ao galpão com Nina', motor('mover galpao'), fala('Nina entra com você.', { onde: 'galpao', presentes: ['nina', 'rute'] }), fala('Caixas.', { onde: 'galpao', presentes: ['rute'] })))[0], /Nina em Cais[^]*levar nina galpao/)
  // Lembrança, gente vista de longe e quem ouviu de longe não são presença.
  assert.deepEqual(await jogar('Olho longe', fala('Lá longe, Rute levanta a caneca. Ela ouviu você.', { onde: 'cais', presentes: ['nina'], diario: 'Rute ouviu de longe.' })), [])
  // Modelo que não preenche os campos, ou inventa um id, não perde a fala por isso.
  assert.deepEqual(await jogar('Olho em volta', fala('O vento muda.', { onde: 'lua', presentes: ['um músico'] })), [])
})

test('ordem gritada por alguém não é item perdido; item que cai no texto continua sendo', async () => {
  const p = () => iniciar({ ...historia, itens: [...historia.itens, { id: 'sino', nome: 'Sino de barro', dono: 'p' }] }, 'a'.repeat(64))
  const partida = p()
  partida.estado.p.bolsa.sino = 1
  const { conferirNarracao } = require('./mestre')
  const ler = narracao => conferirNarracao({ n: { narracao, ...vazio }, partida, antes: structuredClone(partida.estado), fala: 'Oi' })
  assert.deepEqual(ler('“Larga o sino agora mesmo!”\n\nNina se encosta na parede.'), [])
  assert.deepEqual(ler('— Larga o sino! — diz Nina. — Larga o sino já!\nEla espera.'), [])
  assert.match(ler('“Cuidado!” O sino cai no chão.')[0], /continua com a protagonista/)
  assert.match(ler('— Cuidado! — O sino cai no chão.')[0], /continua com a protagonista/)
  // Bater em alguma coisa não é perder. Bater no chão, ou bater e cair, é.
  for (const f of ['O sino bate no batente da porta. O chão range.', 'O sino bate no ombro dele.']) assert.deepEqual(ler(f), [], f)
  for (const f of ['O sino bate no chão.', 'O sino bate nas pedras e para.', 'O sino bate no batente e cai.', 'O sino bate no degrau, rola e some.', 'O sino bate e escapa da sua mão.']) assert.match(ler(f)[0] ?? '', /continua com a protagonista/, f)
})

test('trecho longo copiado de resposta recente volta ao mestre; bordão curto passa', async () => {
  const anteriores = [{ j: 'Oi', m: 'Nina olha as tábuas molhadas do cais e conta as gaivotas uma por uma. “Conta de novo.”' }, { j: 'E aí?', m: 'O vento muda.' }]
  const copia = roteiro(fala('A chuva para. Nina olha as tábuas molhadas do cais e conta as gaivotas uma por uma.'), fala('A chuva para.'))
  assert.match((await turno(base({ partida: nova(), anteriores, pedir: copia.pedir }))).avisos[0], /repete um trecho/)
  assert.deepEqual((await turno(base({ partida: nova(), anteriores, pedir: roteiro(fala('“Conta de novo”, ela repete.')).pedir }))).avisos, [])
  // Quem repete a própria frase, entre aspas ou com travessão, e o lugar igual na volta não são cópia.
  const lema = 'Quem conta gaivota no cais de manhã cedo nunca perde a hora do almoço.'
  const dito = [{ j: 'Oi', m: '“' + lema + '” Nina ri.' }, { j: 'E aí?', m: 'O vento muda.' }]
  for (const f of ['“' + lema + '” Nina não ri mais.', '— ' + lema + ' — Nina não ri mais.']) assert.deepEqual((await turno(base({ partida: nova(), anteriores: dito, pedir: roteiro(fala(f)).pedir }))).avisos, [])
  assert.deepEqual((await turno(base({ partida: nova(), anteriores, fala: 'Vou ao galpão', pedir: roteiro(motor('mover galpao'), fala('Nina olha as tábuas molhadas do cais e conta as gaivotas uma por uma.')).pedir }))).avisos, [])
})

test('a cura de um item aparece separada do dano da mesma fala', () => {
  const partida = nova()
  partida.estado.p.pv.atuais = 3
  partida.estado.p.bolsa.tonico = 1
  const antes = structuredClone(partida.estado)
  executarLista(partida, ['usar tonico'])
  assert.deepEqual(require('./mestre').numeros(partida, 0, antes).slice(0, 1), ['Tônico usado: +4 PV (7/' + partida.estado.p.pv.maximo + ').'])
})

test('a iniciativa aparece com o total', () => {
  const partida = nova()
  const antes = structuredClone(partida.estado)
  executarLista(partida, ['combate otto'])
  const linha = require('./mestre').numeros(partida, 0, antes).find(l => l.startsWith('Iniciativa'))
  assert.ok(linha)
  assert.doesNotMatch(linha, /\d [+−-] \d/)
})

const comMissao = () => {
  const h = structuredClone(historia)
  h.pessoas.push({ id: 'rute', nome: 'Dona Rute', visto: 'a moça do chapéu verde', local: 'galpao', sabe: ['O cofre fica atrás do moinho velho.'] })
  h.missoes = [{ id: 'carta', nome: 'Levar a carta ao galpão', pessoa: 'nina', recompensa: 2 }, { id: 'cofre', nome: 'Abrir o cofre do prefeito', pessoa: 'nina', recompensa: 2 }]
  return { ...aventura, historia: h }
}

test('caderno: quem ela viu, onde, o que combinou e as missões aceitas; desfazer e reabrir dão o mesmo', async () => {
  const a = comMissao()
  const p = criarPartida(a, semente)
  const jogar = (f, ...r) => jogarFala({ p, aventura: a, fala: f, pedir: roteiro(...r).pedir })
  await jogar('Eu levo', motor('missao carta aceitar'), fala('Nina entrega a carta, para o galpão. Ao fundo, um vigia de barba boceja.', { presentes: ['nina', 'otto'], combinados: ['Levar a carta de Nina ao galpão antes do almoço.', 'Voltar e contar tudo a Nina.'] }))
  const { caderno } = vista(p)
  assert.deepEqual(caderno.pessoas, [{ nome: 'Nina', nomeOuvido: true, lugar: 'Cais', dia: 1 }, { nome: 'o vigia de barba', nomeOuvido: false, lugar: 'Cais', dia: 1 }])
  // “Almoço” nunca apareceu para o jogador: na dúvida, a linha fica de fora.
  assert.deepEqual(caderno.combinados.map(c => c.texto).filter(t => /almoço/.test(t)), [])
  assert.deepEqual(caderno.missoes, [{ titulo: 'Levar a carta ao galpão', estado: 'em aberto' }])
  await jogar('Vou ao galpão', motor('mover galpao'), fala('Nina acena do cais. No galpão, uma moça de chapéu verde. “Rute”, ela diz. Rute sorri.', { reconheceu: ['rute'], presentes: ['Dona Rute'] }))
  const depois = vista(p).caderno
  assert.equal(depois.pessoas.find(x => x.nome === 'Nina').lugar, 'Cais')
  assert.deepEqual(depois.pessoas.at(-1), { nome: 'Rute', nomeOuvido: true, descricao: 'a moça do chapéu verde', lugar: 'Galpão', dia: 1 })
  const arquivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'caderno-')), 'p.mesa')
  salvar(arquivo, p)
  assert.deepEqual(vista(carregar(arquivo, a)).caderno, depois)
  desfazer(p)
  assert.deepEqual(vista(p).caderno, caderno)
})

test('caderno não conta nome não ouvido, segredo, gente que não apareceu nem missão de título estranho', async () => {
  const a = comMissao()
  const p = criarPartida(a, semente)
  const combinados = ['Lia prometeu ajudar Otto Ramalho.', 'Lia vai procurar a caixa azul de fundo falso no galpão.', 'Lia vai abrir o cofre atrás do moinho velho.', 'Lia prometeu ajudar Dona Rute.', 'Lia prometeu ajudar Bento.', 'Lia prometeu ajudar Nina.']
  const narrado = fala('Nina ri. O vigia de barba olha uma caixa azul, um saco de moedas e um caixote falso no fundo do cais.', { combinados })
  await jogarFala({ p, aventura: a, fala: 'Ajudo o vigia. E o moinho velho? O cofre? Atrás dele?', pedir: roteiro(motor('missao cofre aceitar'), narrado, narrado).pedir })
  const { caderno } = vista(p)
  assert.deepEqual(caderno.combinados.map(c => c.texto), ['Lia prometeu ajudar o vigia de barba.', 'Lia prometeu ajudar Nina.'])
  assert.deepEqual(caderno.missoes, [])
  assert.doesNotMatch(JSON.stringify(vista(p)), /Otto|Ramalho|Rute|chapéu|prefeito|Bento/)
})

test('caderno só liga nome, descrição, lugar e fim de missão quando a cena ligou', async () => {
  const a = comMissao()
  a.historia.pessoas.push({ id: 'bento', nome: 'Bento Sales', visto: 'o velho de capa', local: 'cais' }, { id: 'rui', nome: 'Rui Prado', visto: 'o homem de luvas', local: 'galpao' })
  const jogar = async (...turnos) => {
    const p = criarPartida(a, semente)
    for (const [t, presentes, ...linhas] of turnos) {
      const f = fala(t, { presentes, reconheceu: ['Otto', 'Bento'].filter(x => t.includes(x)).map(x => x.toLowerCase()) })
      await jogarFala({ p, aventura: a, fala: 'Vou ao galpão', pedir: roteiro(...(linhas.length ? [motor(...linhas)] : []), f, f).pedir })
      if (!presentes) delete p.turnos.at(-1).declarado.presentes
      // Partida da versão anterior: o motor já sabia o nome, mas ninguém tinha dito de quem era.
      if (!t.includes('RECONHECE')) delete p.turnos.at(-1).declarado.reconheceu
    }
    return vista(p).caderno
  }
  const quem = async (...x) => (await jogar(...x)).pessoas.map(y => [y.nome, y.descricao ?? null, y.lugar])
  const dupla = ['otto', 'bento']
  const vigia = ['o vigia de barba', null, 'Cais']
  const otto = ['Otto', null, 'Cais']
  // Quem liga nome e descrição é o mestre, em `reconheceu`. Ligados, viram uma linha só, no último lugar em que ela o viu.
  assert.deepEqual(await quem(['O vigia de barba boceja.', dupla], ['“Otto!” Otto se levanta. RECONHECE', dupla]), [['Otto', 'o vigia de barba', 'Cais']])
  assert.deepEqual(await quem(['O vigia de barba boceja. “Sou o Otto.” RECONHECE', dupla], ['O vigia de barba empilha caixas.', ['otto'], 'mover galpao', 'levar otto galpao']), [['Otto', 'o vigia de barba', 'Galpão']])
  // Sem a declaração, o texto não liga, por mais claro que pareça.
  assert.deepEqual(await quem(['O vigia de barba boceja.', dupla], ['“Otto!” Otto se levanta.', dupla]), [vigia, otto])
  assert.deepEqual(await quem(['O vigia de barba coça o queixo. “Eu trabalho para o Otto.”', dupla]), [vigia])
  assert.deepEqual(await quem(['O vigia de barba boceja. Um soldado entra.', dupla], ['Alguém grita o nome Otto. Otto levanta a cabeça.', dupla]), [vigia, otto])
  // Perguntar por alguém não o põe na cena.
  assert.deepEqual(await quem(['O vigia de barba boceja.', dupla], ['Você pergunta por Otto. O vigia de barba dá de ombros.', dupla]), [vigia])
  assert.deepEqual(await quem(['Você pergunta ao vigia de barba por Otto, e ele dá de ombros.', dupla]), [vigia])
  // Dois desconhecidos e dois nomes: nem o campo nem a ordem dizem quem é quem. Entra pelo nome só quem abre a frase.
  const nomes = [['o vigia de barba', null, 'Cais'], ['o velho de capa', null, 'Cais'], ['Bento', null, 'Cais']]
  assert.deepEqual(await quem(['O vigia de barba e o velho de capa discutem. “Otto! Bento!”, grita Nina. Bento e Otto se calam.', dupla]), nomes)
  assert.deepEqual(await quem(['O vigia de barba e o velho de capa discutem. “Otto! Bento!”', dupla], ['Bento e Otto se calam.', dupla], ['O vigia de barba coça o queixo.', dupla]), nomes)
  // Rever um deles pela descrição não muda a linha do nome.
  assert.deepEqual(await quem(['O vigia de barba e o velho de capa discutem.', dupla], ['Bento e Otto se calam.', dupla], ['O vigia de barba espera entre as caixas.', ['otto'], 'mover galpao', 'levar otto galpao']),
    [['o vigia de barba', null, 'Galpão'], ...nomes.slice(1)])
  // Lembrança não é encontro, mesmo com a pessoa escondida ali e na lista de presentes.
  for (const presentes of [[], ['rui'], undefined]) {
    assert.deepEqual(await quem(['Você pensa no homem de luvas que viu no porto.', presentes, 'mover galpao']), [])
    assert.deepEqual(await quem(['O homem de luvas de que Nina falou não está à vista.', presentes, 'mover galpao']), [])
  }
  // Partida antiga, sem a lista: vale quem abre a frase.
  assert.deepEqual(await quem(['O homem de luvas empilha caixas.', undefined, 'mover galpao']), [['o homem de luvas', null, 'Galpão']])
  // Citar não é mostrar: quem segue escondido também está em `presentes`. O lugar fica o antigo.
  for (const f of ['Você guarda o balaio de Nina na prateleira.', 'O lugar tem cheiro de Nina, de alecrim.', 'Você guarda o balaio de Nina. Ela range.']) {
    assert.deepEqual(await quem(['Nina ri.', ['nina']], [f, ['nina'], 'mover galpao', 'levar nina galpao']), [['Nina', null, 'Cais']], f)
  }
  // Missão encerrada no motor só muda no caderno quando a cena conta.
  const estado = async (...x) => (await jogar(['Nina entrega a carta para o galpão.', ['nina'], 'missao carta aceitar'], ...x)).missoes[0].estado
  assert.equal(await estado(['O vento muda.', [], 'missao carta falhar']), 'em aberto')
  assert.equal(await estado(['O vento muda.', [], 'missao carta falhar'], ['A carta afunda na água.', []]), 'perdida')
  assert.equal(await estado(['A carta muda de mãos.', [], 'missao carta cumprir']), 'cumprida')
})

test('nome só citado numa fala não vira nome de ninguém, e o combinado que o cita fica fora do caderno', async () => {
  const p = criarPartida(aventura, semente)
  await jogarFala({ p, aventura, fala: 'Oi', pedir: roteiro(fala('O vigia de barba coça o queixo. “Eu trabalho para o Otto.”', { presentes: ['otto'], combinados: ['Lia prometeu encontrar Otto.'] })).pedir })
  assert.deepEqual(vista(p).caderno, { pessoas: [{ nome: 'o vigia de barba', nomeOuvido: false, lugar: 'Cais', dia: 1 }], combinados: [], missoes: [] })
})

// Achados do ensaio com o modelo real, 26/12.
test('o motor não conta ao mestre o nome de quem a protagonista não conhece, e a ficha da pessoa continua com ele', async () => {
  const r = roteiro(motor('combate otto --perto', 'atacar otto'), fala('O vento muda.', { presentes: ['nina', 'otto'] }))
  await turno(base({ partida: nova(), fala: 'Ataco o vigia', pedir: r.pedir }))
  const volta = r.vistas[1].mensagens.at(-1).content
  assert.doesNotMatch(volta, /Otto/)
  assert.match(volta, /o vigia de barba/i)
  assert.match(executarLista(nova(), ['ver'])[0].linhas.join('\n'), /Otto Ramalho \(otto\), cujo NOME/)
  // Quem ela conhece continua pelo nome.
  assert.match(executarLista(nova(), ['levar nina galpao'])[0].linhas[0], /^Nina agora está em Galpão/)
})

test('abrir o que já está aberto não custa outra volta, e o risco da tentativa continua valendo', () => {
  const partida = nova()
  const [abriu, seguiu] = executarLista(partida, ['abrir galpao "a tranca cede"', 'tempo 10'])
  assert.ok(abriu.ok && seguiu.ok)
  assert.match(abriu.linhas[0], /já está aberta/)
  assert.equal(partida.registro.length, 1)
  // Mesma semente, mesmo dado: aqui interessa que a tentativa valha e cobre a falha.
  const minuto = p => p.estado.relogio.dia * 1440 + p.estado.relogio.minuto
  let falhas = 0
  for (const c of 'abcdef0123456789') {
    const p = iniciar(historia, c.repeat(64))
    const antes = minuto(p)
    const [x] = executarLista(p, ['improvisar "salta para o galpão" --efeito abrir --alvo galpao --com atletismo --dificuldade dificil --risco tempo'])
    assert.ok(x.ok, x.linhas.join())
    assert.match(x.linhas.join('\n'), /já estava aberta/)
    const falhou = /FALHA/.test(x.linhas.join())
    assert.equal(minuto(p) - antes, falhou ? 30 : 0)
    falhas += falhou
    assert.equal(conferir(p), null)
  }
  assert.ok(falhas)
  // Passagem fechada continua pedindo o dado, e o mestre é lembrado de que abrir não é atravessar.
  const h = structuredClone(historia)
  h.lugares[0].saidas = [{ para: 'galpao', fechada: 'trancada' }]
  const f = iniciar(h, 'a'.repeat(64))
  const [y] = executarLista(f, ['abrir galpao "com a chave"'])
  assert.match(y.linhas.join('\n'), /continua em Cais[^]*mover galpao/)
  // Tentativa que falhou não convida a atravessar.
  const falhou = 'abcdef0123456789'.split('').map(c => executarLista(iniciar(h, c.repeat(64)), ['improvisar "força a tranca" --efeito abrir --alvo galpao --com atletismo --dificuldade dificil'])[0].linhas.join()).find(t => /FALHA/.test(t))
  assert.ok(falhou)
  assert.doesNotMatch(falhou, /mande mover/)
})

test('convencer e agradar valem como o efeito atitude', () => {
  for (const nome of ['convencer', 'agradar']) {
    const p = nova()
    const [x] = executarLista(p, ['improvisar "pede ajuda" --efeito ' + nome + ' --alvo nina --com persuasao'])
    assert.ok(x.ok, x.linhas.join())
    assert.equal(p.registro.at(-1).cmd.op.efeito, 'atitude')
  }
})

test('se a resposta anterior já terminou no destino, o programa não pede confirmação para mover', async () => {
  const anteriores = [{ j: 'Oi', m: 'Você para na porta do galpão.', declarado: { onde: 'galpao', presentes: [] } }]
  const jogar = async a => { const r = roteiro(motor('mover galpao'), fala('Caixas até o teto.')); const p = nova(); await turno(base({ partida: p, anteriores: a, fala: 'Falo com quem abriu a porta', pedir: r.pedir })); return p.estado.local }
  assert.equal(await jogar(anteriores), 'galpao')
  assert.equal(await jogar([]), 'cais')
})

test('segredo na fala de dormir volta uma vez ao mestre, declarado ou não', async () => {
  const conta = { descobertas: ['fundo'], presentes: ['nina'] }
  for (const extra of [conta, { presentes: ['nina'] }]) {
    const partida = nova()
    const r = roteiro(motor('descansar "na rede"'), fala('Nina conta que a caixa azul do galpão tem fundo falso. Você dorme.', extra), fala('Você dorme.', { presentes: ['nina'] }))
    const t = await turno(base({ partida, fala: 'Vou dormir', pedir: r.pedir }))
    assert.equal(t.texto, 'Você dorme.')
    assert.deepEqual(partida.estado.revelados, [])
    assert.equal(t.avisos.length, 1)
    assert.match(t.avisos[0], /dorme nesta fala[^]*fundo/)
  }
  // Sem dormir, contar e declarar continua certo. E segredo já sabido não incomoda quem dorme.
  const acordada = roteiro(fala('Nina conta que a caixa azul do galpão tem fundo falso.', conta))
  const partida = nova()
  assert.deepEqual((await turno(base({ partida, pedir: acordada.pedir }))).avisos, [])
  assert.deepEqual((await turno(base({ partida, fala: 'Vou dormir', pedir: roteiro(motor('descansar "na rede"'), fala('Nina fala da caixa azul de fundo falso. Você dorme.', conta)).pedir }))).avisos, [])
})

test('o jogador vê que o item gastou o turno e que as moedas são recompensa', async () => {
  const partida = nova()
  partida.estado.p.pv.atuais = 8
  partida.estado.p.bolsa.tonico = 1
  const t = await turno(base({ partida, fala: 'Bebo o tônico e ataco o vigia', pedir: roteiro(motor('combate otto --perto', 'usar tonico'), fala('Você bebe.', { presentes: ['nina', 'otto'] })).pedir }))
  assert.ok(t.numeros.includes('Usar um item gasta o turno.'))
  const h = structuredClone(historia)
  h.missoes = [{ id: 'carta', nome: 'Levar a carta', pessoa: 'nina', recompensa: 2 }]
  const p = iniciar(h, 'a'.repeat(64))
  const r = roteiro(motor('missao carta aceitar', 'missao carta cumprir', 'missao carta pagar'), fala('Nina paga o combinado.', { presentes: ['nina'] }))
  const pago = await turno(base({ partida: p, fala: 'Entrego a carta', pedir: r.pedir }))
  assert.deepEqual(pago.numeros, ['moedas 8 → 10 (com recompensa de missão)'])
  assert.match(r.vistas[1].mensagens.at(-1).content, /Conte esse pagamento/)
})

test('cada chamada guarda a ferramenta usada e os tokens de raciocínio', async () => {
  const caixa = { teto: 0.1, itens: [] }
  const usou = { ...certa, choices: [{ finish_reason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [{ id: 'x', type: 'function', function: { name: 'motor', arguments: '{"comandos":["ver"]}' } }] } }],
    usage: { ...certa.usage, completion_tokens_details: { reasoning_tokens: 3 } } }
  await criarIA({ chave: 'k', preco, caixa, buscar: async () => resposta(200, usou) }).pedir(pedido)
  assert.deepEqual(caixa.itens[0].ferramentas, ['motor'])
  assert.equal(caixa.itens[0].tokens.raciocinio, 3)
})

test('rota e esforço saem de uma configuração só, e o pedido segue o que foi escolhido', async () => {
  const { uso } = require('./ia')
  assert.deepEqual(uso, { rotas: ['openai'], esforco: 'medium' })
  let enviado
  const ia = criarIA({ chave: 'k', preco, caixa: { teto: 0.1, itens: [] }, esforco: 'low', buscar: async (_, o) => { enviado = JSON.parse(o.body); return resposta(200, certa) } })
  await ia.pedir(pedido)
  assert.equal(enviado.reasoning.effort, 'low')
})

test('teste de velocidade: refaz os pedidos como o jogo mandou, mesmo com fala desfeita no meio', async () => {
  const { montar } = require('./velocidade')
  const aventura = { titulo: 'Exemplo', versao: 'x', historia, mestre: 'Aventura.', abertura: 'Começo.' }
  const p = criarPartida(aventura, 'a'.repeat(64))
  const enviados = []
  const jogar = async (j, ...respostas) => { const r = roteiro(...respostas); await jogarFala({ p, aventura, fala: j, pedir: r.pedir }); enviados.push(r.vistas) }
  await jogar('Olho em volta', motor('tempo 10', 'mover torre'), fala('Você olha.'))
  await jogar('Aposto', motor('moedas +2 "aposta"', 'tempo 10'), fala('Você ganha.'))
  desfazer(p)
  enviados.pop()
  await jogar('Vou ao galpão', motor('mover galpao'), fala('Caixas.', { onde: 'galpao' }))
  const pedidos = montar(p, aventura.mestre, [1, 2])
  assert.deepEqual(pedidos.map(x => x.fala + x.passo), ['1agir', '1narrar', '2agir', '2narrar'])
  for (const [i, x] of pedidos.entries()) {
    const jogo = enviados[i >> 1][i % 2].mensagens
    assert.equal(x.mensagens.length, jogo.length)
    x.mensagens.forEach((m, k) => assert.equal(m.content, jogo[k].content))
  }
})

test('teste de velocidade: ordem intercalada, sem repetição, parada no teto e resumo por combinação', async () => {
  const { ordem, medir, resumir, linha, combinacoes, teto: tetoDoTeste } = require('./velocidade')
  assert.equal(tetoDoTeste, 0.08)
  const pedidos = [1, 2, 3, 4].flatMap(n => ['agir', 'narrar'].map(passo => ({ fala: n, passo, mensagens: [{ role: 'user', content: 'x' }] })))
  const lista = ordem(pedidos)
  assert.equal(lista.length, 32)
  for (const [i, c] of combinacoes.entries()) {
    assert.equal(lista.filter(x => x.combinacao === c).length, 8)
    assert.equal(lista.filter((x, k) => k % 4 === i % 4 && x.combinacao === c).length, 2)
    // Nunca passam mais de seis chamadas sem uma combinação aparecer.
    const vezes = lista.flatMap((x, k) => x.combinacao === c ? [k] : [])
    assert.ok(vezes.slice(1).every((k, j) => k - vezes[j] <= 7))
  }
  const precos = { openai: { ...preco, tag: 'openai' }, 'openai/fast': { ...preco, tag: 'openai/fast' } }
  const corpos = []
  const rodar = (caixa, responder) => medir({ dados: { pedidos }, chave: 'k', precos, caixa, buscar: async (_, o) => { corpos.push(JSON.parse(o.body)); return responder(corpos.length) } })
  const m = await rodar({ teto: tetoDoTeste, itens: [] }, n => n === 1 ? resposta(429, { error: { code: 429 } }) : resposta(200, certa))
  assert.equal(corpos.length, 32)
  assert.deepEqual(corpos.slice(0, 4).map(c => c.provider.only[0] + ' ' + c.reasoning.effort), ['openai medium', 'openai low', 'openai/fast medium', 'openai/fast low'])
  assert.ok(corpos.every(c => c.provider.allow_fallbacks === false))
  const r = resumir(m)
  assert.deepEqual(r.map(x => [x.pedidos, x.falhas, x.falas]), [[8, 1, 3], [8, 0, 4], [8, 0, 4], [8, 0, 4]])
  assert.match(linha(r[1]), /^normal, baixo: 0,0 s por fala[^]*Dentro de 20 s$/)
  // Chamada cara: para antes de passar do teto, e o que não foi enviado não conta como falha.
  const caixa = { teto: tetoDoTeste, itens: [] }
  const caras = await rodar(caixa, () => resposta(200, { ...certa, usage: { ...certa.usage, cost: 0.02 } }))
  assert.equal(caras.at(-1).falha, 'TETO')
  assert.ok(caixa.itens.reduce((n, i) => n + (i.custo ?? i.reserva), 0) <= tetoDoTeste)
  assert.equal(resumir(caras).reduce((n, x) => n + x.falhas, 0), 0)
})

test('cotação: rota marcada como instável abre se os últimos 5 minutos estão bons, e não abre se estão falhando', async () => {
  // Caso real de 27/12: a OpenRouter mantém a marca por um tempo depois que a rota volta.
  const rota = extra => async () => resposta(200, { data: { endpoints: [{ tag: 'openai', status: -2, supported_parameters: ['tools', 'reasoning', 'max_tokens'], pricing: { prompt: '0.0000001', completion: '0.0000005' }, ...extra }] } })
  for (const status of [-2, -5]) assert.equal((await cotar(rota({ status, uptime_last_5m: 100 }))).tag, 'openai')
  await assert.rejects(cotar(rota({ status: -5, uptime_last_5m: 0 })), /instável/)
  await assert.rejects(cotar(rota({ uptime_last_5m: 60 })), /instável[^]*alguns minutos/)
  await assert.rejects(cotar(rota({ uptime_last_5m: null })), /instável/)
  // Desligada de vez não abre, seja qual for o número.
  await assert.rejects(cotar(rota({ status: -10, uptime_last_5m: 100 })), /instável/)
})

// ---------------------------------------------------------------- bancada
test('bancada: roda, para no teto, retoma sem repetir e não mistura modelos', async () => {
  const bancada = require('./bancada')
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'bancada-'))
  const dados = { teto: 1, sementes: ['a'.repeat(64), 'b'.repeat(64)], mestre: 'Aventura de teste.', abertura: 'Começo.', historia: historiaDaBancada, cenas: {},
    partes: { T: { inicio: null, falas: ['Olá', 'Tudo bem?', 'Até logo'] } },
    candidatos: ['um', 'dois'].map(id => ({ id, modelo: 'x/' + id, rotas: ['r'], escolha: 'auto', esforco: 'medium', cache: id === 'dois', maximo: { entrada: 1, saida: 5 }, teto: 0.5 })) }
  const pedidos = []
  let cair = false
  const buscar = async (url, op) => {
    if (url.endsWith('/endpoints')) return Response.json({ data: { endpoints: [{ tag: 'r', pricing: { prompt: '0.0000001', completion: '0.0000005' } }] } })
    const corpo = JSON.parse(op.body)
    pedidos.push(corpo)
    if (cair && corpo.model === 'x/um') return Response.json({ error: { message: 'não' } }, { status: 400 })
    const narrar = { narracao: 'Resposta de ' + corpo.model + ' número ' + pedidos.length + '.', onde: 'praca', presentes: [], reconheceu: [], descobertas: [], combinados: [], diario: 'Algo.' }
    return Response.json({ provider: 'R', usage: { cost: 0.001, prompt_tokens: 10, completion_tokens: 5 }, choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: null, tool_calls: [{ id: 'c' + pedidos.length, type: 'function', function: { name: 'narrar', arguments: JSON.stringify(narrar) } }] } }] })
  }
  const antes = process.env.LIMIAR_OPENROUTER_KEY
  const log = console.log
  process.env.LIMIAR_OPENROUTER_KEY = 'sk-or-falsa'
  console.log = () => {}
  try {
    const rodar = extra => bancada.principal({ dados, pasta, buscar, pausa: 1, argumentos: ['--sim', '--partes', 'T', ...extra] })
    cair = true
    let res = await rodar(['--so', 'um'])
    assert.equal(res.partidas['um/T/1'].perdidas.length, 3)
    assert.equal(res.partidas['um/T/1'].caixa.itens.reduce((n, i) => n + i.custo, 0), 0)
    cair = false
    res = await rodar(['--so', 'dois'])
    const p = res.partidas['dois/T/1']
    assert.equal(p.turnos.length, 3)
    assert.ok(p.turnos.every(t => t.m.includes('x/dois')))
    assert.ok(pedidos.filter(c => c.model === 'x/dois').every(c => c.messages[0].content[0].cache_control && c.tool_choice === 'auto'))
    const n = pedidos.length
    await rodar(['--so', 'dois'])
    assert.equal(pedidos.length, n)
    dados.teto = 0.0035
    res = await rodar(['--so', 'dois', '--rodada', '2'])
    assert.equal(res.partidas['dois/T/2'].turnos.length, 0)
    assert.equal(pedidos.length, n)
  } finally {
    console.log = log
    if (antes === undefined) delete process.env.LIMIAR_OPENROUTER_KEY; else process.env.LIMIAR_OPENROUTER_KEY = antes
  }
})
const historiaDaBancada = { formato: 'mesa-1', titulo: 'Teste', inicio: { local: 'praca' }, lugares: [{ id: 'praca', nome: 'Praça', descricao: 'Uma praça.' }], derrota: { local: 'praca', texto: 'Fim.' } }

test('a cena de chegada aparece só na primeira visita', () => {
  const h = structuredClone(historia)
  h.lugares[1].chegada = 'Um gato cinzento foge pela janela.'
  assert.deepEqual(validar(h), [])
  const partida = iniciar(h, 'a'.repeat(64))
  const ida = lutar(partida, 'mover galpao').join('\n')
  assert.match(ida, /CHEGADA, só nesta primeira vez: Um gato cinzento/)
  assert.doesNotMatch(ida, /já esteve aqui/)
  assert.doesNotMatch(cena(partida).join('\n'), /gato cinzento/)
  for (const linha of ['mover cais', 'mover galpao']) {
    const volta = lutar(partida, linha).join('\n')
    assert.match(volta, /já esteve aqui/)
    assert.doesNotMatch(volta, /gato cinzento/)
  }
})

test('o objetivo segue fato, item e missão, aparece para o jogador e não adianta o próximo', () => {
  const h = structuredClone(historia)
  h.missoes = [{ id: 'recado', nome: 'Levar o recado', pessoa: 'nina', pedido: 'Leve o recado.', recompensa: 2 }]
  h.objetivos = [
    { texto: 'Falar com o vigia.', motivo: 'Nina pediu.' }, { quando: 'fundo', texto: 'Achar a caixa azul.', motivo: 'Há moedas nela.' },
    { quando: 'lanca', texto: 'Guardar a lança.', motivo: 'Ela é perigosa.' }, { quando: 'recado', texto: 'Descansar.', motivo: 'O trato acabou.' }
  ]
  assert.deepEqual(validar(h), [])
  const p = criarPartida({ ...aventura, historia: h }, semente)
  const agora = () => vista(p).objetivo.texto
  assert.deepEqual(vista(p).objetivo, { texto: 'Falar com o vigia.', motivo: 'Nina pediu.' })
  assert.doesNotMatch(JSON.stringify(vista(p)), /caixa azul/)
  assert.match(cena(p.motor).join('\n'), /OBJETIVO, que o jogador vê na tela: Falar com o vigia\. Por quê: Nina pediu\./)
  lutar(p.motor, 'revelar fundo'); assert.equal(agora(), 'Achar a caixa azul.')
  lutar(p.motor, 'pegar lanca "ganhou"'); assert.equal(agora(), 'Guardar a lança.')
  lutar(p.motor, 'missao recado aceitar'); assert.equal(agora(), 'Guardar a lança.')
  lutar(p.motor, 'missao recado cumprir'); assert.equal(agora(), 'Descansar.')
  lutar(p.motor, 'missao recado pagar'); assert.equal(agora(), 'Descansar.')
  assert.equal(vista(criarPartida(aventura, semente)).objetivo, null)
})

test('objetivo com gatilho inexistente ou sem motivo é recusado', () => {
  const com = objetivos => validar({ ...historia, objetivos })
  assert.equal(com([{ texto: 'A.', motivo: 'B.' }, { quando: 'nada', texto: 'C.', motivo: 'D.' }]).length, 1)
  assert.equal(com([{ texto: 'A.' }]).length, 1)
  assert.equal(com([{ quando: 'fundo', texto: 'A.', motivo: 'B.' }]).length, 1)
})

test('gastar um item que não cura pede confirmação uma vez; remédio não pede', async () => {
  const h = structuredClone(historia)
  h.itens.push({ id: 'capa', nome: 'Capa verde', local: 'cais' })
  for (const insiste of [false, true]) {
    const partida = iniciar(h, 'a'.repeat(64))
    lutar(partida, 'pegar capa "achou"')
    const r = roteiro(motor('usar capa'), ...(insiste ? [motor('usar capa')] : []), fala('Você ajeita a gola.'))
    await turno(base({ partida, fala: 'Visto a capa', pedir: r.pedir }))
    assert.match(r.vistas[1].mensagens.at(-1).content, /Usar faz Capa verde sumir da bolsa/)
    assert.equal(partida.estado.p.bolsa.capa ?? 0, insiste ? 0 : 1)
  }
  const partida = nova()
  const remedio = partida.estado.itens.find(i => i.cura && partida.estado.p.bolsa[i.id])
  lutar(partida, 'pv -3 "queda"')
  const r = roteiro(motor('usar ' + remedio.id), fala('O gosto é amargo.'))
  await turno(base({ partida, fala: 'Bebo o remédio', pedir: r.pedir }))
  assert.doesNotMatch(r.vistas[1].mensagens.at(-1).content, /sumir da bolsa/)
})

test('moeda que muda de mãos só no texto volta uma vez ao mestre; promessa em fala e pagamento no motor passam', async () => {
  const jogar = async (...respostas) => {
    const r = roteiro(...respostas, fala('Ela sorri.'))
    await turno(base({ partida: nova(), fala: 'Certo', pedir: r.pedir }))
    return r.vistas.length
  }
  assert.equal(await jogar(fala('Nina coloca cinco moedas na sua mão.')), 2)
  assert.equal(await jogar(fala('Nina aperta sua mão. “Pago cinco moedas quando você voltar.”')), 1)
  assert.equal(await jogar(motor('moedas +5 "adiantamento"'), fala('Nina coloca cinco moedas na sua mão.')), 2)
})

test('teto.txt da aventura só baixa o limite de gasto', () => {
  assert.equal(tetoDaVez(0.1), 0.1)
  assert.equal(tetoDaVez(99), teto)
  assert.equal(tetoDaVez(undefined), teto)
})
