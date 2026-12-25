'use strict'
// node --test prototipo-mestre/teste.js — sem rede e sem gasto. Usa só dados sintéticos.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { iniciar, passo, conferir } = require('./mesa')
const { validar } = require('./regras')
const { turno, separar, executarLista, limites } = require('./mestre')
const { criarIA, cotar } = require('./ia')
const dia1 = require('./dia1')

const historia = {
  formato: 'mesa-1', titulo: 'Exemplo', inicio: { local: 'cais' },
  lugares: [{ id: 'cais', nome: 'Cais', descricao: 'Tábuas.', saidas: ['galpao'] }, { id: 'galpao', nome: 'Galpão', descricao: 'Caixas.', saidas: ['cais'] }],
  pessoas: [{ id: 'otto', nome: 'Otto', papel: 'vigia', local: 'cais', quer: 'testar', sabe: ['a chave existe'], naoSabe: ['onde está'], luta: { pv: 4, ca: 10, ataque: 2, dano: 2 } }],
  fatos: [{ id: 'fundo', texto: 'Uma caixa tem fundo falso.' }], derrota: { local: 'cais' }
}
const nova = () => iniciar(historia, 'a'.repeat(64))
const motor = (...comandos) => ({ role: 'assistant', content: null, reasoning_details: [{ type: 'x' }], tool_calls: [{ id: 'c1', type: 'function', function: { name: 'motor', arguments: JSON.stringify({ comandos }) } }] })
const fala = texto => ({ role: 'assistant', content: texto })
const roteiro = (...respostas) => { const vistas = []; return { vistas, pedir: async p => { vistas.push(structuredClone(p)); return respostas.shift() } } }
const base = p => ({ aventura: 'Aventura.', anteriores: [], fala: 'Oi', ...p })

test('a história sintética é válida', () => assert.deepEqual(validar(historia), []))

test('separa textos entre aspas retas e curvas', () => {
  assert.deepEqual(separar('improvisar "empurra a caixa" --efeito abalar'), ['improvisar', 'empurra a caixa', '--efeito', 'abalar'])
  assert.deepEqual(separar('soube otto “viu tudo”'), ['soube', 'otto', 'viu tudo'])
})

test('o mestre chama o motor, recebe o resultado e só então narra; os números vêm do motor', async () => {
  const partida = nova()
  const r = roteiro(motor('moedas +2 "aposta"', 'mover galpao'), fala('Ele paga. Você ganhou 900 moedas.'))
  const t = await turno(base({ partida, pedir: r.pedir }))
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
  const t = await turno(base({ partida, pedir: roteiro(fala('Você perde 5 de vida e ganha um castelo.')).pedir }))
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
  const r = roteiro(...Array.from({ length: limites.rodadas }, () => motor('ver')))
  await assert.rejects(turno(base({ partida: nova(), pedir: r.pedir })), /SEM_NARRACAO/)
  assert.deepEqual(r.vistas.map(v => v.final), [false, false, false, false, true])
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

test('cotação: exige ferramentas, prefere a rota flex e para se o preço subir', async () => {
  const e = (tag, prompt, extra = {}) => ({ tag, status: 0, supported_parameters: ['tools', 'reasoning', 'max_tokens'], pricing: { prompt, completion: '0.00000025', input_cache_write: prompt }, ...extra })
  const de = lista => async () => resposta(200, { data: { endpoints: lista } })
  assert.equal((await cotar(de([e('openai', '0.0000001'), e('openai/flex', '0.00000005')]))).tag, 'openai/flex')
  assert.equal((await cotar(de([e('openai/flex', '0.00000005', { supported_parameters: ['max_tokens'] }), e('openai', '0.0000001')]))).tag, 'openai')
  await assert.rejects(cotar(de([e('openai/flex', '0.00001')])), /preço subiu/)
  await assert.rejects(cotar(de([e('azure', '0.0000001')])), /não está disponível/)
})

const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const lados = Object.fromEntries(ids.map(id => [id, 'A']))
const votar = (perde, estraga) => Object.fromEntries(ids.map((id, i) => [id, { prefere: i < perde ? 'B' : 'A', estraga: i < estraga ? ['A'] : [] }]))

const parou = (perde, estraga, outro = 0) => {
  const votos = votar(perde, estraga)
  for (const id of ids.slice(0, outro)) votos[id].estraga.push('B')
  return dia1.apurar(ids, lados, votos).parar
}

test('sorteio equilibrado e regra de parada nos limites', () => {
  for (let i = 0; i < 50; i++) assert.equal(Object.values(dia1.sortear(ids)).filter(x => x === 'A').length, 4)
  assert.equal(parou(8, 1), false)
  assert.equal(parou(7, 2), true)
  assert.equal(parou(6, 2), false)
  assert.equal(parou(0, 3), true)
  assert.equal(parou(0, 3, 1), true)
  assert.equal(parou(0, 3, 2), false)
})

test('comparação às cegas: a página não diz quem é quem, e o primeiro voto vale', async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'dia1-'))
  const dados = { versao: 'v', cenas: ids.map(id => ({ id, origem: 'partida', anteriores: [{ j: 'x', m: 'antes </script>' }], fala: 'fala' })), referencias: Object.fromEntries(ids.map(id => [id, { texto: 'texto forte', numeros: [], chamadas: ['espião'] }])) }
  const andamento = { lados, respostas: Object.fromEntries(ids.map(id => [id, { texto: 'texto barato', numeros: [], chamadas: ['espião'] }])), votos: null }
  const destino = path.join(pasta, 'r.json')
  const s = await dia1.servir({ dados, andamento, salvar() {}, pagina: fs.readFileSync(path.join(__dirname, 'pagina.html'), 'utf8'), destino })
  try {
    const html = await (await fetch(s.url)).text()
    assert.ok(!html.includes('espião') && !html.includes('"lados"') && !html.includes('antes </script>'))
    assert.equal((await fetch(new URL('/', s.url))).status, 404)
    const enviar = votos => fetch(s.url, { method: 'POST', body: JSON.stringify({ votos }) })
    assert.equal((await enviar({ a: { prefere: 'A', estraga: [] } })).status, 400)
    assert.deepEqual(await (await enviar(votar(7, 0))).json(), { arquivo: destino })
    assert.equal((await enviar(votar(0, 0))).status, 200)
    assert.ok(!fs.readFileSync(destino, 'utf8').includes('lados'))
    assert.equal(dia1.abrir(fs.readFileSync(destino, 'utf8')).resultado.perdeu, 7)
  } finally { s.servidor.close(); s.servidor.closeAllConnections() }
})

test('cena de risco tem três respostas, e retomar não paga de novo pelas prontas', async () => {
  const cena = (id, risco) => ({ id, risco, anteriores: [], fala: 'oi', partida: nova() })
  const dados = { aventura: '', cenas: [cena('um', true), cena('dois', false)] }
  assert.deepEqual(dia1.listar(dados.cenas).map(x => x.chave), ['um', 'dois', 'um#2', 'um#3'])
  const andamento = { respostas: {} }
  let n = 0
  const pedir = async () => { if (++n === 2) throw new Error('TEMPO'); return fala('ok') }
  const rodar = () => dia1.responder({ dados, pedir, andamento, salvar() {}, dizer() {} })
  await assert.rejects(rodar(), /TEMPO/)
  const prontas = Object.keys(andamento.respostas).length
  assert.ok(prontas >= 1 && prontas < 4)
  const antes = n
  await rodar()
  assert.equal(n - antes, 4 - prontas)
  assert.equal(Object.keys(andamento.respostas).length, 4)
})
